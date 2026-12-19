import { describe, expect, it } from "vitest";
import type { Product } from "@/lib/types";
import { type Op, type OpBody, rebase, syncMarks } from "./ops";

const p: Product = { id: "p", name: "Rice", sku: "R1", barcode: "1000", category: "Groceries", price: 100, vatRate: 0, stock: 8, lowStockAt: 2 };
let seq = 0;
const op = (body: OpBody): Op => ({ ...body, id: `op${++seq}`, seq, v: 1, at: "2026-12-19T00:00:00Z" });
const sold = (qty: number) => op({ type: "sale", data: { sale: { lines: [{ productId: "p", qty }] } as never } });
const stock = (productId: string, delta: number) => op({ type: "stock", data: { productId, delta } });
const put = (id: string, name: string) => {
  const { stock: _, ...rest } = p;
  return op({ type: "product.put", data: { product: { ...rest, id, name } } });
};

describe("rebase", () => {
  it("replays unsent movements", () => {
    expect(rebase([p], [sold(2), stock("p", 10)], [])[0].stock).toBe(16);
  });
  it("keeps a new unsent product", () => {
    expect(rebase([p], [put("q", "Oil"), stock("q", 5)], []).find((x) => x.id === "q")?.stock).toBe(5);
  });
  it("keeps a rejected new product usable", () => {
    const attention = [put("q", "Oil"), stock("q", 5)].map((o) => ({ op: o, reason: "barcode" }));
    expect(rebase([p], [], attention).find((x) => x.id === "q")?.stock).toBe(5);
  });
  it("ignores a rejected edit of a server product", () => {
    expect(rebase([p], [], [{ op: put("p", "Renamed"), reason: "x" }])[0].name).toBe("Rice");
  });
  it("does not mutate its input", () => {
    const server = [{ ...p }];
    rebase(server, [sold(2)], []);
    expect(server[0].stock).toBe(8);
  });
});

describe("syncMarks", () => {
  it("marks what each unsent entry is about", () => {
    const refund = op({ type: "refund", data: { saleId: "s1", lines: [], at: "", shiftId: "h" } });
    const open = op({ type: "shift.open", data: { shift: { id: "h" } as never } });
    expect(syncMarks([refund, open, put("q", "Oil"), stock("p", 1)], [])).toEqual({ s1: "waiting", h: "waiting", q: "waiting", p: "waiting" });
  });
  it("lets a rejection outrank a waiting entry", () => {
    expect(syncMarks([stock("p", 1)], [{ op: stock("p", 2), reason: "x" }])).toEqual({ p: "attention" });
  });
});
