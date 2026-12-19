"use client";

import { useState } from "react";
import { Printer, Undo2 } from "lucide-react";
import { taka } from "@/lib/money";
import type { Sale } from "@/lib/types";
import { useStore } from "@/store/store";
import { SAVE_FAILED, useUi } from "@/store/ui";
import { SyncMark } from "../SyncMark";
import { Button } from "../ui";

const methods = (s: Sale) =>
  [s.tender.cash && "Cash", s.tender.card && "Card", s.tender.mfs && s.mfsProvider].filter(Boolean).join(" + ") || "None";

export function SalesTable({ sales }: { sales: Sale[] }) {
  const refund = useStore((s) => s.refund);
  const shiftClosed = useStore((s) => Boolean(s.shift.closedAt));
  const { showReceipt, notify } = useUi();
  const [confirming, setConfirming] = useState<string | null>(null);

  if (!sales.length) return <p className="p-8 text-center text-sm text-muted">No sales to show. Completed sales appear here.</p>;

  return (
    <table className="w-full text-sm">
      <thead className="border-b border-line text-left text-muted">
        <tr className="[&>th]:px-3 [&>th]:py-2.5 [&>th]:font-medium">
          <th>Invoice</th><th>Time</th><th>Customer</th><th>Paid by</th><th>Server</th>
          <th className="!text-right">Items</th><th className="!text-right">Total</th><th><span className="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {sales.map((s) => (
          <tr key={s.id} className="[&>td]:px-3 [&>td]:py-1.5">
            <td className="num whitespace-nowrap">{s.invoice}</td>
            <td className="num whitespace-nowrap">{new Date(s.at).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
            <td>{s.customer}{s.phone && <span className="num block text-xs text-muted">{s.phone}</span>}</td>
            <td>{methods(s)}</td>
            <td><SyncMark id={s.id} /></td>
            <td className="num text-right">{s.totals.items}</td>
            <td className={`num text-right font-semibold ${s.refundedAt ? "text-muted line-through" : ""}`}>{taka(s.totals.total)}</td>
            <td>
              <div className="flex justify-end gap-2">
                <Button onClick={() => showReceipt(s.id)}><Printer size={15} /> Reprint</Button>
                {s.refundedAt ? (
                  <span className="grid h-11 w-36 place-items-center rounded-md bg-warn-soft text-warn">Refunded</span>
                ) : (
                  <Button
                    variant="danger"
                    className="w-36"
                    disabled={shiftClosed}
                    onBlur={() => setConfirming(null)}
                    onClick={async () => {
                      if (confirming !== s.id) return setConfirming(s.id);
                      setConfirming(null);
                      try {
                        if (await refund(s.id)) notify(`${s.invoice} refunded. Stock returned.${s.tender.card || s.tender.mfs ? " Reverse the card or mobile amount on its terminal." : ""}`);
                      } catch {
                        notify(SAVE_FAILED, { tone: "error" });
                      }
                    }}
                  >
                    <Undo2 size={15} /> {confirming === s.id ? "Confirm refund" : "Refund"}
                  </Button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
