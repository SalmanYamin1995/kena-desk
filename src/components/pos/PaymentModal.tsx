"use client";

import { useState } from "react";
import { Banknote, CreditCard, Plus, Smartphone, Trash2, X } from "lucide-react";
import { normalizePhone } from "@/lib/customer";
import { parseTaka, taka } from "@/lib/money";
import { cartTotals, settle } from "@/lib/pricing";
import { useStore } from "@/store/store";
import { useUi } from "@/store/ui";
import { Button, Dialog, Kbd } from "../ui";
import { CustomerPhone } from "./CustomerPhone";

const NOTES = [10, 20, 50, 100, 200, 500, 1000];
const PROVIDERS = ["bKash", "Nagad", "Rocket", "Other QR"];
const METHODS = [
  { id: "cash", label: "Cash", Icon: Banknote, input: "Cash received" },
  { id: "card", label: "Card", Icon: CreditCard, input: "Card amount" },
  { id: "mfs", label: "Mobile / QR", Icon: Smartphone, input: "Mobile amount" },
] as const;

type Method = (typeof METHODS)[number]["id"];

const asInput = (paisa: number) => (paisa ? String(paisa / 100) : "");
const read = (v: string) => (v.trim() ? parseTaka(v) : 0);
const EMPTY: Record<Method, string> = { cash: "", card: "", mfs: "" };

