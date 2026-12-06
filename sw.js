const CACHE = "landdesk-project-ops-v37";
const ASSETS = ["./", "./index.html", "./styles.css", "./config.js", "./app.js", "./auth-bootstrap.js", "./dashboard.js", "./project-operations.js", "./project-assurance.mjs", "./nomodule-fallback.js", "./manifest.webmanifest", "./icon.svg"];

self.addEventListener("install", event => event.waitUntil(
  caches.open(CACHE)
    .then(cache => cache.addAll(ASSETS))
    .then(() => self.skipWaiting())
));

self.addEventListener("activate", event => event.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim())
));

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  const path = url.pathname;
  const isAppShell = ["index.html", "app.js", "auth-bootstrap.js", "config.js", "styles.css", "dashboard.js", "project-operations.js", "project-assurance.mjs"].some(name => path.endsWith("/" + name));

  if (isAppShell) {
    event.respondWith(
      fetch(request, { cache: "no-store" }).then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return response;
      }).catch(() => caches.match(request).then(hit => hit || caches.match("./index.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(hit => hit || fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(() => caches.match("./index.html")))
  );
});
