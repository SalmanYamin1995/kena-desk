import { readFileSync } from "node:fs";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Op, OpBody } from "@/lib/sync/ops";
import type { Product, Sale } from "@/lib/types";
import { applyOps } from "./apply";
import { catalog } from "./catalog";
import { customerPurchases } from "./customer";
import type { Db } from "./db";
import { addTill, authenticate, setupInfo } from "./tills";

const lite = new PGlite();
const wrap = (q: PGlite | Transaction): Db => ({
  query: async <T>(sql: string, params?: unknown[]) => (await q.query<T>(sql, params)).rows,
  tx: (run) => lite.transaction((t) => run(wrap(t))),
});
const db = wrap(lite);
const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");

beforeAll(async () => {
  await lite.exec(schema);
  await lite.exec(schema); // safe to run twice
}, 60_000);
beforeEach(async () => {
  await lite.exec(
    "truncate tills, applied_ops, products, sales, sale_lines, shifts, stock_movements; update catalog_revision set revision = 1",
  );
});

let seq = 0;
const op = (body: OpBody): Op => ({ ...body, id: crypto.randomUUID(), seq: ++seq, v: 1, at: new Date().toISOString() });
const product = (id: string, barcode = id + "-code"): Omit<Product, "stock"> => ({
  id, barcode, name: id, sku: id, category: "Groceries", price: 100, vatRate: 5, lowStockAt: 2,
});
const put = (id: string, barcode?: string) => op({ type: "product.put", data: { product: product(id, barcode) } });
const stock = (productId: string, delta: number) => op({ type: "stock", data: { productId, delta } });
const sale = (productId: string, invoice = "INV-T1-261219-0001") =>
  op({
    type: "sale",
    data: {
      sale: {
        id: crypto.randomUUID(), invoice, at: new Date().toISOString(), cashier: "A", customer: "Walk-in",
        lines: [{ productId, name: productId, barcode: "1", unitPrice: 100, vatRate: 0, qty: 1, discount: null }],
        totals: { total: 100 }, shiftId: "s",
      } as unknown as Sale,
    },
  });
const statuses = async (ops: Op[], till = "T1") => (await applyOps(db, till, ops)).map((r) => r.status);
const stockOf = async (id: string) => (await catalog(db, 0)).products!.find((p) => p.id === id)?.stock;
const count = async (table: string) => (await db.query<{ n: number }>(`select count(*)::int as n from ${table}`))[0].n;

