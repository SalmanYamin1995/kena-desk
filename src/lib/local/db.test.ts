import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import type { OpBody } from "@/lib/sync/ops";
import type { Sale } from "@/lib/types";
import { commit, discardRejected, load, pendingOps, raiseOpSeq, rejectOp, rejected, removeOps, retryRejected, wipe } from "./db";

const stock = (productId: string): OpBody => ({ type: "stock", data: { productId, delta: 1 } });
const sale = { id: "s1", at: "2026-12-19T00:00:00Z" } as Sale;

beforeEach(() => wipe());

describe("local database", () => {
  it("writes state and entries together", async () => {
    await commit({ kv: { seq: 1 }, sales: [sale], ops: [stock("a"), stock("b")] });
    const { kv, sales } = await load();
    expect(kv.seq).toBe(1);
    expect(sales).toHaveLength(1);
    expect((await pendingOps()).map((o) => o.seq)).toEqual([1, 2]);
  });
  it("writes nothing when any part fails", async () => {
    await commit({ kv: { seq: 1 } });
    const bad = { type: "stock", data: { productId: () => 1 } } as unknown as OpBody;
    await expect(commit({ kv: { seq: 2 }, sales: [sale], ops: [stock("a"), bad] })).rejects.toThrow();
    const { kv, sales } = await load();
    expect(kv.seq).toBe(1);
    expect(sales).toHaveLength(0);
    expect(await pendingOps()).toHaveLength(0);
  });
  it("moves a rejected entry aside and back", async () => {
    await commit({ ops: [stock("a"), stock("b")] });
    const [first] = await pendingOps();
    await rejectOp(first.id, "nope");
    expect(await pendingOps()).toHaveLength(1);
    expect((await rejected()).map((r) => [r.op.id, r.reason])).toEqual([[first.id, "nope"]]);
    await retryRejected(first.id);
    expect(await rejected()).toHaveLength(0);
    expect((await pendingOps()).at(-1)!.id).toBe(first.id);
  });
  it("discards a rejected entry, but never a sale or a refund", async () => {
    await commit({ ops: [stock("a"), { type: "sale", data: { sale } }] });
    for (const op of await pendingOps()) await rejectOp(op.id, "no");
    for (const { op } of await rejected()) await discardRejected(op.id);
    expect((await rejected()).map((r) => r.op.type)).toEqual(["sale"]);
  });
  it("never reuses a sequence number", async () => {
    await commit({ ops: [stock("a")] });
    await removeOps((await pendingOps()).map((o) => o.id));
    await commit({ ops: [stock("b")] });
    expect((await pendingOps())[0].seq).toBe(2);
    await raiseOpSeq(10);
    await commit({ ops: [stock("c")] });
    expect((await pendingOps()).at(-1)!.seq).toBe(11);
  });
});
