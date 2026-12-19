import { create } from "zustand";
import { useStore } from "./store";

export type CategoryFilter = string;

interface Toast {
  id: number;
  tone: "info" | "error";
  text: string;
  undo?: () => void;
}

interface UiState {
  query: string;
  category: CategoryFilter;
  flash: { productId: string; n: number } | null;
  toast: Toast | null;
  paymentOpen: boolean;
  receiptId: string | null;
  setQuery: (query: string) => void;
  setCategory: (category: CategoryFilter) => void;
  notify: (text: string, opts?: { tone?: Toast["tone"]; undo?: () => void }) => void;
  dismiss: () => void;
  /** Adds one unit and gives instant feedback. */
  add: (productId: string) => boolean;
  openPayment: () => void;
  closePayment: () => void;
  showReceipt: (saleId: string | null) => void;
  hold: () => void;
  clear: () => void;
}

let toastId = 0;

export const useUi = create<UiState>()((set, get) => ({
  query: "",
  category: "All",
  flash: null,
  toast: null,
  paymentOpen: false,
  receiptId: null,
  setQuery: (query) => set({ query }),
  setCategory: (category) => set({ category }),
  notify: (text, opts) => set({ toast: { id: ++toastId, text, tone: opts?.tone ?? "info", undo: opts?.undo } }),
  dismiss: () => set({ toast: null }),
  add: (productId) => {
    const store = useStore.getState();
    const ok = store.addToCart(productId);
    if (ok) set((s) => ({ flash: { productId, n: (s.flash?.n ?? 0) + 1 }, toast: null }));
    else {
      const p = store.products.find((x) => x.id === productId);
      if (p) get().notify(p.stock ? `Only ${p.stock} of ${p.name} in stock.` : `${p.name} is out of stock.`, { tone: "error" });
    }
    return ok;
  },
  openPayment: () => {
    const { cart, shift, products } = useStore.getState();
    const { notify } = get();
    if (!cart.length) return notify("Cart is empty. Scan an item first.", { tone: "error" });
    if (shift.closedAt) return notify("The shift is closed. Open one under Reports.", { tone: "error" });
    const short = cart.find((l) => l.qty > (products.find((p) => p.id === l.productId)?.stock ?? 0));
    if (short) return notify(`Not enough stock for ${short.name}. Adjust the cart.`, { tone: "error" });
    set({ paymentOpen: true, toast: null });
  },
  closePayment: () => set({ paymentOpen: false }),
  showReceipt: (receiptId) => set({ receiptId }),
  hold: () => {
    if (!useStore.getState().cart.length) return get().notify("Nothing to hold.", { tone: "error" });
    useStore.getState().holdCart();
    get().notify("Cart held. Recall it from the cart panel.");
  },
  clear: () => {
    if (!useStore.getState().cart.length) return;
    useStore.getState().clearCart();
    get().notify("Cart cleared.", { undo: () => useStore.getState().undoClear() });
  },
}));
