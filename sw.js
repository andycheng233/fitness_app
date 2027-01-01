const prefix = "tempo-" + self.registration.scope + "-";
const cacheName = prefix + "96c69608386278d2";
const files = ["./apple-touch-icon.png","./assets/Friends-D0NLOo_V.js","./assets/barlow-condensed-latin-700-italic-B90Hg2GM.woff","./assets/barlow-condensed-latin-700-italic-DjyOzRJ7.woff2","./assets/barlow-condensed-latin-700-normal-Dmwat-ge.woff","./assets/barlow-condensed-latin-700-normal-v1xN8_Wq.woff2","./assets/dm-sans-latin-ext-wght-normal-BOFOeGcA.woff2","./assets/dm-sans-latin-wght-normal-Xz1IZZA0.woff2","./assets/index-D1zAkluC.js","./assets/index-DOFq1h5Q.css","./assets/react-C8btWU0T.js","./assets/supabase-BZ0N5lZN.js","./food-v1/brands.json","./food-v1/common.json","./icon-192.png","./icon-512.png","./icon-mask.png","./index.html","./licenses.txt","./logo.svg","./manifest.webmanifest"];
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
