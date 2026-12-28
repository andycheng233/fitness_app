const prefix = "tempo-" + self.registration.scope + "-";
const cacheName = prefix + "__VERSION__";
const files = __FILES__;
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          files.map((file) => new Request(file, { cache: "reload" })),
        ),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith(prefix) && k !== cacheName)
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    !request.url.startsWith(self.registration.scope)
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const response = await cache.match(
        request.mode === "navigate" ? "./index.html" : request,
        { ignoreVary: true },
      );
      if (response) return response;
      const network = await fetch(request);
      if (
        network.ok &&
        request.url.startsWith(self.registration.scope + "food-v1/packages/")
      ) {
        try {
          await cache.put(request, network.clone());
        } catch {
          /* A full cache must not block logging. */
        }
      }
      return network;
    })(),
  );
});
