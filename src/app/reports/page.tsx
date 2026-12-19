"use client";

import Link from "next/link";
import { useState } from "react";
import { SalesTable } from "@/components/history/SalesTable";
import { ShiftReconciliation } from "@/components/reports/ShiftReconciliation";
import { PageHeader } from "@/components/ui";
import { taka } from "@/lib/money";
import { summarizeDay } from "@/lib/report";
import { useStore } from "@/store/store";

const TABS = ["Today", "Cash drawer"] as const;

export default function ReportsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Today");
  const sales = useStore((s) => s.sales);
  const day = summarizeDay(sales, new Date());
  const kpis = [
    ["Revenue today", taka(day.revenue), day.refunds ? `after ${taka(day.refunds)} refunded` : "includes VAT"],
    ["Sales", String(day.count), "completed today"],
    ["Average basket", taka(day.average), "per sale"],
    ["Items sold", String(day.items), "units today"],
  ];

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Reports">
        <div role="group" aria-label="Report" className="flex gap-1 rounded-lg border border-line p-1">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={t === tab}
              onClick={() => setTab(t)}
              className="h-9 rounded-md px-4 text-sm font-medium text-muted hover:text-ink aria-pressed:bg-ink aria-pressed:text-white"
            >
              {t}
            </button>
          ))}
        </div>
      </PageHeader>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div hidden={tab !== "Today"} className="animate-enter space-y-3">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {kpis.map(([label, value, note]) => (
              <div key={label} className="rounded-lg border border-line bg-card p-4">
                <p className="text-sm text-muted">{label}</p>
                <p className="num mt-1 text-2xl font-bold xl:text-3xl">{value}</p>
                <p className="text-xs text-muted">{note}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <section className="rounded-lg border border-line bg-card p-4">
              <h2 className="mb-2 font-semibold">Money taken by method</h2>
              <dl className="space-y-1 text-sm">
                {([["Cash", day.methods.cash], ["Card", day.methods.card], ["Mobile / QR", day.methods.mfs]] as const).map(([label, value]) => (
                  <div key={label} className="flex justify-between"><dt>{label}</dt><dd className="num">{taka(value)}</dd></div>
                ))}
              </dl>
            </section>
            <section className="rounded-lg border border-line bg-card p-4">
              <h2 className="mb-2 font-semibold">Top sellers today</h2>
              {day.top.length ? (
                <ol className="space-y-1 text-sm">
                  {day.top.map((t) => (
                    <li key={t.name} className="flex justify-between gap-2"><span className="truncate">{t.name}</span><span className="num">{t.qty}</span></li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted">Nothing sold yet today.</p>
              )}
            </section>
          </div>
          <section className="overflow-x-auto rounded-lg border border-line bg-card">
            <div className="flex items-center justify-between border-b border-line px-4 py-2">
              <h2 className="font-semibold">Recent transactions</h2>
              <Link href="/history" className="flex h-11 items-center text-sm font-medium text-accent-strong underline">All sales</Link>
            </div>
            <SalesTable sales={sales.slice(0, 8)} />
          </section>
        </div>
        {/* Kept mounted so a half-finished count survives a look at today's figures. */}
        <div hidden={tab !== "Cash drawer"} className="mx-auto max-w-xl animate-enter">
          <ShiftReconciliation />
        </div>
      </div>
    </div>
  );
}
