"use client";

import { useState } from "react";
import { parseTaka, taka } from "@/lib/money";
import { expectedCash, useStore } from "@/store/store";
import { SyncMark } from "../SyncMark";
import { Button } from "../ui";
import { SAVE_FAILED, useUi } from "@/store/ui";

const NOTES = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];

const Variance = ({ value }: { value: number }) => (
  <span className={`num font-semibold ${value === 0 ? "text-accent-strong" : "text-danger"}`}>
    {value === 0 ? "Balanced" : `${taka(Math.abs(value))} ${value > 0 ? "over" : "short"}`}
  </span>
);

export function ShiftReconciliation() {
  const { shift, sales, pastShifts, closeShift, openShift } = useStore();
  const notify = useUi((s) => s.notify);
  const failed = () => notify(SAVE_FAILED, { tone: "error" });
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [cashier, setCashier] = useState(shift.cashier);
  const [float, setFloat] = useState("5000");

  const expected = expectedCash(shift, sales);
  const counted = NOTES.reduce((sum, n) => sum + n * 100 * (Number(counts[n]) || 0), 0);
  const counting = Object.values(counts).some(Boolean);
  const floatValue = parseTaka(float);

  return (
    <section className="rounded-lg border border-line bg-card p-4">
      <h2 className="flex items-center justify-between gap-2 font-semibold">Cash drawer <SyncMark id={shift.id} /></h2>
      {shift.closedAt ? (
        <form
          className="mt-3 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (floatValue === null) return;
            openShift(cashier, floatValue).then(() => setCounts({}), failed);
          }}
        >
          <p className="text-sm">Shift closed. <Variance value={(shift.countedCash ?? 0) - (shift.expectedCash ?? 0)} /></p>
          <label className="block text-sm font-medium">Cashier<input className="field mt-1 font-normal" value={cashier} onChange={(e) => setCashier(e.target.value)} /></label>
          <label className="block text-sm font-medium">Opening cash (৳)<input inputMode="decimal" className="field num mt-1 font-normal" value={float} onChange={(e) => setFloat(e.target.value)} /></label>
          <Button type="submit" variant="primary" className="w-full" disabled={floatValue === null}>Open new shift</Button>
        </form>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">
            {shift.cashier}, opened {new Date(shift.openedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
          </p>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between"><dt>Opening cash</dt><dd className="num">{taka(shift.openingFloat)}</dd></div>
            <div className="flex justify-between"><dt>Cash sales less refunds</dt><dd className="num">{taka(expected - shift.openingFloat)}</dd></div>
            <div className="flex justify-between border-t border-line pt-1 font-semibold"><dt>Expected in drawer</dt><dd className="num">{taka(expected)}</dd></div>
          </dl>
          <p className="mt-4 mb-2 text-sm font-medium">Count the notes and coins</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
            {NOTES.map((n) => (
              <label key={n} className="num flex items-center gap-2 text-sm">
                <span className="w-14 text-right">৳{n}</span> ×
                <input
                  aria-label={`Number of ৳${n}`}
                  inputMode="numeric"
                  className="field num h-10 min-w-0 flex-1 text-right"
                  value={counts[n] ?? ""}
                  onChange={(e) => { if (/^\d{0,5}$/.test(e.target.value)) setCounts({ ...counts, [n]: e.target.value }); setConfirming(false); }}
                />
              </label>
            ))}
          </div>
          <div className="mt-3 flex justify-between text-sm font-semibold"><span>Counted</span><span className="num">{taka(counted)}</span></div>
          <div className="flex justify-between text-sm"><span>Difference</span>{counting ? <Variance value={counted - expected} /> : <span className="text-muted">Count to compare</span>}</div>
          <Button
            variant="primary"
            className="mt-3 w-full"
            disabled={!counting}
            onClick={() => {
              if (!confirming) return setConfirming(true);
              closeShift(counted).then(() => setConfirming(false), failed);
            }}
          >
            {confirming ? "Press again to close the shift" : "Close shift"}
          </Button>
        </>
      )}

      {pastShifts.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <h3 className="mb-1 text-sm font-medium">Closed shifts</h3>
          <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
            {pastShifts.map((s) => (
              <li key={s.id} className="flex justify-between gap-2">
                <span className="text-muted">{new Date(s.closedAt!).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}, {s.cashier} <SyncMark id={s.id} quiet /></span>
                <Variance value={(s.countedCash ?? 0) - (s.expectedCash ?? 0)} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
