import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { cartTotals, settle } from "@/lib/pricing";
import { CUSTOMERS, SEED_PRODUCTS } from "@/lib/seed";
import type { CartLine, Discount, Paisa, Product, Sale, Shift, Tender } from "@/lib/types";

export interface HeldCart {
  id: string;
  at: string;
  customer: string;
  lines: CartLine[];
}

export type ProductDraft = Omit<Product, "id">;
export type PaymentRefs = Pick<Sale, "cardRef" | "mfsProvider" | "mfsRef">;

interface State {
  products: Product[];
  cart: CartLine[];
  customer: string;
  held: HeldCart[];
  cleared: CartLine[];
  sales: Sale[];
  shift: Shift;
  pastShifts: Shift[];
  seq: number;

  /** False when stock does not allow another unit. */
  addToCart: (productId: string) => boolean;
  setQty: (productId: string, qty: number) => void;
  setDiscount: (productId: string, discount: Discount | null) => void;
  removeLine: (productId: string) => void;
  setCustomer: (customer: string) => void;
  clearCart: () => void;
  undoClear: () => void;
  holdCart: () => void;
  recallCart: (id: string) => void;
  discardHeld: (id: string) => void;

  completeSale: (tender: Tender, refs: PaymentRefs) => Sale | null;
  refund: (saleId: string) => boolean;

  /** Both return an error message, or "" when saved. */
  addProduct: (draft: ProductDraft) => string;
  updateProduct: (id: string, patch: Partial<ProductDraft>) => string;
  removeProduct: (id: string) => void;

