"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Pause, Percent, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { parseTaka, taka } from "@/lib/money";
import { cartTotals, lineAmounts } from "@/lib/pricing";
import { CUSTOMERS } from "@/lib/seed";
import type { CartLine } from "@/lib/types";
import { useStore } from "@/store/store";
import { useUi } from "@/store/ui";
import { Button, Kbd } from "../ui";

export function CartPanel() {
  const { cart, customer, held, setCustomer } = useStore();
  const { hold, clear, openPayment } = useUi();
  const [showHeld, setShowHeld] = useState(false);
  const totals = cartTotals(cart);

  return (
    <aside aria-label="Cart" className="flex min-h-0 min-w-0 flex-col border-l border-line bg-card">
      <div className="space-y-2 border-b border-line p-3">
        <div className="flex items-center gap-1.5">
          <h2 className="mr-auto font-semibold">Current sale</h2>
          <Button className="px-2.5" onClick={hold} disabled={!cart.length}><Pause size={15} /> Hold <Kbd>F4</Kbd></Button>
          <Button className="px-2.5" onClick={() => setShowHeld((v) => !v)} disabled={!held.length} aria-expanded={showHeld}>
            <RotateCcw size={15} /> Recall <span className="num">{held.length}</span>
          </Button>
          <Button variant="danger" className="px-2.5" onClick={clear} disabled={!cart.length} aria-label="Clear cart" title="Clear cart (F8)"><Trash2 size={15} /></Button>
        </div>
        <select aria-label="Customer" className="field text-sm" value={customer} onChange={(e) => setCustomer(e.target.value)}>
          {CUSTOMERS.map((c) => <option key={c}>{c}</option>)}
        </select>
        {showHeld && held.length > 0 && <HeldList onDone={() => setShowHeld(false)} />}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {cart.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted">Scan an item or tap a product to start a sale.</p>
        ) : (
          <ul className="divide-y divide-line">
            {cart.map((line) => <Line key={line.productId} line={line} />)}
          </ul>
        )}
      </div>

      <div className="shrink-0 border-t border-line p-3">
        <dl className="space-y-1 text-sm">
          <Row label="Subtotal" value={taka(totals.subtotal)} />
          <Row label="Discount" value={totals.discount ? taka(-totals.discount) : taka(0)} />
          <Row label="VAT" value={taka(totals.tax)} />
          {totals.rounding !== 0 && <Row label="Rounding" value={taka(totals.rounding)} />}
        </dl>
        <div className="mt-2 flex items-end justify-between border-t-2 border-ink pt-2">
          <p className="text-sm font-semibold">
            Total <span className="num font-normal text-muted">{totals.items} {totals.items === 1 ? "item" : "items"}</span>
          </p>
          <p className="num text-3xl font-bold tracking-tight xl:text-4xl" data-testid="total">{taka(totals.total)}</p>
        </div>
        <Button variant="primary" className="mt-3 h-16 w-full text-lg font-semibold" onClick={openPayment} disabled={!cart.length}>
          Pay <Kbd>F9</Kbd>
        </Button>
      </div>
    </aside>
  );
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between">
    <dt className="text-muted">{label}</dt>
    <dd className="num">{value}</dd>
  </div>
);

