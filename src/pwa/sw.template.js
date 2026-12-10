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

// ─── Notifications (sent by the "notificar" function) ───────────────────────
self.addEventListener("push", event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { corpo: event.data?.text() }; }
  event.waitUntil(self.registration.showNotification(d.titulo || "AEF Hub", {
    body: d.corpo || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: d.tag || undefined,
    data: { url: d.url || "/" },
    lang: "pt-BR",
  }));
});

// Tapping opens the Hub on the right place (reuses an open Hub window when there is one).
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const alvo = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const hub = janelas.find(c => new URL(c.url).origin === self.location.origin);
    if (hub) {
      await hub.focus();
      return hub.navigate(alvo).catch(() => self.clients.openWindow(alvo));
    }
    return self.clients.openWindow(alvo);
  })());
});
