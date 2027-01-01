// ATP Events service worker.
// Network-first: people always get the latest events list when online,
// and the last copy they saw if they're offline at the courts.
// Bump VERSION if you ever need to force-clear the cache.
const VERSION = "atp-events-v48";
const CORE = ["./", "index.html", "manifest.json", "icons/icon-192.png", "icons/icon-512.png", "icons/logo.png", "icons/dural.png", "icons/ps.png", "icons/dupr-blue.png", "icons/dupr-white.png", "icons/crown.png",
  "flyers/xmas-3x3-results-720.webp", "flyers/xmas-3x3-results-1080.webp", "flyers/australia-day-3x3-720.webp", "flyers/australia-day-3x3-1080.webp"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  // Only handle our own pages/files; links out to event sites go straight through.
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  // Pictures (logos, artwork): show the saved copy straight away and quietly
  // fetch a fresh one in the background for next time. No waiting on the network.
  if (/\.(png|jpe?g|webp|svg)$/i.test(new URL(req.url).pathname)) {
    e.respondWith(caches.open(VERSION).then(async (c) => {
      const hit = await c.match(req);
      const fresh = fetch(req.url, { cache: "no-cache" })
        .then((res) => { if (res.ok) c.put(req, res.clone()); return res; })
        .catch(() => hit);
      if (hit) { e.waitUntil(fresh); return hit; }
      return fresh;
    }));
    return;
  }
  // Pages and everything else: network first, saved copy if offline.
  e.respondWith(
    // "no-cache" = always ask GitHub for the latest file (it only sends it
    // again if it changed), so new logos and events show up straight away.
    fetch(req.url, { cache: "no-cache", credentials: "same-origin" })
      .then((res) => {
        // Only keep good copies. A "not found" while GitHub is mid-publish
        // must never be saved and shown again later.
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); return res; }
        return caches.match(req).then((hit) => hit || res);
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("index.html")))
  );
});
