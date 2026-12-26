const APP_ROOT = new URL(self.registration.scope).pathname.replace(/\/?$/, "/");
const HOME = APP_ROOT;
const SHELL = "gamepoint-shell-v3";
const TILES = "gamepoint-tiles-v2";

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(SHELL).then(async (cache) => {
    const response = await fetch(HOME);
    if (!response.ok) throw new Error("Could not cache app shell");
    const html = await response.clone().text();
    await cache.put(HOME, response);
    const assets = [...new Set(html.split('"').filter((value) => value.startsWith(APP_ROOT) && value.includes("_next/static/")))];
    await Promise.allSettled(assets.map((asset) => cache.add(asset)));
  }));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => (key.startsWith("pinfold-") || key.startsWith("gamepoint-")) && ![SHELL, TILES].includes(key)).map((key) => caches.delete(key)),
  )).then(() => self.clients.claim()));
});

async function networkFirst(request, key) {
  const cache = await caches.open(SHELL);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(key, response.clone());
    return response;
  } catch {
    return (await cache.match(key)) || Response.error();
  }
}

async function cacheFirst(request, name, limit) {
  const cache = await caches.open(name);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    if (limit) {
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((key) => cache.delete(key)));
    }
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.hostname === "tiles.openfreemap.org") {
    event.respondWith(cacheFirst(request, TILES, 600));
    return;
  }
  if (url.origin !== location.origin || !url.pathname.startsWith(APP_ROOT)) return;
  if (request.mode === "navigate") event.respondWith(networkFirst(request, HOME));
  else if (url.pathname.startsWith(APP_ROOT + "_next/static/")) event.respondWith(cacheFirst(request, SHELL));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: "window" }).then((clients) => clients[0] ? clients[0].focus() : self.clients.openWindow(HOME)));
});
