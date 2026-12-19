// The service worker. scripts/build-sw.mjs puts CACHE, PAGES and FILES above this.

self.addEventListener("install", (event) => {
  const all = [...PAGES, ...FILES].map((url) => new Request(url, { cache: "reload" }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(all)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

/** The server's page if it really is the register and arrives in time, otherwise the saved one. */
async function page(request) {
  const saved = async () =>
    (await caches.match(request, { ignoreSearch: true, ignoreVary: true })) ?? (await caches.match("/", { ignoreVary: true }));
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(3000) });
    // A Wi-Fi login page or a proxy's error page lacks the header next.config.ts adds.
    if (response.headers.get("x-kena-desk") && response.status < 500) {
      await response.clone().arrayBuffer(); // a page that stalls half way counts as no answer
      return response;
    }
    return (await saved()) ?? response;
  } catch (error) {
    const copy = await saved();
    if (copy) return copy;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/_next/static/"))
    event.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit ?? fetch(request)));
  else if (request.mode === "navigate") event.respondWith(page(request));
});
