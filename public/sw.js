// Service worker: installable app, offline copies of the pages you visited, and lunch reminders.
const OFFLINE = "/offline.html";
const SHELL = "pranz-v8"; // offline page + icon
const PAGES = "pranz-pages-v2"; // signed-in pages, deleted at sign-out
const ASSETS = "pranz-assets"; // versioned JS/CSS, icons and meal photos
const KEEP = [SHELL, PAGES, ASSETS];
const HOMES = ["/order", "/admin", "/catering"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll([OFFLINE, "/brand/app-icon.png", "/brand/app-icon.svg"])));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener("message", (e) => {
  if (e.data === "clear-pages") e.waitUntil(caches.delete(PAGES));
});

async function trim(name, max) {
  const c = await caches.open(name);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

// Pages: always try the network first so nobody sees stale choices; fall back to the last copy.
async function page(req) {
  const url = new URL(req.url);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === "basic" && !url.pathname.startsWith("/login")) {
      const c = await caches.open(PAGES);
      await c.put(url.pathname + url.search, res.clone());
      trim(PAGES, 40);
    }
    return res;
  } catch {
    const c = await caches.open(PAGES);
    const hit = (await c.match(url.pathname + url.search)) || (await c.match(url.pathname, { ignoreSearch: true }));
    if (hit) return hit;
    if (url.pathname === "/") for (const h of HOMES) { const r = await c.match(h, { ignoreSearch: true }); if (r) return r; }
    return (await caches.match(OFFLINE)) || Response.error();
  }
}

// Files whose content never changes for a given URL: cache first.
async function asset(req) {
  const c = await caches.open(ASSETS);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    await c.put(req, res.clone());
    trim(ASSETS, 300);
  }
  return res;
}

// Logo, icons, manifest: show the saved copy at once and refresh it in the background.
async function fresh(req) {
  const c = await caches.open(ASSETS);
  const hit = (await c.match(req)) || (await caches.match(req)); // the install step saved the icon in SHELL
  const update = fetch(req)
    .then((res) => {
      if (res.ok) c.put(req, res.clone());
      return res;
    })
    .catch(() => hit || Response.error());
  return hit || update;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    if (url.pathname.startsWith("/api/")) return;
    e.respondWith(page(req));
  } else if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/api/images/")) {
    e.respondWith(asset(req));
  } else if (url.pathname.startsWith("/brand/") || url.pathname.startsWith("/icons/") || url.pathname.endsWith(".webmanifest")) {
    e.respondWith(fresh(req));
  }
});

// Lunch reminders
self.addEventListener("push", (e) => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch {
    data = { body: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    self.registration.showNotification(data.title || "Prânz Balkan", {
      body: data.body || "",
      icon: "/icons/light-192.png?v=3",
      badge: "/icons/light-192.png?v=3",
      tag: data.tag || "pranz",
      data: { url: data.url || "/order" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || "/order", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const w of list) if (w.url.startsWith(self.location.origin)) return w.navigate(target).then((x) => (x || w).focus());
      return self.clients.openWindow(target);
    }),
  );
});
