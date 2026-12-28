// Minimal Service Worker for Rail Watch (enables Add to Home Screen / Install App)
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Never intercept POST/PUT/DELETE or /api/ requests — let the browser handle them directly
  if (event.request.method !== "GET" || event.request.url.includes("/api/")) {
    return;
  }
  event.respondWith(fetch(event.request));
});
