import { type DBSchema, type IDBPDatabase, openDB } from "idb";
import type { Op, OpBody, Rejected } from "@/lib/sync/ops";
import type { CartLine, HeldCart, Product, Sale, Shift } from "@/lib/types";

export interface Till {
  code: string;
  key: string;
  deviceId: string;
  revision: number;
}

export interface Kv {
  products: Product[];
  cart: CartLine[];
  customer: string;
  held: HeldCart[];
  cleared: CartLine[];
  shift: Shift;
  pastShifts: Shift[];
  seq: number;
  till: Till | null;
  deviceId: string | null;
}

export interface Commit {
  /** Drop all sales and entries first: the demo data a till held before its setup. */
  clear?: boolean;
  kv?: Partial<Kv>;
  sales?: Sale[];
  ops?: OpBody[];
}

interface Schema extends DBSchema {
  kv: { key: string; value: unknown };
  sales: { key: string; value: Sale };
  outbox: { key: string; value: Op; indexes: { seq: number } };
  attention: { key: string; value: Rejected & { id: string } };
  meta: { key: string; value: number };
}

const STORES = ["kv", "sales", "outbox", "attention", "meta"] as const;

let opened: Promise<IDBPDatabase<Schema>> | null = null;

function db() {
  return (opened ??= (async () => {
    const database = await openDB<Schema>("kena-desk", 1, {
      upgrade(d) {
        d.createObjectStore("kv");
        d.createObjectStore("sales", { keyPath: "id" });
        d.createObjectStore("outbox", { keyPath: "id" }).createIndex("seq", "seq");
        d.createObjectStore("attention", { keyPath: "id" });
        d.createObjectStore("meta");
      },
    });
    // Ask the browser not to evict unsent sales when space runs low.
    void globalThis.navigator?.storage?.persist?.();
    return database;
  })().catch((error) => {
    opened = null;
    throw error;
  }));
}

async function transaction() {
  return (await db()).transaction(STORES, "readwrite", { durability: "strict" });
}

type Tx = Awaited<ReturnType<typeof transaction>>;

/** All or nothing: any failed write aborts the rest. */
async function write(run: (tx: Tx) => Promise<void>) {
  const tx = await transaction();
  const done = tx.done;
  try {
    await run(tx);
  } catch (error) {
    done.catch(() => {});
    try {
      tx.abort();
    } catch {
      // Already aborted by the failed request.
    }
    throw error;
  }
  await done;
}

async function nextSeq(tx: Tx) {
  const meta = tx.objectStore("meta");
  const seq = ((await meta.get("opSeq")) ?? 0) + 1;
  await meta.put(seq, "opSeq");
  return seq;
}

export async function load(): Promise<{ kv: Partial<Kv>; sales: Sale[] }> {
  const tx = (await db()).transaction(["kv", "sales"]);
  const kv = tx.objectStore("kv");
  const [keys, values, sales] = await Promise.all([kv.getAllKeys(), kv.getAll(), tx.objectStore("sales").getAll()]);
  return {
    kv: Object.fromEntries(keys.map((key, i) => [key, values[i]])) as Partial<Kv>,
    sales: sales.sort((a, b) => b.at.localeCompare(a.at)),
  };
}

export function commit({ clear, kv = {}, sales = [], ops = [] }: Commit): Promise<void> {
  return write(async (tx) => {
    if (clear) for (const name of ["sales", "outbox", "attention"] as const) await tx.objectStore(name).clear();
    for (const [key, value] of Object.entries(kv)) await tx.objectStore("kv").put(value, key);
    for (const sale of sales) await tx.objectStore("sales").put(sale);
    for (const body of ops) {
      const op: Op = { ...body, id: crypto.randomUUID(), seq: await nextSeq(tx), v: 1, at: new Date().toISOString() };
      await tx.objectStore("outbox").add(op);
    }
  });
}

export async function pendingOps(limit?: number): Promise<Op[]> {
  return (await db()).getAllFromIndex("outbox", "seq", undefined, limit);
}

export function removeOps(ids: string[]): Promise<void> {
  return write(async (tx) => {
    for (const id of ids) await tx.objectStore("outbox").delete(id);
  });
}

export function rejectOp(id: string, reason: string): Promise<void> {
  return write(async (tx) => {
    const op = await tx.objectStore("outbox").get(id);
    if (!op) return;
    await tx.objectStore("attention").put({ id, op, reason });
    await tx.objectStore("outbox").delete(id);
  });
}

export async function rejected(): Promise<Rejected[]> {
  const all = await (await db()).getAll("attention");
  return all.map(({ op, reason }) => ({ op, reason })).sort((a, b) => a.op.seq - b.op.seq);
}

export function retryRejected(id: string): Promise<void> {
  return write(async (tx) => {
    const entry = await tx.objectStore("attention").get(id);
    if (!entry) return;
    await tx.objectStore("outbox").put({ ...entry.op, seq: await nextSeq(tx) });
    await tx.objectStore("attention").delete(id);
  });
}

/** Gives up on a rejected entry. A sale or refund records money, so those are always kept. */
export function discardRejected(id: string): Promise<void> {
  return write(async (tx) => {
    const type = (await tx.objectStore("attention").get(id))?.op.type;
    if (type && type !== "sale" && type !== "refund") await tx.objectStore("attention").delete(id);
  });
}

export function raiseOpSeq(atLeast: number): Promise<void> {
  return write(async (tx) => {
    const meta = tx.objectStore("meta");
    await meta.put(Math.max((await meta.get("opSeq")) ?? 0, atLeast), "opSeq");
  });
}

/** Empties every store. For tests. */
export function wipe(): Promise<void> {
  return write(async (tx) => {
    for (const name of STORES) await tx.objectStore(name).clear();
  });
}
