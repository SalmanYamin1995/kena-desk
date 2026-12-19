import { create } from "zustand";
import * as db from "@/lib/local/db";
import { cartTotals, settle } from "@/lib/pricing";
import { CUSTOMERS, SEED_PRODUCTS } from "@/lib/seed";
import type { SetupInfo } from "@/lib/sync/api";
import { type OpBody, rebase } from "@/lib/sync/ops";
import type { CartLine, Discount, HeldCart, Paisa, Product, Sale, Shift, Tender } from "@/lib/types";

export type { HeldCart };

export type ProductDraft = Omit<Product, "id">;
export type PaymentRefs = Pick<Sale, "cardRef" | "mfsProvider" | "mfsRef" | "phone">;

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
  till: db.Till | null;
  deviceId: string | null;

  /** This browser's id, saved before it is first sent so a lost reply cannot lock the till out. */
  ensureDeviceId: () => Promise<string>;
  /** Takes the server's answer to a key. Rejects a different till while entries are waiting. */
  finishSetup: (key: string, info: SetupInfo) => Promise<void>;
  /** Shows the server's catalogue with unsent changes on top. */
  applyCatalog: (revision: number, products: Product[]) => Promise<void>;

  /** Loads this till's saved data, creating it on first run. */
  hydrate: () => Promise<void>;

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

  // These reach the server, so they resolve only once saved and reject if the save fails.
  /** Null when the sale is refused. */
  completeSale: (tender: Tender, refs: PaymentRefs) => Promise<Sale | null>;
  refund: (saleId: string) => Promise<boolean>;

  /** Both resolve to an error message, or "" when saved. */
  addProduct: (draft: ProductDraft) => Promise<string>;
  /** `shownStock` is the figure the user was editing; only the difference from it is applied. */
  updateProduct: (id: string, patch: Partial<ProductDraft>, shownStock?: number) => Promise<string>;
  removeProduct: (id: string) => Promise<void>;

  closeShift: (countedCash: Paisa) => Promise<void>;
  openShift: (cashier: string, openingFloat: Paisa) => Promise<void>;
  /** Back to demo data in memory. */
  reset: () => void;
}

const uid = () => crypto.randomUUID();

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
  till: null as db.Till | null,
  deviceId: null as string | null,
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

function validate(products: Product[], draft: ProductDraft, selfId?: string, currentStock?: number): string {
  if (!draft.name.trim()) return "Enter a product name.";
  if (!draft.sku.trim()) return "Enter an SKU.";
  if (!/^\d{4,14}$/.test(draft.barcode)) return "Barcode must be 4 to 14 digits.";
  const others = products.filter((p) => p.id !== selfId);
  if (others.some((p) => p.barcode === draft.barcode)) return "Barcode is already used by another product.";
  if (others.some((p) => p.sku.toLowerCase() === draft.sku.trim().toLowerCase())) return "SKU is already used by another product.";
  if (!(draft.price > 0)) return "Price must be above zero.";
  if (!(draft.vatRate >= 0 && draft.vatRate <= 100)) return "VAT must be between 0 and 100.";
  // Overselling across tills can leave stock below zero; saving it unchanged is fine.
  if (!Number.isInteger(draft.stock) || (draft.stock < 0 && draft.stock !== currentStock)) return "Stock must be a whole number, 0 or more.";
  if (!Number.isInteger(draft.lowStockAt) || draft.lowStockAt < 0) return "Low-stock level must be a whole number, 0 or more.";
  return "";
}

/** What a finished action changes: screen state, sale records and entries for the server. */
interface Change<T> {
  result: T;
  patch?: Partial<State>;
  clear?: boolean;
  sales?: Sale[];
  ops?: OpBody[];
}

const productPut = ({ stock: _, ...product }: Product): OpBody => ({ type: "product.put", data: { product } });

