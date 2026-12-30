const C = "lot-v1", P = "/lot.html"
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(C).then((c) => c.add(P))) })
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()))
// La version en ligne d'abord (4 secondes au plus), sinon celle gardée sur le téléphone
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate" || new URL(e.request.url).pathname !== P) return
  e.respondWith((async () => {
    const c = await caches.open(C)
    try {
      const r = await fetch(P, { signal: AbortSignal.timeout(4000), cache: "no-store" })
      if (r.ok && !r.redirected) { await c.put(P, r.clone()); return r }
    } catch {}
    return (await c.match(P)) ?? fetch(e.request)
  })())
})
