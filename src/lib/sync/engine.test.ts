import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as db from "@/lib/local/db";
import type { OpResult } from "@/lib/sync/ops";
import { useStore } from "@/store/store";
import { type Api, httpApi, Refused, Unreachable } from "./api";
import { syncOnce } from "./engine";

const s = () => useStore.getState();
const first = () => s().products[0];
const till = { code: "T1", key: "k", deviceId: "d", revision: 1 };
const sell = () => {
  s().addToCart(first().id);
  return s().completeSale({ cash: 1_000_000, card: 0, mfs: 0 }, { cardRef: "", mfsProvider: "", mfsRef: "" });
};
const api = (over: Partial<Api> = {}): Api => ({
  push: async (ops) => ops.map((o) => ({ id: o.id, status: "applied" }) as OpResult),
  catalog: async (since) => ({ revision: since }),
  ...over,
});
const info = (lastInvoiceSeq: number, code = "T1") => ({ code, lastOpSeq: 20, lastInvoiceSeq, revision: 2, products: s().products });

beforeEach(async () => {
  s().reset();
  await db.wipe();
  await s().hydrate();
  useStore.setState({ till });
});
afterEach(() => vi.unstubAllGlobals());

describe("syncOnce", () => {
  it("removes accepted and duplicate entries", async () => {
    await sell();
    await sell();
    const push: Api["push"] = async (ops) => ops.map((o, i) => ({ id: o.id, status: i ? "duplicate" : "applied" }));
    expect(await syncOnce(api({ push }))).toBe("synced");
    expect(await db.pendingOps()).toHaveLength(0);
  });
  it("keeps everything when unreachable", async () => {
    await sell();
    const before = (await db.pendingOps()).map((o) => o.id);
    expect(await syncOnce(api({ push: () => Promise.reject(new Unreachable()) }))).toBe("offline");
    expect((await db.pendingOps()).map((o) => o.id)).toEqual(before);
  });
  it("asks for setup when the key is refused and keeps the queue", async () => {
    await sell();
    expect(await syncOnce(api({ push: () => Promise.reject(new Refused("no")) }))).toBe("setup");
    expect(await db.pendingOps()).toHaveLength(1);
  });
  it("sets a rejected entry aside and sends the next", async () => {
    await sell();
    await sell();
    const [bad] = await db.pendingOps();
    const push: Api["push"] = async (ops) =>
      ops.map((o) => (o.id === bad.id ? { id: o.id, status: "rejected", reason: "no" } : { id: o.id, status: "applied" }));
    expect(await syncOnce(api({ push }))).toBe("synced");
    expect(await db.pendingOps()).toHaveLength(0);
    expect((await db.rejected()).map((r) => r.op.id)).toEqual([bad.id]);
  });
  it("does not spin when the reply answers nothing", async () => {
    await sell();
    expect(await syncOnce(api({ push: async () => [] }))).toBe("offline");
    expect(await db.pendingOps()).toHaveLength(1);
  });
  it("does not download while entries are unsent", async () => {
    await sell();
    const catalog = vi.fn(async () => ({ revision: 1 }));
    await syncOnce(api({ push: () => Promise.reject(new Unreachable()), catalog }));
    expect(catalog).not.toHaveBeenCalled();
  });
  it("replays a sale made during the download", async () => {
    const server = s().products.map((p) => ({ ...p }));
    const before = first().stock;
    await syncOnce(api({ catalog: async () => (await sell(), { revision: 2, products: server }) }));
    expect(first().stock).toBe(before - 1);
    expect(s().till!.revision).toBe(2);
  });
});

describe("setting up", () => {
  it("keeps the queue and carries on from the server's invoice number", async () => {
    await sell();
    useStore.setState({ seq: 1 });
    await s().finishSetup("new", info(7));
    expect(await db.pendingOps()).toHaveLength(1);
    expect((await sell())!.invoice).toMatch(/^INV-T1-\d{6}-0008$/);
  });
  it("keeps the till's own number when it is ahead", async () => {
    useStore.setState({ seq: 9 });
    await s().finishSetup("new", info(7));
    expect((await sell())!.invoice).toMatch(/-0010$/);
  });
  it("refuses another till's key while entries are waiting", async () => {
    await sell();
    await expect(s().finishSetup("new", info(0, "T2"))).rejects.toThrow(/T1/);
    expect(s().till!.code).toBe("T1");
  });
  it("starts clean the first time and reports the new shift", async () => {
    useStore.setState({ till: null });
    await sell();
    await s().finishSetup("k", info(0));
    expect(s().sales).toHaveLength(0);
    expect((await db.load()).sales).toHaveLength(0);
    expect((await db.pendingOps()).map((o) => [o.type, o.seq > 20])).toEqual([["shift.open", true]]);
  });
});

describe("httpApi", () => {
  it("treats a Wi-Fi login page as unreachable", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>Sign in</html>", { status: 200 }));
    await expect(httpApi(till).catalog(0)).rejects.toThrow(Unreachable);
    await expect(httpApi(till).push([])).rejects.toThrow(Unreachable);
  });
  it("gives up on a hung request", async () => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    const spy = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => timeout(20));
    vi.stubGlobal("fetch", (_: string, init: RequestInit) =>
      new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason))));
    await expect(httpApi(till).catalog(0)).rejects.toThrow(Unreachable);
    expect(spy).toHaveBeenCalledWith(10_000);
    spy.mockRestore();
  });
  it("tells a refused key from an outage", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ error: "no" }, { status: 401 }));
    await expect(httpApi(till).catalog(0)).rejects.toThrow(Refused);
    vi.stubGlobal("fetch", async () => Response.json({ error: "down" }, { status: 503 }));
    await expect(httpApi(till).catalog(0)).rejects.toThrow(Unreachable);
  });
});
