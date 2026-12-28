// One-release recovery worker. It replaces the stale alamri-v4 worker at the
// same path, removes only this app's caches, refreshes open tabs, then removes
// itself. User storage, authentication, and unrelated origin caches remain.
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cacheNames = await caches.keys();
        const appCaches = cacheNames.filter((name) => name.startsWith("alamri-"));
        await Promise.allSettled(appCaches.map((name) => caches.delete(name)));
        await self.clients.claim();
        const windows = await self.clients.matchAll({ type: "window" });
        await Promise.allSettled(windows.map((client) => client.navigate(client.url)));
      } finally {
        await self.registration.unregister();
      }
    })(),
  );
});