export function PaymentModal() {
  const cart = useStore((s) => s.cart);
  const completeSale = useStore((s) => s.completeSale);
  const { closePayment, showReceipt, notify } = useUi();
  const [rows, setRows] = useState<Method[]>(["cash"]);
  const [text, setText] = useState(EMPTY);
  const [cardRef, setCardRef] = useState("");
  const [mfsProvider, setProvider] = useState(PROVIDERS[0]);
  const [mfsRef, setMfsRef] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const { total } = cartTotals(cart);
  const amounts = { cash: read(text.cash), card: read(text.card), mfs: read(text.mfs) };
  const invalid = Object.values(amounts).includes(null);
  const tender = { cash: amounts.cash ?? 0, card: amounts.card ?? 0, mfs: amounts.mfs ?? 0 };
  const result = settle(total, tender);
  const error = invalid ? "Amounts must be numbers, like 250 or 250.50." : result.error;
  const ready = !invalid && result.ok;
  const badPhone = Boolean(phone.trim()) && !normalizePhone(phone);
  const unused = METHODS.filter((m) => !rows.includes(m.id));

  const setAmount = (method: Method, value: string) => setText((t) => ({ ...t, [method]: value }));
  /** What is left to pay once every method except these is counted. */
  const restFor = (...skip: Method[]) =>
    Math.max(total - METHODS.reduce((sum, m) => (skip.includes(m.id) ? sum : sum + tender[m.id]), 0), 0);

  /** Card and mobile are charged an exact figure, so fill in the balance. Cash waits for what was handed over. */
  function startingAmount(method: Method, typed: string, rest: number) {
    if (method === "cash") return typed;
    const value = read(typed);
    return value && value <= rest ? typed : asInput(rest);
  }

  function changeMethod(from: Method, to: Method) {
    const amount = startingAmount(to, text[from], restFor(from, to));
    setRows(rows.map((m) => (m === from ? to : m)));
    setText({ ...text, [from]: "", [to]: amount });
  }

  function addMethod() {
    const next = unused[0].id;
    setRows([...rows, next]);
    setAmount(next, startingAmount(next, "", restFor(next)));
  }

  function removeMethod(method: Method) {
    const left = rows.filter((m) => m !== method);
    setRows(left);
    setAmount(method, "");
    document.getElementById(`pay-${left[0]}`)?.focus();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || badPhone || saving) return;
    setSaving(true);
    setFailed(false);
    try {
      const sale = await completeSale(tender, {
        cardRef: tender.card ? cardRef.trim() : "",
        mfsProvider: tender.mfs ? mfsProvider : "",
        mfsRef: tender.mfs ? mfsRef.trim() : "",
        phone: normalizePhone(phone) ?? undefined,
      });
      closePayment();
      if (sale) showReceipt(sale.id);
      else notify("Sale not completed. Check that the shift is open.", { tone: "error" });
    } catch (e) {
      console.error(e);
      setFailed(true);
      setSaving(false);
    }
  }

  return (
    <Dialog label="Take payment" onClose={closePayment} className="w-[36rem] max-w-[95vw]">
      <form onSubmit={submit}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="text-lg font-semibold">Take payment</h2>
          <Button onClick={closePayment} aria-label="Close payment">Esc <X size={16} /></Button>
        </div>

        <div className="grid grid-cols-2 divide-x divide-line border-b border-line">
          <div className="px-5 py-3">
            <p className="text-sm text-muted">Total to pay</p>
            <p className="num text-4xl font-bold">{taka(total)}</p>
          </div>
          <div className={`px-5 py-3 ${ready ? "bg-accent-soft" : "bg-warn-soft"}`}>
            <p className="text-sm text-muted">{ready ? "Change due" : "Still to pay"}</p>
            <p className={`num text-4xl font-bold ${ready ? "text-accent-strong" : "text-warn"}`} data-testid="balance">
              {taka(ready ? result.change : result.due)}
            </p>
          </div>
        </div>

        <CustomerPhone value={phone} onChange={setPhone} />

        <div className="divide-y divide-line">
          {rows.map((method) => {
            const { label, input } = METHODS.find((m) => m.id === method)!;
            return (
              <fieldset key={method} aria-label={`${label} payment`} className="animate-enter space-y-2 px-5 py-4">
                <div className="flex items-center gap-2">
                  <div role="group" aria-label={`Payment method, now ${label}`} className="grid flex-1 grid-cols-3 gap-1 rounded-lg border border-line p-1">
                    {METHODS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={m.id === method}
                        disabled={m.id !== method && rows.includes(m.id)}
                        onClick={() => m.id !== method && changeMethod(method, m.id)}
                        className="flex h-9 items-center justify-center gap-2 rounded-md text-sm font-medium hover:bg-accent-soft disabled:pointer-events-none disabled:opacity-35 aria-pressed:bg-accent-strong aria-pressed:text-white"
                      >
                        <m.Icon size={16} /> {m.label}
                      </button>
                    ))}
                  </div>
                  {rows.length > 1 && (
                    <Button variant="danger" className="shrink-0" aria-label={`Remove ${label} payment`} onClick={() => removeMethod(method)}>
                      <Trash2 size={16} />
                    </Button>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    id={`pay-${method}`}
                    autoFocus
                    data-autofocus
                    aria-label={input}
                    inputMode="decimal"
                    placeholder={input}
                    className="field num text-lg"
                    value={text[method]}
                    onChange={(e) => setAmount(method, e.target.value)}
                    onFocus={(e) => e.target.select()}
                  />
                  <Button className="shrink-0" onClick={() => setAmount(method, asInput(restFor(method)))}>
                    {method === "cash" ? "Exact" : "Pay rest"}
                  </Button>
                  {method === "cash" && <Button onClick={() => setAmount("cash", "")}>Clear</Button>}
                </div>

                {method === "cash" && (
                  <div className="grid grid-cols-7 gap-2">
                    {NOTES.map((n) => (
                      <Button key={n} className="num px-0" onClick={() => setAmount("cash", asInput(tender.cash + n * 100))}>+{n}</Button>
                    ))}
                  </div>
                )}
                {method === "card" && (
                  <input aria-label="Card approval code" placeholder="Approval code (optional)" className="field num" value={cardRef} onChange={(e) => setCardRef(e.target.value)} />
                )}
                {method === "mfs" && (
                  <div className="flex gap-2">
                    <select aria-label="Mobile provider" className="field w-32 shrink-0 text-sm" value={mfsProvider} onChange={(e) => setProvider(e.target.value)}>
                      {PROVIDERS.map((p) => <option key={p}>{p}</option>)}
                    </select>
                    <input aria-label="Mobile transaction ID" placeholder="Transaction ID (optional)" className="field num" value={mfsRef} onChange={(e) => setMfsRef(e.target.value)} />
                  </div>
                )}
              </fieldset>
            );
          })}
        </div>

        {unused.length > 0 && (
          <div className="px-5 pb-4">
            <Button className="w-full border-dashed" onClick={addMethod}>
              <Plus size={16} /> Add another payment method
            </Button>
          </div>
        )}

        <div className="border-t border-line p-5">
          {error && <p role="alert" className="mb-2 text-sm font-medium text-danger">{error}</p>}
          {failed && <p role="alert" className="mb-2 text-sm font-medium text-danger">Could not save the sale. It was not completed.</p>}
          <Button type="submit" variant="primary" className="h-14 w-full text-lg font-semibold" disabled={!ready || badPhone || saving}>
            Complete sale <Kbd>Enter</Kbd>
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