describe("applying entries", () => {
  it("applies a sale once", async () => {
    await applyOps(db, "T1", [put("p"), stock("p", 5)]);
    const s = sale("p");
    expect(await statuses([s])).toEqual(["applied"]);
    expect(await statuses([s])).toEqual(["duplicate"]);
    expect(await count("sales")).toBe(1);
    expect(await stockOf("p")).toBe(4);
  });
  it("lets two tills oversell", async () => {
    await applyOps(db, "T1", [put("p"), stock("p", 1)]);
    expect(await statuses([sale("p")])).toEqual(["applied"]);
    expect(await statuses([sale("p", "INV-T2-261219-0001")], "T2")).toEqual(["applied"]);
    expect(await stockOf("p")).toBe(-1);
  });
  it("rejects a used barcode and carries on", async () => {
    await applyOps(db, "T1", [put("p", "111")]);
    const results = await applyOps(db, "T1", [put("q", "111"), put("r", "222")]);
    expect(results.map((r) => r.status)).toEqual(["rejected", "applied"]);
    expect(results[0]).toMatchObject({ reason: expect.stringMatching(/barcode/i) });
    expect(await count("applied_ops")).toBe(2);
  });
  it("rejects a malformed entry instead of failing the batch", async () => {
    const bad = { ...stock("p", 1), data: {} } as unknown as Op;
    const badDate = { ...sale("p"), at: "yesterday-ish" };
    expect(await statuses([bad, badDate, put("p")])).toEqual(["rejected", "rejected", "applied"]);
  });
  it("never lets one bad entry hold up the queue", async () => {
    const huge = put("p") as Extract<Op, { type: "product.put" }>;
    huge.data.product.sku = "x".repeat(5000);
    const hole = { ...sale("p"), data: { sale: { id: "h", invoice: "i", lines: [null], totals: { total: 1 } } } } as unknown as Op;
    expect(await statuses([huge, hole, null as unknown as Op, put("q")])).toEqual(["rejected", "rejected", "rejected", "applied"]);
  });
  it("treats a broken database as down, not as a bad entry", async () => {
    const broken: Db = { ...db, tx: () => Promise.reject(Object.assign(new Error("relation does not exist"), { code: "42P01" })) };
    await expect(applyOps(broken, "T1", [put("p")])).rejects.toThrow("relation");
  });
  it("accepts a sale of a product it never got", async () => {
    expect(await statuses([sale("ghost")])).toEqual(["applied"]);
  });
  it("edit keeps stock; delete hides", async () => {
    await applyOps(db, "T1", [put("p"), stock("p", 5), put("p")]);
    expect(await stockOf("p")).toBe(5);
    await applyOps(db, "T1", [op({ type: "product.delete", data: { productId: "p" } })]);
    expect(await stockOf("p")).toBeUndefined();
  });
  it("refunds once", async () => {
    await applyOps(db, "T1", [put("p"), stock("p", 5)]);
    const s = sale("p") as Extract<Op, { type: "sale" }>;
    const refund = () =>
      op({ type: "refund", data: { saleId: s.data.sale.id, lines: [{ productId: "p", qty: 1 }], at: new Date().toISOString(), shiftId: "s" } });
    expect(await statuses([s, refund(), refund()])).toEqual(["applied", "applied", "applied"]);
    expect(await stockOf("p")).toBe(5);
  });
  it("sends products only when the revision moved", async () => {
    await applyOps(db, "T1", [put("p")]);
    const first = await catalog(db, 0);
    expect(first.products).toHaveLength(1);
    expect((await catalog(db, first.revision)).products).toBeUndefined();
  });
});

describe("customers", () => {
  it("totals one number's purchases across tills, without refunded sales", async () => {
    const buy = (invoice: string, phone?: string) => {
      const o = sale("p", invoice) as Extract<Op, { type: "sale" }>;
      o.data.sale.phone = phone;
      return o;
    };
    const first = buy("INV-T1-261219-0001", "01712345678");
    await applyOps(db, "T1", [first, buy("INV-T1-261219-0002")]);
    await applyOps(db, "T2", [buy("INV-T2-261219-0001", "01712345678"), buy("INV-T2-261219-0002", "01712345678")]);
    await applyOps(db, "T1", [op({ type: "refund", data: { saleId: first.data.sale.id, lines: [], at: new Date().toISOString(), shiftId: "s" } })]);
    expect(await customerPurchases(db, "01712345678")).toEqual({ count: 2, total: 200 });
    expect(await customerPurchases(db, "01999999999")).toEqual({ count: 0, total: 0 });
  });
});

describe("tills", () => {
  it("binds a key to one device", async () => {
    const key = await addTill(db, "T1");
    expect(await authenticate(db, key, "d1")).toBe("T1");
    await expect(authenticate(db, key, "d2")).rejects.toMatchObject({ status: 409 });
    await expect(authenticate(db, "wrong", "d1")).rejects.toMatchObject({ status: 401 });
    const next = await addTill(db, "T1");
    await expect(authenticate(db, key, "d1")).rejects.toMatchObject({ status: 401 });
    expect(await authenticate(db, next, "d2")).toBe("T1");
  });
  it("refuses a code that would break invoice numbers", async () => {
    await expect(addTill(db, "till-1")).rejects.toThrow();
  });
  it("reports where a till left off", async () => {
    await addTill(db, "T1");
    seq = 11;
    await applyOps(db, "T1", [sale("p", "INV-T1-261219-0007")]);
    expect(await setupInfo(db, "T1")).toEqual({ code: "T1", lastOpSeq: 12, lastInvoiceSeq: 7 });
  });
});
