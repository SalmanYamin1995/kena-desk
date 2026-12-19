import { create } from "zustand";
import * as db from "@/lib/local/db";
import { httpApi } from "@/lib/sync/api";
import { markStale, syncOnce, type SyncState } from "@/lib/sync/engine";
import { type Rejected, type SyncMark, syncMarks } from "@/lib/sync/ops";
import { useStore } from "./store";

interface SyncStore {
  /** Null until the first attempt finishes. */
  state: SyncState | null;
  waiting: number;
  attention: Rejected[];
  /** Null until the queue has been read, so nothing claims to be synced too early. */
  marks: Record<string, SyncMark> | null;
  /** The key screen, offered again when the server refuses the key. */
  setupOpen: boolean;
  setSetupOpen: (open: boolean) => void;
}

export const useSync = create<SyncStore>()((set) => ({
  state: null,
  waiting: 0,
  attention: [],
  marks: null,
  setupOpen: false,
  setSetupOpen: (setupOpen) => set({ setupOpen }),
}));

let started = false;
let running = false;
let again = false;
let failures = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

async function counts() {
  const [pending, attention] = await Promise.all([db.pendingOps(), db.rejected()]);
  useSync.setState({ waiting: pending.length, attention, marks: syncMarks(pending, attention) });
}

/** Runs one pass at a time, and books the next one. */
export async function syncNow() {
  if (running) return void (again = true);
  const { till } = useStore.getState();
  if (!till) return;
  running = true;
  clearTimeout(timer);
  let state: SyncState = "offline";
  try {
    await counts();
    state = await syncOnce(httpApi(till));
    await counts();
  } catch (error) {
    console.error("Sync failed", error);
  }
  running = false;
  const was = useSync.getState().state;
  useSync.setState({ state, ...(state === "setup" && was !== "setup" ? { setupOpen: true } : {}) });
  if (again) {
    again = false;
    return void syncNow();
  }
  // A refused key stays refused until someone enters a new one.
  if (state === "setup") return;
  failures = state === "offline" ? failures + 1 : 0;
  timer = setTimeout(syncNow, failures ? Math.min(2 ** failures, 60) * 1000 : 30_000);
}

/** Call once the till's saved data is loaded. */
export function startSync() {
  if (started) return;
  started = true;
  window.addEventListener("online", () => void syncNow());
  window.addEventListener("offline", () => void syncNow());
  // Every change is saved before it shows, so its entry is already queued here.
  useStore.subscribe((s, prev) => {
    if (s.sales !== prev.sales || s.shift !== prev.shift || s.products !== prev.products) {
      // Mark the change at once, even while an earlier upload is still waiting on the network.
      void counts();
      void syncNow();
    }
  });
  void syncNow();
}

export async function discardEntry(id: string) {
  await db.discardRejected(id);
  markStale();
  await counts();
  await syncNow();
}

export async function retryEntry(id: string) {
  await db.retryRejected(id);
  await syncNow();
}
