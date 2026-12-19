"use client";

import { useRef } from "react";
import { createPortal } from "react-dom";
import { Printer } from "lucide-react";
import { taka } from "@/lib/money";
import { useStore } from "@/store/store";
import { useUi } from "@/store/ui";
import { Button, Dialog, Kbd } from "../ui";
import { ReceiptView } from "./ReceiptView";

export function ReceiptDialog({ saleId }: { saleId: string }) {
  const sale = useStore((s) => s.sales.find((x) => x.id === saleId));
  const showReceipt = useUi((s) => s.showReceipt);
  const paper = useRef<HTMLDivElement>(null);
  if (!sale) return null;

  const close = () => {
    showReceipt(null);
    requestAnimationFrame(() => document.getElementById("scan")?.focus());
  };

  function print() {
    // Size the page to the receipt so a roll printer does not feed a full sheet.
    const mm = Math.ceil(((paper.current?.offsetHeight ?? 0) * 25.4) / 96) + 4;
    const style = document.createElement("style");
    style.textContent = `@page { size: 80mm ${Math.max(mm, 81)}mm; margin: 0 }`;
    document.head.append(style);
    window.addEventListener("afterprint", () => style.remove(), { once: true });
    window.print();
  }

  return (
    <Dialog
      label={`Receipt ${sale.invoice}`}
      onClose={close}
      className="w-fit"
      // The next shopper's first scan closes the receipt and lands in the scan field.
      onKeyDown={(e) => {
        const scan = document.getElementById("scan") as HTMLInputElement | null;
        if (scan && /^[0-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey) {
          e.currentTarget.close();
          scan.focus();
          showReceipt(null);
        }
      }}
    >
      <div className="flex max-h-[90vh] flex-col">
        <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-3">
          <p className="font-semibold">{sale.refundedAt ? "Refunded sale" : "Sale complete"}</p>
          {sale.change > 0 && <p className="num text-xl font-bold text-accent-strong">Change {taka(sale.change)}</p>}
        </div>
        <div className="min-h-0 overflow-y-auto bg-canvas px-6 py-4">
          <div ref={paper} className="border border-line">
            <ReceiptView sale={sale} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 border-t border-line p-3">
          <Button onClick={print}><Printer size={16} /> Print receipt</Button>
          <Button variant="primary" data-autofocus onClick={close}>Done <Kbd>Enter</Kbd></Button>
        </div>
      </div>
      {createPortal(<div className="print-root"><ReceiptView sale={sale} /></div>, document.body)}
    </Dialog>
  );
}
