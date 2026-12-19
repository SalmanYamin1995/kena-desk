import type { Sale } from "./types";

const sameDay = (iso: string, day: Date) => new Date(iso).toDateString() === day.toDateString();

/** Figures for one local calendar day. Refunds count on the day they are paid out. */
export function summarizeDay(sales: Sale[], day: Date) {
  const sold = sales.filter((s) => sameDay(s.at, day));
  const refunded = sales.filter((s) => s.refundedAt && sameDay(s.refundedAt, day));
  const methods = { cash: 0, card: 0, mfs: 0 };
  const units = new Map<string, number>();
  let gross = 0, items = 0, refunds = 0;

  const move = (s: Sale, sign: 1 | -1) => {
    methods.cash += sign * (s.tender.cash - s.change);
    methods.card += sign * s.tender.card;
    methods.mfs += sign * s.tender.mfs;
  };
  for (const s of sold) {
    move(s, 1);
    gross += s.totals.total;
    if (s.refundedAt) continue; // returned goods do not count as sold
    items += s.totals.items;
    for (const l of s.lines) units.set(l.name, (units.get(l.name) ?? 0) + l.qty);
  }
  for (const s of refunded) {
    move(s, -1);
    refunds += s.totals.total;
  }
  return {
    revenue: gross - refunds,
    refunds,
    count: sold.length,
    items,
    average: sold.length ? Math.round(gross / sold.length) : 0,
    methods,
    top: [...units].map(([name, qty]) => ({ name, qty })).sort((a, b) => b.qty - a.qty).slice(0, 5),
  };
}
