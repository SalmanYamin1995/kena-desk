import { describe, expect, it } from "vitest";
import { summarizeDay } from "./report";
import type { Sale } from "./types";

const sale = (at: string, refundedAt: string | null = null): Sale => ({
  id: at, invoice: at, at, cashier: "c", customer: "w", cardRef: "", mfsProvider: "", mfsRef: "",
  lines: [{ productId: "p", name: "Rice", barcode: "1", unitPrice: 5000, vatRate: 0, qty: 2, discount: null }],
  totals: { subtotal: 10000, discount: 0, tax: 0, rounding: 0, total: 10000, items: 2 },
  tender: { cash: 7000, card: 4000, mfs: 0 }, change: 1000, refundedAt, refundShiftId: null, shiftId: "s",
});

describe("summarizeDay", () => {
  const day = new Date(2026, 4, 10, 12);
  const today = new Date(2026, 4, 10, 9).toISOString();
  const yesterday = new Date(2026, 4, 9, 9).toISOString();

  it("counts only today's sales and splits them by method, net of change", () => {
    expect(summarizeDay([sale(today), sale(yesterday)], day)).toMatchObject({
      revenue: 10000, count: 1, items: 2, average: 10000, methods: { cash: 6000, card: 4000, mfs: 0 },
      top: [{ name: "Rice", qty: 2 }],
    });
  });
  it("takes today's refunds off revenue", () => {
    expect(summarizeDay([sale(yesterday, today)], day)).toMatchObject({
      revenue: -10000, refunds: 10000, count: 0, methods: { cash: -6000, card: -4000, mfs: 0 },
    });
  });
  it("leaves refunded sales out of items and top sellers", () => {
    expect(summarizeDay([sale(today, today)], day)).toMatchObject({ items: 0, top: [] });
  });
});
