"use client";

import { ScanBarcode } from "lucide-react";
import { matchProducts } from "@/lib/catalog";
import { useStore } from "@/store/store";
import { useUi } from "@/store/ui";
import { Kbd } from "../ui";

export function ScanInput() {
  const query = useUi((s) => s.query);
  const setQuery = useUi((s) => s.setQuery);

  function submit(input: HTMLInputElement) {
    const q = input.value.trim().toLowerCase();
    if (!q) return;
    const { products } = useStore.getState();
    const { category, add, notify } = useUi.getState();
    let match = products.find((p) => p.barcode === q || p.sku.toLowerCase() === q);
    if (!match) {
      const visible = matchProducts(products, q, category);
      if (visible.length === 1 && !/^\d{8,}$/.test(q)) match = visible[0];
    }
    if (!match) {
      notify(/^\d{8,}$/.test(q) ? `No product with barcode ${q}.` : "Type more to narrow to one product.", { tone: "error" });
      input.select();
      return;
    }
    if (add(match.id)) setQuery("");
    else input.select();
  }

  return (
    <label className="flex h-11 items-center gap-2 rounded-md border border-line bg-canvas px-3 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent">
      <ScanBarcode size={19} className="shrink-0 text-muted" />
      <input
        id="scan"
        autoFocus
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit(e.currentTarget);
          if (e.key === "Escape") setQuery("");
        }}
        placeholder="Scan barcode or search"
        aria-label="Scan barcode or search products"
        className="num min-w-0 flex-1 bg-transparent text-sm outline-none"
      />
      <Kbd>F2</Kbd>
    </label>
  );
}