export const useStore = create<State>()((set, get) => {
      let queue: Promise<unknown> = Promise.resolve();
      /** Runs one change at a time, saving it before showing it. */
      const mutate = <T,>(plan: () => Change<T> | Promise<Change<T>>): Promise<T> => {
        const run = queue.then(async () => {
          const { result, patch, clear, sales, ops } = await plan();
          if (patch) {
            const { sales: _, ...kv } = patch;
            await db.commit({ clear, kv: kv as Partial<db.Kv>, sales, ops });
            set(patch);
          }
          return result;
        });
        queue = run.catch(() => {});
        return run;
      };
      const stockOf = (id: string) => get().products.find((p) => p.id === id)?.stock ?? 0;
      const patchLine = (id: string, patch: Partial<CartLine>) =>
        set((s) => ({ cart: s.cart.map((l) => (l.productId === id ? { ...l, ...patch } : l)) }));
      const moveStock = (lines: CartLine[], sign: 1 | -1) =>
        get().products.map((p) => {
          const line = lines.find((l) => l.productId === p.id);
          return line ? { ...p, stock: p.stock + sign * line.qty } : p;
        });
      const snapshot = (): HeldCart => ({ id: uid(), at: new Date().toISOString(), customer: get().customer, lines: get().cart });

      return {
        ...initial(),

        ensureDeviceId: () =>
          mutate(() => {
            const deviceId = get().deviceId ?? uid();
            return { result: deviceId, patch: { deviceId } };
          }),
        finishSetup: (key, info) =>
          mutate(async () => {
            const { till, deviceId, seq } = get();
            const first = !till;
            const [pending, attention] = first ? [[], []] : await Promise.all([db.pendingOps(), db.rejected()]);
            if (till && till.code !== info.code && (pending.length || attention.length))
              throw new Error(`This till has entries waiting under ${till.code}. Use a key for ${till.code}.`);
            await db.raiseOpSeq(info.lastOpSeq);
            const next: db.Till = { code: info.code, key, deviceId: deviceId!, revision: info.revision };
            const patch: Partial<State> = {
              till: next,
              products: rebase(info.products, pending, attention),
              // A different till starts from its own numbering.
              seq: till && till.code !== info.code ? info.lastInvoiceSeq : Math.max(first ? 0 : seq, info.lastInvoiceSeq),
            };
            if (!first) return { result: undefined, patch };
            const shift = newShift("Cashier 1", 5000_00);
            return {
              result: undefined,
              clear: true,
              patch: { ...patch, shift, pastShifts: [], sales: [], cart: [], held: [], cleared: [] },
              ops: [{ type: "shift.open", data: { shift } }],
            };
          }),
        applyCatalog: (revision, products) =>
          mutate(async () => {
            const { till } = get();
            if (!till) return { result: undefined };
            const [pending, attention] = await Promise.all([db.pendingOps(), db.rejected()]);
            return { result: undefined, patch: { products: rebase(products, pending, attention), till: { ...till, revision } } };
          }),

        hydrate: async () => {
          const { kv, sales } = await db.load();
          if (!kv.products) {
            const { products, shift, pastShifts, seq } = get();
            await db.commit({ kv: { products, shift, pastShifts, seq } });
          }
          set({ ...initial(), ...(kv.products ? {} : { products: get().products, shift: get().shift }), ...kv, sales });
          ready = true;
        },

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
          const line = get().cart.find((l) => l.productId === id);
          if (!line) return;
          const wanted = Math.floor(qty);
          if (wanted <= 0) get().removeLine(id);
          // Reducing is always allowed, even if another till has since emptied the shelf.
          else patchLine(id, { qty: wanted <= line.qty ? wanted : Math.min(wanted, Math.max(stockOf(id), line.qty)) });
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

        completeSale: (tender, refs) =>
          mutate<Sale | null>(() => {
            const { cart, customer, shift, seq, sales, till } = get();
            if (!cart.length || shift.closedAt) return { result: null };
            const totals = cartTotals(cart);
            const paid = settle(totals.total, tender);
            if (!paid.ok) return { result: null };
            const at = new Date();
            const day = [at.getFullYear() % 100, at.getMonth() + 1, at.getDate()].map((n) => String(n).padStart(2, "0")).join("");
            const sale: Sale = {
              id: uid(),
              invoice: `INV-${till?.code ?? "T0"}-${day}-${String(seq + 1).padStart(4, "0")}`,
              at: at.toISOString(),
              cashier: shift.cashier,
              customer,
              lines: cart,
              totals,
              tender,
              change: paid.change,
              ...refs,
              refundedAt: null,
              refundShiftId: null,
              shiftId: shift.id,
            };
            return {
              result: sale,
              patch: {
                products: moveStock(cart, -1),
                sales: [sale, ...sales],
                seq: seq + 1,
                cart: [],
                cleared: [],
                customer: CUSTOMERS[0],
              },
              sales: [sale],
              ops: [{ type: "sale", data: { sale } }],
            };
          }),
        refund: (saleId) =>
          mutate<boolean>(() => {
            const { shift, sales } = get();
            const sale = sales.find((s) => s.id === saleId);
            if (!sale || sale.refundedAt || shift.closedAt) return { result: false };
            const at = new Date().toISOString();
            const refunded = { ...sale, refundedAt: at, refundShiftId: shift.id };
            const lines = sale.lines.map(({ productId, qty }) => ({ productId, qty }));
            return {
              result: true,
              patch: { products: moveStock(sale.lines, 1), sales: sales.map((s) => (s.id === saleId ? refunded : s)) },
              sales: [refunded],
              ops: [{ type: "refund", data: { saleId, lines, at, shiftId: shift.id } }],
            };
          }),

        addProduct: (draft) =>
          mutate(() => {
            const error = validate(get().products, draft);
            if (error) return { result: error };
            const product = { ...draft, id: uid() };
            const ops: OpBody[] = [productPut(product)];
            if (product.stock) ops.push({ type: "stock", data: { productId: product.id, delta: product.stock } });
            return { result: "", patch: { products: [...get().products, product] }, ops };
          }),
        updateProduct: (id, patch, shownStock) =>
          mutate(() => {
            const current = get().products.find((p) => p.id === id);
            if (!current) return { result: "Product not found." };
            const shown = shownStock ?? current.stock;
            const typed = { ...current, stock: shown, ...patch };
            const error = validate(get().products, typed, id, shown);
            if (error) return { result: error };
            const delta = typed.stock - shown;
            const next = { ...typed, stock: current.stock + delta };
            const ops: OpBody[] = [productPut(next)];
            if (delta) ops.push({ type: "stock", data: { productId: id, delta } });
            return { result: "", patch: { products: get().products.map((p) => (p.id === id ? next : p)) }, ops };
          }),
        removeProduct: (id) =>
          mutate(() => ({
            result: undefined,
            patch: { products: get().products.filter((p) => p.id !== id), cart: get().cart.filter((l) => l.productId !== id) },
            ops: [{ type: "product.delete", data: { productId: id } }],
          })),

        closeShift: (countedCash) =>
          mutate(() => {
            const { shift, sales, pastShifts } = get();
            if (shift.closedAt) return { result: undefined };
            const closed = { ...shift, closedAt: new Date().toISOString(), countedCash, expectedCash: expectedCash(shift, sales) };
            return {
              result: undefined,
              patch: { shift: closed, pastShifts: [closed, ...pastShifts] },
              ops: [{ type: "shift.close", data: { shift: closed } }],
            };
          }),
        openShift: (cashier, openingFloat) =>
          mutate(() => {
            if (!get().shift.closedAt) return { result: undefined };
            const shift = newShift(cashier.trim() || "Cashier 1", openingFloat);
            return { result: undefined, patch: { shift }, ops: [{ type: "shift.open", data: { shift } }] };
          }),
        reset: () => {
          ready = false;
          set(initial());
        },
      };
});

/** Set once saved data is loaded, so demo data never overwrites it. */
let ready = false;

// The cart is not sent to the server, but it should survive a reload.
useStore.subscribe((s, prev) => {
  if (!ready) return;
  if (s.cart === prev.cart && s.customer === prev.customer && s.held === prev.held && s.cleared === prev.cleared) return;
  const { cart, customer, held, cleared } = s;
  db.commit({ kv: { cart, customer, held, cleared } }).catch((error) => console.error("Could not save the cart", error));
});
