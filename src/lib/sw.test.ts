import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

const source = readFileSync(new URL("../../scripts/sw-template.js", import.meta.url), "utf8");
const ours = (body: string, status = 200) => new Response(body, { status, headers: { "x-kena-desk": "1" } });

/** Opens a page through the worker, with a saved copy available unless told otherwise. */
async function open(network: () => Promise<Response>, saved: Response | undefined = new Response("saved register")) {
  const listeners: Record<string, (event: unknown) => void> = {};
  const self = { addEventListener: (name: string, run: (event: unknown) => void) => (listeners[name] = run), clients: {} };
  const caches = { match: vi.fn(async () => saved) };
  new Function("self", "caches", "fetch", "location", "CACHE", "PAGES", "FILES", source)(
    self, caches, network, { origin: "http://till" }, "c", [], [],
  );
  let answer: Promise<Response> | undefined;
  listeners.fetch({
    request: { method: "GET", mode: "navigate", url: "http://till/" },
    respondWith: (response: Promise<Response>) => (answer = response),
  });
  return (await answer!).text();
}

describe("opening a page", () => {
  it("uses the server's page when it is really the register", async () => {
    expect(await open(async () => ours("fresh"))).toBe("fresh");
  });
  it("keeps the register when a Wi-Fi login page answers instead", async () => {
    expect(await open(async () => new Response("sign in to Wi-Fi"))).toBe("saved register");
  });
  it("uses the saved copy when the server is down or failing", async () => {
    expect(await open(() => Promise.reject(new TypeError("offline")))).toBe("saved register");
    expect(await open(async () => ours("boom", 502))).toBe("saved register");
  });
  it("uses the saved copy when the page stalls half way", async () => {
    const stalled = ours("x");
    stalled.clone = () => ({ arrayBuffer: () => Promise.reject(new Error("timed out")) }) as unknown as Response;
    expect(await open(async () => stalled)).toBe("saved register");
  });
  it("shows what the server sent when nothing is saved yet", async () => {
    expect(await open(async () => new Response("sign in to Wi-Fi"), null as unknown as undefined)).toBe("sign in to Wi-Fi");
  });
});
