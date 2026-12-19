import type { Product } from "@/lib/types";
import type { Db } from "./db";

/** The whole catalogue, but only if it changed since the caller's revision. */
export async function catalog(db: Db, since: number): Promise<{ revision: number; products?: Product[] }> {
  // Read the revision first: a change in between just means one extra download.
  const [row] = await db.query<{ revision: string | number }>("select revision from catalog_revision");
  const revision = Number(row.revision);
  if (revision === since) return { revision };
  const rows = await db.query<Product>(
    `select id, name, sku, barcode, category, price, vat_rate as "vatRate", stock, low_stock_at as "lowStockAt"
     from products where not deleted order by name, id`,
  );
  return { revision, products: rows.map((p) => ({ ...p, price: Number(p.price) })) };
}
