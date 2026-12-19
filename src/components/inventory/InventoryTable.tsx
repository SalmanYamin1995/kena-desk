"use client";

import { useState } from "react";
import { Pencil, Plus, Search, Wand2, X } from "lucide-react";
import { makeEan13 } from "@/lib/barcode";
import { parseTaka, taka } from "@/lib/money";
import { CATEGORIES } from "@/lib/seed";
import type { Category, Product } from "@/lib/types";
import { matchProducts } from "@/lib/catalog";
import { useStore } from "@/store/store";
import { SAVE_FAILED, useUi } from "@/store/ui";
import { SyncMark } from "../SyncMark";
import { Button, Dialog, PageHeader, StockDot } from "../ui";

export function InventoryTable() {
  const products = useStore((s) => s.products);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [lowOnly, setLowOnly] = useState(false);
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const low = products.filter((p) => p.stock <= p.lowStockAt).length;
  const rows = matchProducts(products, query, category).filter((p) => !lowOnly || p.stock <= p.lowStockAt);

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Inventory">
        <label className="relative">
          <Search size={16} className="absolute top-3.5 left-3 text-muted" />
          <input aria-label="Search inventory" placeholder="Name, SKU or barcode" className="field w-60 pl-9 text-sm" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <select aria-label="Category" className="field w-40 text-sm" value={category} onChange={(e) => setCategory(e.target.value)}>
          {["All", ...CATEGORIES].map((c) => <option key={c} value={c}>{c === "All" ? "All categories" : c}</option>)}
        </select>
        <Button aria-pressed={lowOnly} className={lowOnly ? "border-warn bg-warn-soft text-warn" : ""} onClick={() => setLowOnly((v) => !v)}>
          Low or out <span className="num">{low}</span>
        </Button>
        <Button variant="primary" onClick={() => setEditing("new")}><Plus size={16} /> Add product</Button>
      </PageHeader>
      <section className="flex min-h-0 flex-1 flex-col p-4">
        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-line bg-card">
          <table className="w-full text-sm">
            <thead className="sticky top-0 border-b border-line bg-card text-left text-muted">
              <tr className="[&>th]:px-3 [&>th]:py-2.5 [&>th]:font-medium">
                <th>Product</th><th>Category</th>
                <th className="!text-right">Price</th><th className="!text-right">VAT</th><th className="!text-right">Stock</th>
                <th><span className="sr-only">Edit</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((p) => (
                <tr key={p.id} className="[&>td]:px-3 [&>td]:py-1.5">
                  <td>
                    <p className="font-medium">{p.name}</p>
                    <p className="num text-xs text-muted">{p.sku} · {p.barcode}</p>
                  </td>
                  <td className="text-muted">{p.category}</td>
                  <td className="num text-right">{taka(p.price)}</td>
                  <td className="num text-right">{p.vatRate}%</td>
                  <td className="num text-right">
                    <span className="inline-flex items-center gap-2"><SyncMark id={p.id} quiet /><span className={p.stock < 0 ? "text-danger" : ""}>{p.stock}</span> <StockDot stock={p.stock} lowStockAt={p.lowStockAt} /></span>
                  </td>
                  <td className="text-right">
                    <Button className="w-11 px-0" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}><Pencil size={15} /></Button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-muted">No products match these filters.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {editing && (
        <ProductForm key={editing === "new" ? "new" : editing.id} product={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
      )}
    </div>
  );
}

function ProductForm({ product, onDone }: { product: Product | null; onDone: () => void }) {
  const { addProduct, updateProduct, removeProduct, products } = useStore();
  const notify = useUi((s) => s.notify);
  const [f, setF] = useState({
    name: product?.name ?? "",
    sku: product?.sku ?? "",
    barcode: product?.barcode ?? "",
    category: product?.category ?? CATEGORIES[0],
    price: product ? String(product.price / 100) : "",
    vatRate: String(product?.vatRate ?? 0),
    stock: String(product?.stock ?? 0),
    lowStockAt: String(product?.lowStockAt ?? 5),
  });
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [key]: e.target.value });
  const num = (v: string) => (v.trim() ? Number(v) : NaN);

  // In-store barcodes start with 2, the range reserved for a shop's own use.
  function generate() {
    let n = products.length + 1;
    let code: string;
    do code = makeEan13(`200${String(n++).padStart(9, "0")}`);
    while (products.some((p) => p.barcode === code));
    setF({ ...f, barcode: code });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const draft = {
      name: f.name.trim(),
      sku: f.sku.trim(),
      barcode: f.barcode.trim(),
      category: f.category as Category,
      price: parseTaka(f.price) ?? 0,
      vatRate: num(f.vatRate),
      stock: num(f.stock),
      lowStockAt: num(f.lowStockAt),
    };
    try {
      // `product` is as it was when the form opened, so only the typed difference in stock applies.
      const message = product ? await updateProduct(product.id, draft, product.stock) : await addProduct(draft);
      if (message) return setError(message);
    } catch {
      return setError(SAVE_FAILED);
    }
    notify(product ? "Product saved." : "Product added.");
    onDone();
  }

  const field = (label: string, key: keyof typeof f, mode: "text" | "numeric" | "decimal" = "text") => (
    <label className="block text-sm font-medium">
      {label}
      <input data-autofocus={key === "name" || undefined} inputMode={mode} className={`field mt-1 font-normal ${mode === "text" && key === "name" ? "" : "num"}`} value={f[key]} onChange={set(key)} />
    </label>
  );

  return (
    <Dialog label={product ? "Edit product" : "Add product"} onClose={onDone} className="w-[34rem] max-w-[95vw]">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <h2 className="text-lg font-semibold">{product ? "Edit product" : "Add product"}</h2>
        <Button onClick={onDone} aria-label="Close editor">Esc <X size={16} /></Button>
      </div>
      <form onSubmit={save} className="space-y-3 p-5">
        {field("Name", "name")}
        {field("SKU", "sku")}
        <div className="flex items-end gap-2">
          <div className="flex-1">{field("Barcode", "barcode", "numeric")}</div>
          <Button onClick={generate}><Wand2 size={15} /> Generate</Button>
        </div>
        <label className="block text-sm font-medium">
          Category
          <select className="field mt-1 font-normal" value={f.category} onChange={set("category")}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          {field("Price (৳)", "price", "decimal")}
          {field("VAT %", "vatRate", "decimal")}
          {field("Stock", "stock", "numeric")}
          {field("Low-stock level", "lowStockAt", "numeric")}
        </div>
        {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
        <Button type="submit" variant="primary" className="w-full">{product ? "Save changes" : "Add product"}</Button>
        {product && (
          <Button
            variant="danger"
            className="w-full"
            onClick={async () => {
              if (!confirming) return setConfirming(true);
              try {
                await removeProduct(product.id);
              } catch {
                return setError(SAVE_FAILED);
              }
              notify("Product deleted.");
              onDone();
            }}
          >
            {confirming ? "Press again to delete for good" : "Delete product"}
          </Button>
        )}
      </form>
    </Dialog>
  );
}
