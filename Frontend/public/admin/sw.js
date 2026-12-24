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
      apiBase: data.apiBase || null,
      actionTokens: data.actionTokens || null,
    },
    actions: Array.isArray(data.actions) ? data.actions : [],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const info = event.notification.data || {};
  const action = event.action || "view";
  let targetUrl = info.url && String(info.url).startsWith("/admin") ? info.url : "/admin";

  // Direct lock-screen Confirm / Cancel via single-use, short-lived server action token
  if ((action === "confirm_order" || action === "cancel_order") && info.orderId && info.actionTokens) {
    const actionToken =
      action === "confirm_order" ? info.actionTokens.confirmToken : info.actionTokens.cancelToken;
    const endpointBase = info.apiBase || "";
    if (actionToken && endpointBase) {
      event.waitUntil(
        fetch(`${endpointBase}/api/orders/notification-action`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId: info.orderId, action, token: actionToken }),
        })
          .then((res) => res.json().catch(() => ({})))
          .then((json) => {
            const msg = json?.message || (action === "confirm_order" ? "Order updated." : "Order cancellation processed.");
            return self.registration.showNotification("RG Biryani King — Update", {
              body: `#${info.orderNumber || ""}: ${msg}`,
              icon: "/pwa-192x192.png",
              tag: `order-action-${info.orderNumber || Date.now()}`,
              data: { url: `/admin?tab=orders&order=${encodeURIComponent(info.orderNumber || "")}`, scope: "admin" },
            });
          })
          .catch(() => {
            if (self.clients.openWindow) {
              return self.clients.openWindow(`/admin?tab=orders&order=${encodeURIComponent(info.orderNumber || "")}&action=${action}`);
            }
            return undefined;
          })
      );
      return;
    }
  }

  if (action === "accept" && info.orderNumber) {
    targetUrl = `/admin?tab=orders&order=${encodeURIComponent(info.orderNumber)}&action=accept`;
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.includes("/admin") && "focus" in client) {
          client.postMessage({
            type: "RG_OPEN_ORDER",
            orderNumber: info.orderNumber,
            action,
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
