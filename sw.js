/* Service worker — network-first for fresh deploys, cache fallback offline. */
const CACHE = "sitereport-v5";
const ASSETS = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/styles.css",
  "js/app.js",
  "js/i18n.js",
  "js/db.js",
  "js/store.js",
  "js/image.js",
  "js/zip.js",
  "js/pdf.js",
  "js/views.js",
  "js/voice.js",
  "vendor/jspdf.umd.min.js",
  "cover-bg.jpg",
  "app-bg.jpg",
  "icon-180.png",
  "icon-512.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request)
      .then(resp => {
        if (resp.ok) {
          const clone = resp.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
        }
        return resp;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