  closeShift: (countedCash: Paisa) => void;
  openShift: (cashier: string, openingFloat: Paisa) => void;
  reset: () => void;
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const newShift = (cashier: string, openingFloat: Paisa): Shift => ({
  id: uid(), cashier, openingFloat, openedAt: new Date().toISOString(),
  closedAt: null, countedCash: null, expectedCash: null,
});

const initial = () => ({
  products: SEED_PRODUCTS.map((p) => ({ ...p })),
  cart: [] as CartLine[],
  customer: CUSTOMERS[0],
  held: [] as HeldCart[],
  cleared: [] as CartLine[],
  sales: [] as Sale[],
  shift: newShift("Cashier 1", 5000_00),
  pastShifts: [] as Shift[],
  seq: 0,
});

/** Cash the drawer should hold: float, plus cash kept from sales, minus cash refunded. */
export function expectedCash(shift: Shift, sales: Sale[]): Paisa {
  return sales.reduce((sum, s) => {
    const kept = s.tender.cash - s.change;
    if (s.shiftId === shift.id) sum += kept;
    if (s.refundShiftId === shift.id) sum -= kept;
    return sum;
  }, shift.openingFloat);
}

function validate(products: Product[], draft: ProductDraft, selfId?: string): string {
  if (!draft.name.trim()) return "Enter a product name.";
  if (!draft.sku.trim()) return "Enter an SKU.";
  if (!/^\d{4,14}$/.test(draft.barcode)) return "Barcode must be 4 to 14 digits.";
  const others = products.filter((p) => p.id !== selfId);
  if (others.some((p) => p.barcode === draft.barcode)) return "Barcode is already used by another product.";
  if (others.some((p) => p.sku.toLowerCase() === draft.sku.trim().toLowerCase())) return "SKU is already used by another product.";
  if (!(draft.price > 0)) return "Price must be above zero.";
  if (!(draft.vatRate >= 0 && draft.vatRate <= 100)) return "VAT must be between 0 and 100.";
  if (!Number.isInteger(draft.stock) || draft.stock < 0) return "Stock must be a whole number, 0 or more.";
  if (!Number.isInteger(draft.lowStockAt) || draft.lowStockAt < 0) return "Low-stock level must be a whole number, 0 or more.";
  return "";
}

const memory: StateStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

export const useStore = create<State>()(
  persist(
    (set, get) => {
      const stockOf = (id: string) => get().products.find((p) => p.id === id)?.stock ?? 0;
      const patchLine = (id: string, patch: Partial<CartLine>) =>
        set((s) => ({ cart: s.cart.map((l) => (l.productId === id ? { ...l, ...patch } : l)) }));
      const moveStock = (lines: CartLine[], sign: 1 | -1) =>
        set((s) => ({
          products: s.products.map((p) => {
            const line = lines.find((l) => l.productId === p.id);
            return line ? { ...p, stock: p.stock + sign * line.qty } : p;
          }),
        }));
      const snapshot = (): HeldCart => ({ id: uid(), at: new Date().toISOString(), customer: get().customer, lines: get().cart });

      return {
        ...initial(),

        addToCart: (id) => {
          const p = get().products.find((x) => x.id === id);
          if (!p) return false;
          const line = get().cart.find((l) => l.productId === id);
          if ((line?.qty ?? 0) >= p.stock) return false;
          if (line) patchLine(id, { qty: line.qty + 1 });
          else
            set((s) => ({
              cart: [...s.cart, { productId: id, name: p.name, barcode: p.barcode, unitPrice: p.price, vatRate: p.vatRate, qty: 1, discount: null }],
            }));
          return true;
        },
        setQty: (id, qty) => {
          const next = Math.min(Math.floor(qty), stockOf(id));
          if (next <= 0) get().removeLine(id);
          else patchLine(id, { qty: next });
        },
        setDiscount: (id, discount) => patchLine(id, { discount }),
        removeLine: (id) => set((s) => ({ cart: s.cart.filter((l) => l.productId !== id) })),
        setCustomer: (customer) => set({ customer }),
        clearCart: () => {
          if (get().cart.length) set((s) => ({ cleared: s.cart, cart: [], customer: CUSTOMERS[0] }));
        },
        undoClear: () => {
          if (!get().cart.length) set((s) => ({ cart: s.cleared, cleared: [] }));
        },
        holdCart: () => {
          if (get().cart.length) set((s) => ({ held: [...s.held, snapshot()], cart: [], customer: CUSTOMERS[0] }));
        },
        recallCart: (id) => {
          const target = get().held.find((h) => h.id === id);
          if (!target) return;
          const current = get().cart.length ? [snapshot()] : [];
          set((s) => ({
            held: [...s.held.filter((h) => h.id !== id), ...current],
            cart: target.lines,
            customer: target.customer,
          }));
        },
        discardHeld: (id) => set((s) => ({ held: s.held.filter((h) => h.id !== id) })),

        completeSale: (tender, refs) => {
          const { cart, customer, shift, seq } = get();
          if (!cart.length || shift.closedAt) return null;
          if (cart.some((l) => l.qty > stockOf(l.productId))) return null;
          const totals = cartTotals(cart);
          const result = settle(totals.total, tender);
          if (!result.ok) return null;
          const at = new Date();
          const day = [at.getFullYear() % 100, at.getMonth() + 1, at.getDate()].map((n) => String(n).padStart(2, "0")).join("");
          const sale: Sale = {
            id: uid(),
            invoice: `INV-${day}-${String(seq + 1).padStart(4, "0")}`,
            at: at.toISOString(),
            cashier: shift.cashier,
            customer,
            lines: cart,
            totals,
            tender,
            change: result.change,
            ...refs,
            refundedAt: null,
            refundShiftId: null,
            shiftId: shift.id,
          };
          moveStock(cart, -1);
          set((s) => ({ sales: [sale, ...s.sales], seq: seq + 1, cart: [], cleared: [], customer: CUSTOMERS[0] }));
          return sale;
        },
        refund: (saleId) => {
          const { shift, sales } = get();
          const sale = sales.find((s) => s.id === saleId);
          if (!sale || sale.refundedAt || shift.closedAt) return false;
          moveStock(sale.lines, 1);
          set({
            sales: sales.map((s) => (s.id === saleId ? { ...s, refundedAt: new Date().toISOString(), refundShiftId: shift.id } : s)),
          });
          return true;
        },

        addProduct: (draft) => {
          const error = validate(get().products, draft);
          if (!error) set((s) => ({ products: [...s.products, { ...draft, id: uid() }] }));
          return error;
        },
        updateProduct: (id, patch) => {
          const current = get().products.find((p) => p.id === id);
          if (!current) return "Product not found.";
          const next = { ...current, ...patch };
          const error = validate(get().products, next, id);
          if (!error) set((s) => ({ products: s.products.map((p) => (p.id === id ? next : p)) }));
          return error;
        },
        removeProduct: (id) => {
          set((s) => ({ products: s.products.filter((p) => p.id !== id) }));
          get().removeLine(id);
        },

        closeShift: (countedCash) => {
          const { shift, sales } = get();
          if (shift.closedAt) return;
          const closed = { ...shift, closedAt: new Date().toISOString(), countedCash, expectedCash: expectedCash(shift, sales) };
          set((s) => ({ shift: closed, pastShifts: [closed, ...s.pastShifts] }));
        },
        openShift: (cashier, openingFloat) => {
          if (get().shift.closedAt) set({ shift: newShift(cashier.trim() || "Cashier 1", openingFloat) });
        },
        reset: () => set(initial()),
      };
    },
    {
      name: "kena-desk",
      version: 1,
      skipHydration: true,
      storage: createJSONStorage(() => (typeof window === "undefined" ? memory : localStorage)),
    },
  ),
);
