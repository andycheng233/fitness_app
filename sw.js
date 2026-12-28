const prefix = "tempo-" + self.registration.scope + "-";
const cacheName = prefix + "23b6922570fe7bce";
const files = ["./apple-touch-icon.png","./assets/barlow-condensed-latin-700-italic-B90Hg2GM.woff","./assets/barlow-condensed-latin-700-italic-DjyOzRJ7.woff2","./assets/barlow-condensed-latin-700-normal-Dmwat-ge.woff","./assets/barlow-condensed-latin-700-normal-v1xN8_Wq.woff2","./assets/dm-sans-latin-ext-wght-normal-BOFOeGcA.woff2","./assets/dm-sans-latin-wght-normal-Xz1IZZA0.woff2","./assets/index-BdePRW3H.css","./assets/index-Xqgdvsj3.js","./assets/supabase-BZ0N5lZN.js","./icon-192.png","./icon-512.png","./icon-mask.png","./index.html","./licenses.txt","./logo.svg","./manifest.webmanifest"];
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
      return response || fetch(request);
    })(),
  );
});
