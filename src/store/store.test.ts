import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as db from "@/lib/local/db";
import { useStore, expectedCash } from "./store";

const s = () => useStore.getState();
const first = () => s().products[0];
const pay = (cash: number) => s().completeSale({ cash, card: 0, mfs: 0 }, { cardRef: "", mfsProvider: "", mfsRef: "" });

beforeEach(async () => {
  s().reset();
  await db.wipe();
});

describe("cart", () => {
  it("adds one unit per scan", () => {
    s().addToCart(first().id);
    s().addToCart(first().id);
    expect(s().cart).toHaveLength(1);
    expect(s().cart[0].qty).toBe(2);
  });
  it("will not sell more than is in stock", async () => {
    await s().updateProduct(first().id, { stock: 1 });
    expect(s().addToCart(first().id)).toBe(true);
    expect(s().addToCart(first().id)).toBe(false);
    s().setQty(first().id, 50);
    expect(s().cart[0].qty).toBe(1);
  });
  it("removes a line when the quantity drops to zero", () => {
    s().addToCart(first().id);
    s().setQty(first().id, 0);
    expect(s().cart).toHaveLength(0);
  });
  it("restores a cleared cart", () => {
    s().addToCart(first().id);
    s().clearCart();
    s().undoClear();
    expect(s().cart).toHaveLength(1);
  });
});

describe("held carts", () => {
  it("holds and recalls", () => {
    s().addToCart(first().id);
    s().holdCart();
    expect(s().cart).toHaveLength(0);
    s().recallCart(s().held[0].id);
    expect(s().cart).toHaveLength(1);
    expect(s().held).toHaveLength(0);
  });
  it("holds the current cart instead of losing it on recall", () => {
    s().addToCart(first().id);
    s().holdCart();
    s().addToCart(s().products[1].id);
    s().recallCart(s().held[0].id);
    expect(s().cart[0].productId).toBe(first().id);
    expect(s().held).toHaveLength(1);
  });
});

describe("sales", () => {
  const sellOne = () => {
    s().addToCart(first().id);
    return pay(1_000_000);
  };

  it("records the sale, reduces stock and empties the cart", async () => {
    const before = first().stock;
    const sale = (await sellOne())!;
    expect(sale.invoice).toMatch(/^INV-T0-\d{6}-0001$/);
    expect(first().stock).toBe(before - 1);
    expect(s().cart).toHaveLength(0);
  });
  it("keeps the customer's phone number with the sale", async () => {
    s().addToCart(first().id);
    const sale = await s().completeSale({ cash: 1_000_000, card: 0, mfs: 0 }, { cardRef: "", mfsProvider: "", mfsRef: "", phone: "01712345678" });
    expect(sale!.phone).toBe("01712345678");
    expect((await db.pendingOps())[0]).toMatchObject({ data: { sale: { phone: "01712345678" } } });
  });
  it("refuses underpayment", async () => {
    s().addToCart(first().id);
    expect(await pay(1)).toBeNull();
    expect(s().sales).toHaveLength(0);
  });
  it("sells what is already in the cart when stock has since dropped", async () => {
    s().addToCart(first().id);
    await s().updateProduct(first().id, { stock: 0 });
    expect(await pay(1_000_000)).not.toBeNull();
    expect(first().stock).toBe(-1);
  });
  it("lets a cart line be reduced but not raised once stock has run out", async () => {
    s().addToCart(first().id);
    s().addToCart(first().id);
    await s().updateProduct(first().id, { stock: 0 });
    s().setQty(first().id, 5);
    expect(s().cart[0].qty).toBe(2);
    s().setQty(first().id, 1);
    expect(s().cart[0].qty).toBe(1);
  });
  it("queues one entry per sale", async () => {
    const sale = (await sellOne())!;
    const ops = await db.pendingOps();
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ type: "sale", data: { sale: { id: sale.id } } });
  });
  it("keeps the cart when the write fails", async () => {
    const before = first().stock;
    s().addToCart(first().id);
    const spy = vi.spyOn(db, "commit").mockRejectedValueOnce(new Error("full"));
    await expect(pay(1_000_000)).rejects.toThrow("full");
    spy.mockRestore();
    expect(s().cart).toHaveLength(1);
    expect(s().sales).toHaveLength(0);
    expect(first().stock).toBe(before);
  });
  it("records one sale for a double submit", async () => {
    s().addToCart(first().id);
    const results = await Promise.all([pay(1_000_000), pay(1_000_000)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(s().sales).toHaveLength(1);
  });
  it("survives a reload", async () => {
    const before = first().stock;
    await s().hydrate();
    const sale = (await sellOne())!;
    s().reset();
    await s().hydrate();
    expect(s().sales.map((x) => x.id)).toEqual([sale.id]);
    expect(first().stock).toBe(before - 1);
  });
  it("refunds once, restocks and takes the cash back out of the drawer", async () => {
    const before = first().stock;
    const sale = (await sellOne())!;
    const shift = () => s().shift;
    expect(expectedCash(shift(), s().sales)).toBe(shift().openingFloat + sale.totals.total);
    expect(await s().refund(sale.id)).toBe(true);
    expect(await s().refund(sale.id)).toBe(false);
    expect(first().stock).toBe(before);
    expect(expectedCash(shift(), s().sales)).toBe(shift().openingFloat);
    expect((await db.pendingOps()).map((o) => o.type)).toEqual(["sale", "refund"]);
  });
  it("blocks sales while the shift is closed", async () => {
    await s().closeShift(0);
    expect(await sellOne()).toBeNull();
  });
});

describe("inventory", () => {
  it("rejects a duplicate barcode", async () => {
    const { id, ...draft } = first();
    void id;
    expect(await s().addProduct({ ...draft, sku: "NEW-1" })).toMatch(/Barcode/);
  });
  it("queues a new product with its opening stock", async () => {
    const { id, ...draft } = first();
    void id;
    expect(await s().addProduct({ ...draft, sku: "NEW-1", barcode: "99999999", stock: 4 })).toBe("");
    expect((await db.pendingOps()).map((o) => o.type)).toEqual(["product.put", "stock"]);
  });
  it("sends stock changes as a difference", async () => {
    await s().updateProduct(first().id, { stock: 6 });
    await db.removeOps((await db.pendingOps()).map((o) => o.id));
    expect(await s().updateProduct(first().id, { stock: 10 }, 8)).toBe("");
    expect(first().stock).toBe(8);
    expect((await db.pendingOps()).at(-1)).toMatchObject({ type: "stock", data: { delta: 2 } });
  });
});
