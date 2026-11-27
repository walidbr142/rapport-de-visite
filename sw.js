/* Service worker — cache-first for offline use (active over HTTPS). */
const CACHE = "sitereport-v3";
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
  "js/voice.js",
  "js/pdf.js",
  "js/views.js",
  "vendor/jspdf.umd.min.js",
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
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))
  );
});
