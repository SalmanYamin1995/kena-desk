import * as db from "@/lib/local/db";
import { useStore } from "@/store/store";
import { type Api, Refused, Unreachable } from "./api";

export type SyncState = "synced" | "offline" | "setup";

/** Set after a rejection, so the server's version replaces what this till shows. */
let stale = false;

/** Makes the next pass download the whole catalogue, undoing what was only ever local. */
export const markStale = () => void (stale = true);

/** Uploads everything waiting, then downloads the catalogue if it changed. */
export async function syncOnce(api: Api): Promise<SyncState> {
  try {
    for (let ops = await db.pendingOps(50); ops.length; ops = await db.pendingOps(50)) {
      const results = await api.push(ops);
      const sent = new Set(ops.map((o) => o.id));
      const answered = results.filter((r) => sent.has(r.id));
      if (!answered.length) throw new Unreachable("The server answered none of the entries.");
      await db.removeOps(answered.filter((r) => r.status !== "rejected").map((r) => r.id));
      for (const r of answered) {
        if (r.status !== "rejected") continue;
        await db.rejectOp(r.id, r.reason);
        stale = true;
      }
    }
    // Only now: nothing unconfirmed can be both in the download and replayed on top of it.
    const { till, applyCatalog } = useStore.getState();
    if (!till) return "setup";
    const { revision, products } = await api.catalog(stale ? 0 : till.revision);
    if (products) {
      await applyCatalog(revision, products);
      stale = false;
    }
    return "synced";
  } catch (error) {
    if (error instanceof Refused) return "setup";
    if (error instanceof Unreachable) return "offline";
    throw error;
  }
}
