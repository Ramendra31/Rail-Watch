// Minimal Service Worker for Rail Watch (enables Add to Home Screen / Install App)
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Always fetch live news & API fresh from network
  event.respondWith(fetch(event.request));
});
