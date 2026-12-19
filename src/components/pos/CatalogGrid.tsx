"use client";

import { useMemo } from "react";
import { taka } from "@/lib/money";
import { CATEGORIES } from "@/lib/seed";
import { matchProducts } from "@/lib/catalog";
import { useStore } from "@/store/store";
import { useUi } from "@/store/ui";
import { StockDot } from "../ui";

export function CatalogGrid() {
  const products = useStore((s) => s.products);
  const cart = useStore((s) => s.cart);
  const { query, category, setCategory, setQuery, add, flash } = useUi();
  const visible = useMemo(() => matchProducts(products, query, category), [products, query, category]);
  const inCart = new Map(cart.map((l) => [l.productId, l.qty]));

  return (
    <section aria-label="Products" className="flex min-h-0 min-w-0 flex-col">
      <div className="flex shrink-0 flex-wrap gap-1.5 p-3">
        {["All", ...CATEGORIES].map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={c === category}
            onClick={() => setCategory(c)}
            className={`h-9 rounded-full border px-3 text-sm font-medium ${c === category ? "border-ink bg-ink text-white" : "border-line bg-card hover:border-ink"}`}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {visible.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line p-8 text-center text-sm text-muted">
            <p>No products match.</p>
            <button type="button" className="mt-2 h-11 font-medium text-accent-strong underline" onClick={() => { setQuery(""); setCategory("All"); }}>
              Show all products
            </button>
          </div>
        ) : (
          <ul key={category} className="grid animate-enter grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-2">
            {visible.map((p) => {
              const qty = inCart.get(p.id);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => add(p.id)}
                    className={`relative flex h-24 w-full flex-col overflow-hidden rounded-lg border bg-card p-3 text-left hover:-translate-y-0.5 hover:border-ink hover:shadow-md active:bg-accent-soft ${qty ? "border-accent" : "border-line"} ${p.stock > 0 ? "" : "opacity-55"}`}
                  >
                    {flash?.productId === p.id && (
                      <span key={flash.n} className="animate-flash pointer-events-none absolute inset-0 rounded-lg border-2 border-accent bg-accent/15" />
                    )}
                    <span className="line-clamp-2 text-sm leading-snug font-medium">{p.name}</span>
                    <span className="mt-auto flex items-end justify-between gap-1">
                      <span className="num text-lg font-semibold">{taka(p.price)}</span>
                      <span className="num flex items-center gap-1.5 text-xs text-muted">
                        <StockDot stock={p.stock} lowStockAt={p.lowStockAt} />
                        {p.stock}
                      </span>
                    </span>
                    {qty && (
                      <span className="num absolute top-0 right-0 animate-pop rounded-bl-md bg-accent-strong px-2 py-0.5 text-xs font-semibold text-white">
                        ×{qty}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
