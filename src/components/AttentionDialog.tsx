"use client";

import { X } from "lucide-react";
import type { Op } from "@/lib/sync/ops";
import { useStore } from "@/store/store";
import { retryEntry, useSync } from "@/store/sync";
import { Button, Dialog } from "./ui";

function describe(op: Op, productName: (id: string) => string) {
  switch (op.type) {
    case "sale": return `Sale ${op.data.sale.invoice}`;
    case "refund": return "Refund";
    case "stock": return `Stock change of ${op.data.delta} for ${productName(op.data.productId)}`;
    case "product.put": return `Product ${op.data.product.name}`;
    case "product.delete": return `Deleting ${productName(op.data.productId)}`;
    case "shift.open": return "Opening a shift";
    case "shift.close": return "Closing a shift";
  }
}

/** Entries the server would not accept, kept until they go through. */
export function AttentionDialog({ onClose }: { onClose: () => void }) {
  const attention = useSync((s) => s.attention);
  const products = useStore((s) => s.products);
  const name = (id: string) => products.find((p) => p.id === id)?.name ?? "a removed product";

  return (
    <Dialog label="Changes that need attention" onClose={onClose} className="w-[34rem] max-w-[95vw]">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <h2 className="text-lg font-semibold">Changes that need attention</h2>
        <Button onClick={onClose} aria-label="Close">Esc <X size={16} /></Button>
      </div>
      <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
        {attention.length === 0 && <li className="p-5 text-sm text-muted">Nothing left to sort out.</li>}
        {attention.map(({ op, reason }) => (
          <li key={op.id} className="flex items-center justify-between gap-3 px-5 py-3">
            <div className="text-sm">
              <p className="font-medium">{describe(op, name)}</p>
              <p className="text-danger">{reason}</p>
            </div>
            <Button onClick={() => void retryEntry(op.id)}>Try again</Button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
