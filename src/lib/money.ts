import type { Paisa } from "./types";

const format = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const taka = (p: Paisa) => `${p < 0 ? "-" : ""}৳${format.format(Math.abs(p) / 100)}`;

/** Parses typed taka ("12", "12.5") to paisa. Returns null for anything else. */
export function parseTaka(input: string): Paisa | null {
  const s = input.trim();
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}
