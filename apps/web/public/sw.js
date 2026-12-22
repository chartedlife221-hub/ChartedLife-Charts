/* ChartedLife Charts service worker v0.34.0.
   Shell cache-first; market/API/feed network-only (never cached,
   never fake-live). Updates wait for the user's tap (SKIP_WAITING). */
const VERSION = "v0.34.0";
const CACHE = `chartedlife-shell-${VERSION}`;
const SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./favicon-16.png",
  "./favicon-32.png",
  "./icon-192.png",
  "./icon-512.png",
  "./maskable-512.png",
  "./apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)),
  );
  // No immediate activation here: update prompt, not silent stale swap.
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith("chartedlife-shell-") && k !== CACHE)
          .map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

/* v0.34.0 server alerts: Web Push display + click-through.
   Payload comes from the evaluate-alerts Edge Function; tag is the
   dedupe key so a re-send replaces, never stacks. */
self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = {}; }
  const title = payload.title || "ChartedLife Charts alert";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "",
      tag: payload.tag || undefined,
      icon: "./icon-192.png",
      badge: "./favicon-32.png",
      data: { url: (payload.data && payload.data.url) || "./" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "./";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          if ("navigate" in client) client.navigate(target).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});

function isNetworkOnly(url) {
  // Cross-origin (Binance, Supabase, Frankfurter, Google) and any
  // API/feed path: network-only, responses are never stored.
  if (url.origin !== self.location.origin) return true;
  return /\/(api|feed|rest|auth)\//.test(url.pathname);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (isNetworkOnly(url)) return; // default network fetch, no cache

  if (request.mode === "navigate") {
    // Network-first for pages; offline falls back to cached shell,
    // which labels data offline/stale in-app (never fake live).
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put("./index.html", copy));
          return res;
        })
        .catch(() => caches.match("./index.html", { ignoreSearch: true })),
    );
    return;
  }

  // Same-origin static assets (hashed JS/CSS, icons): cache-first,
  // fill cache on first fetch.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(request).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(request, copy));
        }
        return res;
      });
    }),
  );
});
