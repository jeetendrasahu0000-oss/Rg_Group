/* RG Biryani King Admin PWA Service Worker (scope: /admin/) */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: "RG Biryani King Admin Alert", body: event.data.text() };
  }

  const title = data.title || "NEW ORDER — RG BIRYANI KING ADMIN";
  const options = {
    body: data.body || "Tap to open Central Admin Dashboard.",
    icon: "/pwa-192x192.png",
    badge: "/pwa-192x192.png",
    tag: data.tag || `rg-admin-alert-${Date.now()}`,
    renotify: Boolean(data.renotify),
    requireInteraction: true,
    vibrate: [250, 100, 250, 100, 350],
    data: {
      url: data.url && String(data.url).startsWith("/admin") ? data.url : "/admin",
      scope: "admin",
      orderNumber: data.orderNumber || null,
      orderId: data.orderId || null,
    },
    actions: Array.isArray(data.actions) ? data.actions : [],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const info = event.notification.data || {};
  let targetUrl = info.url && String(info.url).startsWith("/admin") ? info.url : "/admin";

  if (event.action === "accept" && info.orderNumber) {
    targetUrl = `/admin?tab=orders&order=${encodeURIComponent(info.orderNumber)}&action=accept`;
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.includes("/admin") && "focus" in client) {
          client.postMessage({
            type: "RG_OPEN_ORDER",
            orderNumber: info.orderNumber,
            action: event.action || "view",
          });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
