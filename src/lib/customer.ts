import type { Op } from "@/lib/sync/ops";
import type { Paisa, Sale } from "@/lib/types";

export interface Purchases {
  count: number;
  total: Paisa;
}

/** One spelling per number, so a customer's purchases add up. Null if it is not a phone number. */
export function normalizePhone(typed: string): string | null {
  if (!/^\+?[\d\s-]+$/.test(typed.trim())) return null;
  // Bangladeshi numbers are written with or without the country code.
  const digits = typed.replace(/\D/g, "").replace(/^880(?=1\d{9}$)/, "0");
  return digits.length >= 6 && digits.length <= 15 ? digits : null;
}

const add = (to: Purchases, sale: Sale, sign: 1 | -1 = 1): Purchases => ({
  count: to.count + sign,
  total: to.total + sign * sale.totals.total,
});

/** What these sales say the customer has bought. Refunded sales do not count. */
export const purchases = (sales: Sale[], phone: string): Purchases =>
  sales.filter((s) => s.phone === phone && !s.refundedAt).reduce((sum, s) => add(sum, s), { count: 0, total: 0 });

/** The server's figures, corrected for this till's sales and refunds that it does not have yet. */
export function addUnsent(server: Purchases, unsent: Op[], sales: Sale[], phone: string): Purchases {
  const queued = new Set<string>();
  let sum = server;
  for (const op of unsent) {
    if (op.type !== "sale" || op.data.sale.phone !== phone) continue;
    queued.add(op.data.sale.id);
    if (!sales.find((s) => s.id === op.data.sale.id)?.refundedAt) sum = add(sum, op.data.sale);
  }
  for (const op of unsent) {
    if (op.type !== "refund" || queued.has(op.data.saleId)) continue;
    const sale = sales.find((s) => s.id === op.data.saleId);
    if (sale?.phone === phone) sum = add(sum, sale, -1);
  }
  return sum;
}
