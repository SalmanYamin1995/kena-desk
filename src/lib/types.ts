/** All money values are integer paisa (৳1 = 100). Never store floats. */
export type Paisa = number;

export type Category =
  | "Groceries"
  | "Beverages"
  | "Dairy"
  | "Snacks"
  | "Household"
  | "Personal care"
  | "Bakery"
  | "Frozen";

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: Category;
  price: Paisa;
  /** VAT percent added on top of the price. */
  vatRate: number;
  stock: number;
  lowStockAt: number;
}

export interface Discount {
  type: "percent" | "amount";
  /** Percent (0-100), or paisa off the whole line. */
  value: number;
}

export interface CartLine {
  productId: string;
  name: string;
  barcode: string;
  unitPrice: Paisa;
  vatRate: number;
  qty: number;
  discount: Discount | null;
}

export interface Totals {
  subtotal: Paisa;
  discount: Paisa;
  tax: Paisa;
  /** Adjustment to the nearest whole taka. */
  rounding: Paisa;
  total: Paisa;
  items: number;
}

export interface Tender {
  cash: Paisa;
  card: Paisa;
  mfs: Paisa;
}

export interface Sale {
  id: string;
  invoice: string;
  at: string;
  cashier: string;
  customer: string;
  /** Digits only; absent when the customer gave none. */
  phone?: string;
  lines: CartLine[];
  totals: Totals;
  /** What the customer handed over per method. */
  tender: Tender;
  change: Paisa;
  cardRef: string;
  mfsProvider: string;
  mfsRef: string;
  refundedAt: string | null;
  /** Shift whose drawer paid out the refund. */
  refundShiftId: string | null;
  shiftId: string;
}

export interface Shift {
  id: string;
  cashier: string;
  openedAt: string;
  openingFloat: Paisa;
  closedAt: string | null;
  countedCash: Paisa | null;
  expectedCash: Paisa | null;
}

export interface HeldCart {
  id: string;
  at: string;
  customer: string;
  lines: CartLine[];
}
