// EcoTracker v1 — sw.js
// Service worker, NETWORK-FIRST for the shell. New cache name per release.
const CACHE_NAME = "ecotracker-v1";
const SHELL = [
  "./",
  "./index.html?v=1",
  "./styles.css?v=1",
  "./app.js?v=1",
  "./rules-engine.js?v=1",
  "./icon.svg?v=1",
  "./manifest.webmanifest?v=1",
  "./data/seed-products.json?v=1",
  "./data/lca-factors.json?v=1",
  "./data/rules.json?v=1",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok && new URL(event.request.url).origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
