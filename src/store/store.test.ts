import { beforeEach, describe, expect, it } from "vitest";
import { useStore, expectedCash } from "./store";

const s = () => useStore.getState();
const first = () => s().products[0];
const pay = (cash: number) => s().completeSale({ cash, card: 0, mfs: 0 }, { cardRef: "", mfsProvider: "", mfsRef: "" });

beforeEach(() => s().reset());

describe("cart", () => {
  it("adds one unit per scan", () => {
    s().addToCart(first().id);
    s().addToCart(first().id);
    expect(s().cart).toHaveLength(1);
    expect(s().cart[0].qty).toBe(2);
  });
  it("will not sell more than is in stock", () => {
    s().updateProduct(first().id, { stock: 1 });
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
  it("records the sale, reduces stock and empties the cart", () => {
    const before = first().stock;
    s().addToCart(first().id);
    const sale = pay(1_000_000)!;
    expect(sale.invoice).toMatch(/^INV-\d{6}-0001$/);
    expect(first().stock).toBe(before - 1);
    expect(s().cart).toHaveLength(0);
  });
  it("refuses underpayment", () => {
    s().addToCart(first().id);
    expect(pay(1)).toBeNull();
    expect(s().sales).toHaveLength(0);
  });
  it("refuses a cart that stock no longer covers", () => {
    s().addToCart(first().id);
    s().updateProduct(first().id, { stock: 0 });
    expect(pay(1_000_000)).toBeNull();
  });
  it("refunds once, restocks and takes the cash back out of the drawer", () => {
    const before = first().stock;
    s().addToCart(first().id);
    const sale = pay(1_000_000)!;
    const shift = () => s().shift;
    expect(expectedCash(shift(), s().sales)).toBe(shift().openingFloat + sale.totals.total);
    expect(s().refund(sale.id)).toBe(true);
    expect(s().refund(sale.id)).toBe(false);
    expect(first().stock).toBe(before);
    expect(expectedCash(shift(), s().sales)).toBe(shift().openingFloat);
  });
  it("blocks sales while the shift is closed", () => {
    s().closeShift(0);
    s().addToCart(first().id);
    expect(pay(1_000_000)).toBeNull();
  });
});

describe("inventory", () => {
  it("rejects a duplicate barcode", () => {
    const { id, ...draft } = first();
    void id;
    expect(s().addProduct({ ...draft, sku: "NEW-1" })).toMatch(/Barcode/);
  });
});
