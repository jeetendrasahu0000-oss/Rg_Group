/* RG Biryani King — Central Admin Push Notification Service Worker */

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
    data = { title: "RG Biryani King Alert", body: event.data.text() };
  }

  const title = data.title || "NEW ORDER — RG BIRYANI KING";
  const options = {
    body: data.body || "Tap to view order details.",
    icon: "/pwa-192x192.png",
    badge: "/pwa-192x192.png",
    tag: data.tag || `rg-alert-${Date.now()}`,
    renotify: Boolean(data.renotify),
    requireInteraction: Boolean(data.requireInteraction),
    vibrate: [200, 100, 200, 100, 300],
    data: {
      url: data.url || (data.scope === "customer" ? "/profile?tab=notifications" : "/admin"),
      scope: data.scope || "admin",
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
  let targetUrl = info.url || "/admin";

  // Customer notifications always route to the customer's own authenticated tracking page
  if (info.scope === "customer") {
    event.waitUntil(
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
        for (const client of clients) {
          if (!client.url.includes("/admin") && "navigate" in client && "focus" in client) {
            client.navigate(targetUrl);
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
    );
    return;
  }

  // Admin action buttons route through authenticated Admin session (never unauthenticated mutation)
  if (event.action === "accept" && info.orderNumber) {
    targetUrl = `/admin?order=${encodeURIComponent(info.orderNumber)}&action=accept`;
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.includes("/admin") && "focus" in client) {
          client.postMessage({ type: "RG_OPEN_ORDER", orderNumber: info.orderNumber, action: event.action || "view" });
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
