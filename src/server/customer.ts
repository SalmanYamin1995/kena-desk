import type { Purchases } from "@/lib/customer";
import type { Db } from "./db";

/** Everything this number has bought, on any till. */
export async function customerPurchases(db: Db, phone: string): Promise<Purchases> {
  const [row] = await db.query<{ count: number; total: string | number }>(
    "select count(*)::int as count, coalesce(sum(total), 0) as total from sales where phone = $1 and refunded_at is null",
    [phone],
  );
  return { count: row.count, total: Number(row.total) };
}
