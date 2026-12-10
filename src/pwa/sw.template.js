/* AEF Hub service worker. Generated at build time (vite.config.js) with a new version on every deploy,
 * so open phones notice the new Hub. It keeps no team data: only the "sem internet" page and the icons. */
const VERSAO = "__VERSAO__";
const CACHE = `aef-hub-${VERSAO}`;
const GUARDAR = ["/offline.html", "/icons/icon-192.png", "/logo-branco.png"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(GUARDAR)));
  // waits: the Hub shows "Nova versão" and the person chooses when to update
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(chaves => Promise.all(chaves.filter(c => c.startsWith("aef-hub-") && c !== CACHE).map(c => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", event => {
  if (event.data === "atualizar") self.skipWaiting();
});

// Only page loads: straight to the internet; without internet, the "sem internet" page.
self.addEventListener("fetch", event => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match("/offline.html", { ignoreSearch: true })),
  );
});
