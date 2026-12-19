"use client";

import { useState } from "react";
import { SalesTable } from "@/components/history/SalesTable";
import { PageHeader } from "@/components/ui";
import { useStore } from "@/store/store";

export default function HistoryPage() {
  const sales = useStore((s) => s.sales);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const rows = sales.filter((s) => !q || s.invoice.toLowerCase().includes(q) || s.customer.toLowerCase().includes(q));

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Sales history">
        {/* A scanned receipt barcode types the invoice number here. */}
        <input autoFocus aria-label="Find a sale" placeholder="Scan receipt or type invoice" className="field num w-72 text-sm" value={query} onChange={(e) => setQuery(e.target.value)} />
      </PageHeader>
      <div className="min-h-0 flex-1 p-4">
        <div className="h-full overflow-auto rounded-lg border border-line bg-card">
          <SalesTable sales={rows} />
        </div>
      </div>
    </div>
  );
}
