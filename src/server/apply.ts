import type { Op, OpResult } from "@/lib/sync/ops";
import type { Db } from "./db";

/** The entry itself is wrong; sending it again will not help. */
class Invalid extends Error {}

function check(ok: unknown, what: string): asserts ok {
  if (!ok) throw new Invalid(`Invalid entry: ${what}.`);
}
const text = (v: unknown, what: string) => (check(typeof v === "string" && v && v.length <= 500, what), v as string);
const int = (v: unknown, what: string) => (check(Number.isInteger(v), what), v as number);

function rejection(error: unknown): string | null {
  if (error instanceof Invalid) return error.message;
  // A missing or half-shaped field.
  if (error instanceof TypeError || error instanceof RangeError) return "Invalid entry.";
  const { code, constraint } = error as { code?: string; constraint?: string };
  if (constraint === "products_barcode") return "Barcode is already used by another product.";
  if (constraint === "products_sku") return "SKU is already used by another product.";
  if (constraint === "sales_invoice_key") return "Invoice number is already used by another sale.";
  // Postgres classes 22 (bad data), 23 (constraint) and 54 (too large) fail every time.
  // Anything else may be the database itself, so the till keeps the entry.
  return /^(22|23|54)/.test(code ?? "") ? "The database would not accept this entry." : null;
}

async function move(db: Db, opId: string, productId: string, delta: number) {
  // A product the server never accepted has no stock to move.
  const found = await db.query("update products set stock = stock + $2 where id = $1 returning id", [productId, delta]);
  if (found.length) await db.query("insert into stock_movements (product_id, delta, op_id) values ($1, $2, $3)", [productId, delta, opId]);
}

/** Taken first by every product change, so two of them never deadlock. */
const bumpCatalog = (db: Db) => db.query("update catalog_revision set revision = revision + 1");

async function apply(db: Db, till: string, op: Op) {
  switch (op.type) {
    case "sale": {
      const { sale } = op.data;
      check(sale && Array.isArray(sale.lines) && sale.totals, "sale");
      await bumpCatalog(db);
      await db.query(
        "insert into sales (id, till, invoice, at, cashier, customer, total, data, phone) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [text(sale.id, "sale id"), till, text(sale.invoice, "invoice"), sale.at, sale.cashier, sale.customer,
          int(sale.totals.total, "total"), JSON.stringify(sale), sale.phone ?? null],
      );
      for (const [i, line] of sale.lines.entries()) {
        const productId = text(line.productId, "product");
        const qty = int(line.qty, "quantity");
        await db.query(
          "insert into sale_lines (sale_id, line, product_id, name, qty, unit_price) values ($1,$2,$3,$4,$5,$6)",
          [sale.id, i, productId, line.name, qty, int(line.unitPrice, "price")],
        );
        await move(db, op.id, productId, -qty);
      }
      return;
    }
    case "refund": {
      const { saleId, lines, at, shiftId } = op.data;
      check(Array.isArray(lines), "lines");
      await bumpCatalog(db);
      const done = await db.query(
        "update sales set refunded_at = $2, refund_shift_id = $3 where id = $1 and refunded_at is null returning id",
        [text(saleId, "sale id"), at, shiftId],
      );
      if (!done.length) {
        const exists = await db.query("select 1 from sales where id = $1", [saleId]);
        check(exists.length, "the sale being refunded is not on the server");
        return;
      }
      for (const l of lines) await move(db, op.id, text(l.productId, "product"), int(l.qty, "quantity"));
      return;
    }
    case "stock":
      await bumpCatalog(db);
      return move(db, op.id, text(op.data.productId, "product"), int(op.data.delta, "stock change"));
    case "product.put": {
      const p = op.data.product;
      check(p, "product");
      await bumpCatalog(db);
      await db.query(
        `insert into products (id, name, sku, barcode, category, price, vat_rate, low_stock_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8)
         on conflict (id) do update set name = $2, sku = $3, barcode = $4, category = $5,
           price = $6, vat_rate = $7, low_stock_at = $8, deleted = false`,
        [text(p.id, "product id"), text(p.name, "name"), text(p.sku, "SKU"), text(p.barcode, "barcode"),
          text(p.category, "category"), int(p.price, "price"), p.vatRate, int(p.lowStockAt, "low-stock level")],
      );
      return;
    }
    case "product.delete":
      await bumpCatalog(db);
      await db.query("update products set deleted = true where id = $1", [text(op.data.productId, "product")]);
      return;
    case "shift.open":
    case "shift.close": {
      const s = op.data.shift;
      check(s, "shift");
      await db.query(
        `insert into shifts (id, till, cashier, opened_at, opening_float, closed_at, counted_cash, expected_cash)
         values ($1,$2,$3,$4,$5,$6,$7,$8)
         on conflict (id) do update set closed_at = coalesce($6, shifts.closed_at),
           counted_cash = coalesce($7, shifts.counted_cash), expected_cash = coalesce($8, shifts.expected_cash)`,
        [text(s.id, "shift id"), till, s.cashier, s.openedAt, int(s.openingFloat, "opening cash"),
          s.closedAt, s.countedCash, s.expectedCash],
      );
      return;
    }
    default:
      check(false, "unknown type");
  }
}

/**
 * Applies entries in order, each in its own transaction. Throws when the database
 * fails, leaving the entries already applied to be reported as duplicates next time.
 */
export async function applyOps(db: Db, till: string, ops: Op[]): Promise<OpResult[]> {
  const results: OpResult[] = [];
  for (const op of ops) {
    const id = String((op as Op | null)?.id ?? "");
    try {
      const status = await db.tx(async (t) => {
        check(id && op.v === 1 && op.data, "format");
        const fresh = await t.query(
          "insert into applied_ops (id, till, seq, type, payload, till_time) values ($1,$2,$3,$4,$5,$6) on conflict (id) do nothing returning id",
          [id, till, int(op.seq, "sequence"), text(op.type, "type"), JSON.stringify(op.data), op.at],
        );
        if (!fresh.length) return "duplicate" as const;
        await apply(t, till, op);
        return "applied" as const;
      });
      results.push({ id, status });
    } catch (error) {
      const reason = rejection(error);
      if (reason === null) throw error;
      results.push({ id, status: "rejected", reason });
    }
  }
  return results;
}
