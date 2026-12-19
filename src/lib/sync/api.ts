import type { Purchases } from "@/lib/customer";
import type { Till } from "@/lib/local/db";
import type { Product } from "@/lib/types";
import type { Op, OpResult } from "./ops";

/** No usable answer: offline, server or database down, or something in the way. */
export class Unreachable extends Error {}
/** The server answered and will not take this key. */
export class Refused extends Error {}

export interface Catalog {
  revision: number;
  products?: Product[];
}

export interface SetupInfo {
  code: string;
  lastOpSeq: number;
  lastInvoiceSeq: number;
  revision: number;
  products: Product[];
}

export interface Api {
  push(ops: Op[]): Promise<OpResult[]>;
  catalog(since: number): Promise<Catalog>;
}

type Credentials = Pick<Till, "key" | "deviceId">;

/** `valid` guards against a login page or proxy answering 200 with something else. */
async function call<T>(till: Credentials, path: string, valid: (body: any) => boolean, body?: unknown): Promise<T> {
  let status: number;
  let data: any;
  try {
    const response = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${till.key}`, "X-Device-Id": till.deviceId, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    status = response.status;
    data = await response.json();
  } catch {
    throw new Unreachable("Could not reach the server.");
  }
  if (status === 401 || status === 409) throw new Refused(data?.error ?? "Till key refused.");
  if (status !== 200 || !valid(data)) throw new Unreachable(data?.error ?? "Could not reach the server.");
  return data as T;
}

export const httpApi = (till: Credentials): Api => ({
  push: async (ops) =>
    (await call<{ results: OpResult[] }>(till, "/api/ops", (b) => Array.isArray(b?.results), { ops })).results,
  catalog: (since) => call<Catalog>(till, `/api/catalog?since=${since}`, (b) => Number.isInteger(b?.revision)),
});

export const requestPurchases = (till: Credentials, phone: string) =>
  call<Purchases>(till, "/api/customer", (b) => Number.isInteger(b?.count) && Number.isInteger(b?.total), { phone });

export const requestSetup = (till: Credentials) =>
  call<SetupInfo>(till, "/api/setup", (b) => typeof b?.code === "string" && Array.isArray(b?.products), {});
