// Lightweight Cardén PWA Service Worker
// Ensures standalone WebAPK installability without caching authenticated API responses.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Always let the network handle requests directly so dynamic cards, auth, and HMR stay fresh.
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request));
});
