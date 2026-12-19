import { describe, expect, it } from "vitest";
import { cartTotals, lineAmounts, settle } from "./pricing";
import type { CartLine } from "./types";

const line = (over: Partial<CartLine> = {}): CartLine => ({
  productId: "p1", name: "Item", barcode: "1", unitPrice: 10000, vatRate: 0, qty: 1, discount: null, ...over,
});

describe("lineAmounts", () => {
  it("applies VAT after the discount", () => {
    expect(lineAmounts(line({ qty: 2, vatRate: 15, discount: { type: "percent", value: 10 } })))
      .toEqual({ gross: 20000, discount: 2000, tax: 2700, net: 20700 });
  });
  it("never discounts below zero", () => {
    expect(lineAmounts(line({ discount: { type: "amount", value: 99999 } })).net).toBe(0);
  });
  it("clamps a percent discount to 100", () => {
    expect(lineAmounts(line({ discount: { type: "percent", value: 250 } })).discount).toBe(10000);
  });
});

describe("cartTotals", () => {
  it("rounds the payable total to whole taka and reports the difference", () => {
    const t = cartTotals([line({ unitPrice: 3333, vatRate: 5, qty: 1 })]);
    expect(t).toMatchObject({ subtotal: 3333, tax: 167, rounding: 0, total: 3500, items: 1 });
    expect(cartTotals([line({ unitPrice: 12375 })])).toMatchObject({ rounding: 25, total: 12400 });
  });
});

describe("settle", () => {
  it("gives change from cash only", () => {
    expect(settle(8000, { cash: 10000, card: 0, mfs: 0 })).toMatchObject({ ok: true, change: 2000, due: 0 });
  });
  it("accepts a split payment", () => {
    expect(settle(10000, { cash: 3000, card: 5000, mfs: 2000 })).toMatchObject({ ok: true, change: 0 });
  });
  it("reports the amount still due", () => {
    expect(settle(10000, { cash: 3000, card: 0, mfs: 0 })).toMatchObject({ ok: false, due: 7000 });
  });
  it("rejects card and mobile payments above the total", () => {
    expect(settle(10000, { cash: 0, card: 8000, mfs: 3000 }).error).toMatch(/more than the total/);
  });
  it("rejects a barcode scanned into the cash field", () => {
    expect(settle(10000, { cash: 894000000001200, card: 0, mfs: 0 }).error).toMatch(/barcode/);
  });
  it("rejects cash when card and mobile already cover the bill", () => {
    expect(settle(10000, { cash: 500, card: 10000, mfs: 0 }).ok).toBe(false);
  });
});
