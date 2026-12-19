import type { CartLine, Paisa, Tender, Totals } from "./types";

export function lineAmounts(line: CartLine) {
  const gross = line.unitPrice * line.qty;
  const d = line.discount;
  const raw = !d ? 0 : d.type === "percent" ? Math.round((gross * Math.min(d.value, 100)) / 100) : d.value;
  const discount = Math.min(Math.max(raw, 0), gross);
  const tax = Math.round(((gross - discount) * line.vatRate) / 100);
  return { gross, discount, tax, net: gross - discount + tax };
}

export function cartTotals(lines: CartLine[]): Totals {
  let subtotal = 0, discount = 0, tax = 0, items = 0;
  for (const line of lines) {
    const a = lineAmounts(line);
    subtotal += a.gross;
    discount += a.discount;
    tax += a.tax;
    items += line.qty;
  }
  const exact = subtotal - discount + tax;
  const total = Math.round(exact / 100) * 100;
  return { subtotal, discount, tax, rounding: total - exact, total, items };
}

/** Cash this far above the balance is almost certainly a scanned barcode. */
const MAX_OVERPAY: Paisa = 10_000_00;

export function settle(total: Paisa, tender: Tender) {
  const nonCash = tender.card + tender.mfs;
  const paid = tender.cash + nonCash;
  const due = Math.max(total - paid, 0);
  let error = "";
  if (nonCash > total) error = "Card and mobile payments add up to more than the total.";
  else if (tender.cash > total - nonCash + MAX_OVERPAY) error = "Cash is far above the total. Was a barcode scanned here?";
  else if (tender.cash > 0 && nonCash > 0 && nonCash >= total) error = "Card and mobile already cover the bill. Remove the cash amount.";
  const ok = !error && due === 0;
  return { ok, error, due, change: ok ? paid - total : 0 };
}
