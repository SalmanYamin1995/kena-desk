import { createHash, randomBytes } from "node:crypto";
import type { Db } from "./db";

export class AuthError extends Error {
  constructor(readonly status: 401 | 409, message: string) {
    super(message);
  }
}

const hash = (key: string) => createHash("sha256").update(key).digest("hex");

/** Creates a till, or issues an existing one a new key that any device may claim. */
export async function addTill(db: Db, code: string): Promise<string> {
  // The code goes into invoice numbers, between dashes.
  if (!/^[A-Z0-9]{1,8}$/.test(code)) throw new Error("A till code is 1 to 8 of A-Z and 0-9, such as T1.");
  const key = randomBytes(18).toString("base64url");
  await db.query(
    "insert into tills (code, key_hash) values ($1, $2) on conflict (code) do update set key_hash = $2, device_id = null",
    [code, hash(key)],
  );
  return key;
}

/** The till this key belongs to. The first device to use a key keeps it. */
export async function authenticate(db: Db, key: string, deviceId: string): Promise<string> {
  const [till] = await db.query<{ code: string }>("select code from tills where key_hash = $1", [hash(key)]);
  if (!till || !deviceId) throw new AuthError(401, "Till key not recognised.");
  const mine = await db.query(
    "update tills set device_id = $2 where code = $1 and (device_id is null or device_id = $2) returning code",
    [till.code, deviceId],
  );
  if (!mine.length) throw new AuthError(409, `Till ${till.code} is already in use on another device. Issue a new key.`);
  return till.code;
}

/** Where a till's numbering had reached, so a re-setup carries on from there. */
export async function setupInfo(db: Db, code: string): Promise<{ code: string; lastOpSeq: number; lastInvoiceSeq: number }> {
  const [row] = await db.query<{ op: number; invoice: number }>(
    `select coalesce((select max(seq) from applied_ops where till = $1), 0)::int as op,
            coalesce((select max(substring(invoice from '-([0-9]+)$')::int) from sales where till = $1), 0)::int as invoice`,
    [code],
  );
  return { code, lastOpSeq: row.op, lastInvoiceSeq: row.invoice };
}
