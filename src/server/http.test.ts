import { describe, expect, it } from "vitest";
import type { Db } from "./db";
import { handle } from "./http";

const request = (headers: Record<string, string> = { authorization: "Bearer k", "x-device-id": "d" }) =>
  new Request("http://till/api", { headers });
/** A database where the key belongs to till T1. */
const db: Db = { query: async <T>() => [{ code: "T1" }] as T[], tx: (run) => run(db) };
const down: Db = { query: () => Promise.reject(new Error("ECONNREFUSED")), tx: () => Promise.reject(new Error("ECONNREFUSED")) };

describe("handle", () => {
  it("refuses a request without a key", async () => {
    expect((await handle(db, request({}), async () => ({}))).status).toBe(401);
  });
  it("reports a database that is down as 503", async () => {
    expect((await handle(down, request(), async () => ({}))).status).toBe(503);
  });
  it("returns what the handler returns", async () => {
    const response = await handle(db, request(), async (till) => ({ till }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ till: "T1" });
  });
});
