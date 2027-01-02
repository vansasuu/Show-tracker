// Service worker: caches the app shell so Recc opens offline.
// API calls (/api/..., port 4000) and TMDB images are never cached here.
// Bump VERSION when shell files change to drop old caches.
const VERSION = "recc-shell-v4";
const SHELL = [
  "./",
  "./index.html",
  "./watched.html",
  "./stats.html",
  "./style.css",
  "./script.js",
  "./room.css",
  "./room.js",
  "./wall.json",
  "./fonts/bricolage.woff2",
  "./fonts/doto.woff2",
  "./manifest.json",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first, so edits show up straight away; fall back to the cache when offline
self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  event.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(VERSION).then(cache => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then(hit => hit || (req.mode === "navigate" ? caches.match("./index.html") : Response.error())))
  );
});