function HeldList({ onDone }: { onDone: () => void }) {
  const { held, recallCart, discardHeld } = useStore();
  return (
    <ul className="max-h-48 animate-enter divide-y divide-line overflow-y-auto rounded-md border border-line bg-warn-soft">
      {held.map((h) => (
        <li key={h.id} className="flex items-center gap-1 pr-1">
          <button type="button" className="flex min-h-12 flex-1 items-center justify-between gap-2 px-3 text-left text-sm" onClick={() => { recallCart(h.id); onDone(); }}>
            <span>
              <span className="block font-medium">{h.customer}</span>
              <span className="num text-xs text-muted">
                {new Date(h.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}, {cartTotals(h.lines).items} items
              </span>
            </span>
            <span className="num font-semibold">{taka(cartTotals(h.lines).total)}</span>
          </button>
          <button type="button" aria-label="Discard held cart" className="grid size-11 place-items-center text-muted hover:text-danger" onClick={() => discardHeld(h.id)}>
            <X size={16} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Line({ line }: { line: CartLine }) {
  const { setQty, removeLine } = useStore();
  const add = useUi((s) => s.add);
  const flash = useUi((s) => (s.flash?.productId === line.productId ? s.flash.n : 0));
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLLIElement>(null);
  const a = lineAmounts(line);

  useEffect(() => {
    if (flash) ref.current?.scrollIntoView({ block: "nearest" });
  }, [flash]);

  return (
    <li ref={ref} className="relative animate-enter p-3">
      {flash > 0 && <span key={flash} className="animate-flash pointer-events-none absolute inset-0 bg-accent/15" />}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm leading-snug font-medium">{line.name}</p>
          <p className="num text-xs text-muted">
            {taka(line.unitPrice)} each{line.vatRate ? `, VAT ${line.vatRate}%` : ""}
          </p>
        </div>
        <div className="text-right">
          <p className="num text-sm font-semibold">{taka(a.gross - a.discount)}</p>
          {a.discount > 0 && <p className="num text-xs text-warn">{taka(-a.discount)}</p>}
        </div>
      </div>
      <div className="relative mt-2 flex items-center gap-2">
        <div className="flex items-center rounded-md border border-line">
          <button type="button" aria-label={`One less ${line.name}`} className="grid size-11 place-items-center" onClick={() => setQty(line.productId, line.qty - 1)}>
            <Minus size={16} />
          </button>
          <QtyInput line={line} />
          <button type="button" aria-label={`One more ${line.name}`} className="grid size-11 place-items-center" onClick={() => add(line.productId)}>
            <Plus size={16} />
          </button>
        </div>
        <Button className={`ml-auto ${line.discount ? "border-warn text-warn" : ""}`} aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
          <Percent size={15} /> Discount
        </Button>
        <Button variant="danger" className="w-11 px-0" aria-label={`Remove ${line.name}`} onClick={() => removeLine(line.productId)}>
          <X size={16} />
        </Button>
      </div>
      {editing && <DiscountEditor line={line} onDone={() => setEditing(false)} />}
    </li>
  );
}

function QtyInput({ line }: { line: CartLine }) {
  const setQty = useStore((s) => s.setQty);
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && /^\d+$/.test(draft)) {
      // A scanner can type into this box. No real quantity is that long, so leave the line alone.
      if (draft.length > 4) useUi.getState().notify("That was a barcode, not a quantity. Scan the item again.", { tone: "error" });
      else setQty(line.productId, Number(draft));
    }
    setDraft(null);
  };
  return (
    <input
      aria-label={`Quantity of ${line.name}`}
      inputMode="numeric"
      className="num h-11 w-12 border-x border-line text-center font-semibold"
      value={draft ?? line.qty}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

function DiscountEditor({ line, onDone }: { line: CartLine; onDone: () => void }) {
  const setDiscount = useStore((s) => s.setDiscount);
  const [type, setType] = useState<"percent" | "amount">(line.discount?.type ?? "percent");
  const [value, setValue] = useState(
    line.discount ? String(line.discount.type === "amount" ? line.discount.value / 100 : line.discount.value) : "",
  );
  const parsed = type === "amount" ? parseTaka(value) : /^\d+(\.\d+)?$/.test(value) && Number(value) <= 100 ? Number(value) : null;
  const valid = parsed !== null && parsed > 0 && (type === "percent" || parsed <= line.unitPrice * line.qty);

  return (
    <form
      className="mt-2 flex animate-enter gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        setDiscount(line.productId, { type, value: parsed });
        onDone();
      }}
    >
      <select aria-label="Discount type" className="field w-20 text-sm" value={type} onChange={(e) => setType(e.target.value as "percent" | "amount")}>
        <option value="percent">%</option>
        <option value="amount">৳</option>
      </select>
      <input autoFocus aria-label="Discount value" inputMode="decimal" className="field num min-w-0 flex-1" value={value} onChange={(e) => setValue(e.target.value)} />
      <Button type="submit" variant="primary" disabled={!valid}>Apply</Button>
      {line.discount && <Button onClick={() => { setDiscount(line.productId, null); onDone(); }}>Remove</Button>}
    </form>
  );
}
