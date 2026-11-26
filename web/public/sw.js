// Kolo service worker: makes the app installable and keeps the shell available on flaky connections.
// Network-first for pages (balances must be live), cache-first for static assets. Never caches RPC calls.
const CACHE = "kolo-v1";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
            return res;
          }),
      ),
    );
    return;
  }

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("/"))),
    );
  }
});

// Web push (wired up with the agent's notifications).
self.addEventListener("push", (e) => {
  const data = e.data ? e.data.json() : { title: "Kolo", body: "" };
  e.waitUntil(self.registration.showNotification(data.title, { body: data.body, icon: "/icons/192", data: data.url }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  if (e.notification.data) e.waitUntil(self.clients.openWindow(e.notification.data));
});
