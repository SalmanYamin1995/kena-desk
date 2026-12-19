import { describe, expect, it } from "vitest";
import type { Op } from "@/lib/sync/ops";
import type { Sale } from "@/lib/types";
import { addUnsent, normalizePhone, purchases } from "./customer";

const sale = (id: string, total: number, phone = "01712345678", refundedAt: string | null = null) =>
  ({ id, phone, refundedAt, totals: { total } }) as Sale;
const sold = (s: Sale) => ({ type: "sale", data: { sale: s } }) as Op;
const refunded = (saleId: string) => ({ type: "refund", data: { saleId } }) as Op;

describe("normalizePhone", () => {
  it("reads the ways one number gets typed as the same number", () => {
    for (const typed of ["01712345678", "01712-345678", " 01712 345 678 ", "+8801712345678", "8801712345678"])
      expect(normalizePhone(typed)).toBe("01712345678");
  });
  it("refuses something that is not a phone number", () => {
    for (const typed of ["", "017", "abc01712345678", "1".repeat(16)]) expect(normalizePhone(typed)).toBeNull();
  });
});

describe("purchases", () => {
  it("counts this number's sales and leaves out refunded ones", () => {
    const sales = [sale("a", 100), sale("b", 250), sale("c", 999, "01999999999"), sale("d", 500, "01712345678", "now")];
    expect(purchases(sales, "01712345678")).toEqual({ count: 2, total: 350 });
  });
  it("adds what the server has not heard about yet, once", () => {
    const sales = [sale("new", 100), sale("old", 40, "01712345678", "now")];
    // The server has "old" and one other sale; "new" and the refund of "old" are still queued.
    expect(addUnsent({ count: 2, total: 240 }, [sold(sales[0]), refunded("old")], sales, "01712345678")).toEqual({ count: 2, total: 300 });
  });
  it("ignores a queued sale that was refunded before it was ever sent", () => {
    const gone = sale("x", 100, "01712345678", "now");
    expect(addUnsent({ count: 0, total: 0 }, [sold(gone), refunded("x")], [gone], "01712345678")).toEqual({ count: 0, total: 0 });
  });
});
