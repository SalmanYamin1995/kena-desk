import type { Product, Sale, Shift } from "@/lib/types";

export type OpBody =
  | { type: "sale"; data: { sale: Sale } }
  | { type: "refund"; data: { saleId: string; lines: { productId: string; qty: number }[]; at: string; shiftId: string } }
  | { type: "stock"; data: { productId: string; delta: number } }
  | { type: "product.put"; data: { product: Omit<Product, "stock"> } }
  | { type: "product.delete"; data: { productId: string } }
  | { type: "shift.open"; data: { shift: Shift } }
  | { type: "shift.close"; data: { shift: Shift } };

/** One change waiting to reach the server. */
export type Op = OpBody & { id: string; seq: number; v: 1; at: string };

export interface Rejected {
  op: Op;
  reason: string;
}

export type OpResult =
  | { id: string; status: "applied" | "duplicate" }
  | { id: string; status: "rejected"; reason: string };

function apply(products: Map<string, Product>, op: Op) {
  const move = (id: string, delta: number) => {
    const p = products.get(id);
    if (p) products.set(id, { ...p, stock: p.stock + delta });
  };
  switch (op.type) {
    case "sale":
      for (const l of op.data.sale.lines) move(l.productId, -l.qty);
      break;
    case "refund":
      for (const l of op.data.lines) move(l.productId, l.qty);
      break;
    case "stock":
      move(op.data.productId, op.data.delta);
      break;
    case "product.put": {
      const { product } = op.data;
      products.set(product.id, { ...product, stock: products.get(product.id)?.stock ?? 0 });
      break;
    }
    case "product.delete":
      products.delete(op.data.productId);
  }
}

/** The server's catalogue with this till's not-yet-accepted changes on top. */
export function rebase(server: Product[], pending: Op[], attention: Rejected[]): Product[] {
  const products = new Map(server.map((p) => [p.id, p]));
  const onServer = new Set(products.keys());
  // A rejected product only this till knows about must stay sellable here.
  for (const { op } of [...attention].sort((a, b) => a.op.seq - b.op.seq)) {
    if (op.type === "product.put" && !onServer.has(op.data.product.id)) apply(products, op);
    if (op.type === "stock" && !onServer.has(op.data.productId)) apply(products, op);
  }
  for (const op of [...pending].sort((a, b) => a.seq - b.seq)) apply(products, op);
  return [...products.values()];
}

export type SyncMark = "waiting" | "attention";

/** The sale, product or shift an entry is about. */
function subject(op: Op): string {
  switch (op.type) {
    case "sale": return op.data.sale.id;
    case "refund": return op.data.saleId;
    case "stock":
    case "product.delete": return op.data.productId;
    case "product.put": return op.data.product.id;
    case "shift.open":
    case "shift.close": return op.data.shift.id;
  }
}

/** Ids with changes the server does not have yet. Anything absent is synced. */
export function syncMarks(pending: Op[], attention: Rejected[]): Record<string, SyncMark> {
  const marks: Record<string, SyncMark> = {};
  for (const op of pending) marks[subject(op)] = "waiting";
  for (const { op } of attention) marks[subject(op)] = "attention";
  return marks;
}
