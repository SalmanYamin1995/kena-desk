// Creates the tables, and loads the demo catalogue into an empty database.
import { readFileSync } from "node:fs";
import { SEED_PRODUCTS } from "@/lib/seed";
import { pgDb } from "@/server/db";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL first (see README.md).");
  const db = pgDb(url);
  await db.query(readFileSync(new URL("../src/server/schema.sql", import.meta.url), "utf8"));
  await db.tx(async (t) => {
    if ((await t.query("select 1 from products limit 1")).length) return console.log("Products already present.");
    for (const p of SEED_PRODUCTS) {
      await t.query(
        `insert into products (id, name, sku, barcode, category, price, vat_rate, low_stock_at, stock)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [p.id, p.name, p.sku, p.barcode, p.category, p.price, p.vatRate, p.lowStockAt, p.stock],
      );
    }
    console.log(`Loaded ${SEED_PRODUCTS.length} demo products.`);
  });
  console.log("Database ready.");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error.message);
    process.exit(1);
  },
);
