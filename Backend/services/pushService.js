const crypto = require("crypto");
const webpush = require("web-push");
const {
  AdminPushSubscription,
  CustomerPushSubscription,
  CustomerNotificationPref,
  Notification,
  NotificationActionToken,
} = require("../models/mongo");

const hashActionToken = (tok) =>
  crypto.createHash("sha256").update(String(tok)).digest("hex");

const issueActionTokensForAdmin = async (order, adminUserId) => {
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 min short-lived
  const confirmRaw = crypto.randomBytes(24).toString("hex");
  const cancelRaw = crypto.randomBytes(24).toString("hex");
  await NotificationActionToken.insertMany([
    {
      tokenHash: hashActionToken(confirmRaw),
      orderId: order._id,
      orderNumber: order.orderNumber,
      adminUserId,
      action: "confirm_order",
      expiresAt,
    },
    {
      tokenHash: hashActionToken(cancelRaw),
      orderId: order._id,
      orderNumber: order.orderNumber,
      adminUserId,
      action: "cancel_order",
      expiresAt,
    },
  ]);
  return { confirmToken: confirmRaw, cancelToken: cancelRaw };
};

let configured = false;

const initVapid = () => {
  if (configured) return true;
  const pub = String(process.env.VAPID_PUBLIC_KEY || "").trim();
  const priv = String(process.env.VAPID_PRIVATE_KEY || "").trim();
  const subject = String(process.env.VAPID_SUBJECT || "mailto:rgbiryaniking@gmail.com").trim();
  if (!pub || !priv) return false;
  webpush.setVapidDetails(subject, pub, priv);
  configured = true;
  return true;
};

const getPublicVapidKey = () => String(process.env.VAPID_PUBLIC_KEY || "").trim() || null;

const isPushConfigured = () => initVapid();

/**
 * Sends a Web Push notification payload to all active admin devices.
 * Automatically removes invalid/expired subscriptions (HTTP 404 or 410).
 * Deduplicates by tag; enforces TTL so stale offline alerts expire cleanly.
 */
const sendPushToSubscriptions = async (subscriptions, payload, ttlSeconds = 300) => {
  if (!initVapid()) {
    return { ok: false, sent: 0, failed: 0, removed: 0, reason: "VAPID keys not configured." };
  }

  const body = JSON.stringify(payload);
  let sent = 0;
  let failed = 0;
  let removed = 0;

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
          },
          body,
          { TTL: ttlSeconds, urgency: "high" }
        );
        sent += 1;
        await AdminPushSubscription.updateOne(
          { _id: sub._id },
          { $set: { lastSentAt: new Date(), lastError: null } }
        );
      } catch (err) {
        failed += 1;
        const status = err?.statusCode;
        // Permanently expired or revoked subscription — remove cleanly, never retry forever
        if (status === 404 || status === 410) {
          await AdminPushSubscription.deleteOne({ _id: sub._id });
          removed += 1;
        } else {
          await AdminPushSubscription.updateOne(
            { _id: sub._id },
            { $set: { lastError: String(err?.message || "Push delivery error").slice(0, 200) } }
          );
        }
      }
    })
  );

  return { ok: true, sent, failed, removed };
};

/**
 * Lock-screen-safe New Order push notification for authorized admins ONLY.
 * Issues short-lived, single-use per-admin action tokens for CONFIRM ORDER / CANCEL ORDER.
 */
const sendNewOrderPush = async (order) => {
  try {
    if (!order || !initVapid()) return { ok: false, sent: 0 };
    const subs = await AdminPushSubscription.find({ isActive: true }).lean();
    if (!subs.length) return { ok: true, sent: 0, failed: 0, removed: 0 };

    const items = Array.isArray(order.items) ? order.items : [];
    const itemCount = items.reduce((s, i) => s + Number(i.quantity || 1), 0);
    const shortItems = items
      .slice(0, 2)
      .map((i) => `${i.quantity || 1}x ${i.name}`)
      .join(", ");
    const custName = order.deliveryAddress?.recipientName || "Customer";
    const apiBase = String(process.env.RENDER_EXTERNAL_URL || process.env.BACKEND_PUBLIC_URL || "").replace(/\/+$/, "");

    let sent = 0;
    let failed = 0;
    let removed = 0;

    await Promise.all(
      subs.map(async (sub) => {
        try {
          const actionTokens = sub.adminUserId
            ? await issueActionTokensForAdmin(order, sub.adminUserId).catch(() => null)
            : null;
          const payload = {
            title: "RG BIRYANI KING — NEW ORDER RECEIVED!",
            body: `#${order.orderNumber} • ${custName} • ₹${order.pricing?.grandTotal ?? 0} (${itemCount} items, ${order.paymentMethod || "COD"})${shortItems ? ` — ${shortItems}` : ""}`,
            tag: `order-${order.orderNumber}`,
            renotify: true,
            requireInteraction: true,
            url: `/admin?tab=orders&order=${encodeURIComponent(order.orderNumber)}`,
            orderId: String(order._id),
            orderNumber: order.orderNumber,
            amount: order.pricing?.grandTotal ?? 0,
            paymentMethod: order.paymentMethod || "COD",
            apiBase: apiBase || null,
            actionTokens,
            actions: [
              { action: "confirm_order", title: "CONFIRM ORDER" },
              { action: "cancel_order", title: "CANCEL ORDER" },
            ],
          };
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
            JSON.stringify(payload),
            { TTL: 300, urgency: "high" }
          );
          sent += 1;
          await AdminPushSubscription.updateOne(
            { _id: sub._id },
            { $set: { lastSentAt: new Date(), lastError: null } }
          );
        } catch (err) {
          failed += 1;
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            await AdminPushSubscription.deleteOne({ _id: sub._id });
            removed += 1;
          } else {
            await AdminPushSubscription.updateOne(
              { _id: sub._id },
              { $set: { lastError: String(err?.message || "Push delivery error").slice(0, 200) } }
            );
          }
        }
      })
    );

    return { ok: true, sent, failed, removed };
  } catch {
    return { ok: false, sent: 0 };
  }
};

const STATUS_COPY = {
  ORDER_PLACED: { title: "Order Placed!", body: "We received your order and sent it to our kitchen." },
  PAYMENT_CONFIRMED: { title: "Payment Confirmed!", body: "Your payment is verified securely." },
  ORDER_ACCEPTED: { title: "Order Accepted!", body: "Our kitchen has accepted your order." },
  PREPARING_FOOD: { title: "Preparing Your Royal Meal!", body: "Our chefs are cooking your order fresh." },
  FOOD_READY: { title: "Food is Ready!", body: "Packed and awaiting pickup/dispatch." },
  ON_THE_WAY: { title: "Out for Delivery!", body: "Your order is on the way to you." },
  DELIVERED: { title: "Order Delivered!", body: "Enjoy your 100% Pure Veg meal from RG Biryani King." },
  CANCELLED: { title: "Order Cancelled", body: "Your order has been cancelled." },
  REFUNDED: { title: "Refund Updated", body: "Your refund status has been updated." },
};

const sendCustomerPushToSubs = async (subscriptions, payload, ttlSeconds = 300) => {
  if (!initVapid() || !subscriptions.length) {
    return { ok: initVapid(), sent: 0, failed: 0, removed: 0 };
  }
  const body = JSON.stringify(payload);
  let sent = 0;
  let failed = 0;
  let removed = 0;
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
          body,
          { TTL: ttlSeconds, urgency: "normal" }
        );
        sent += 1;
        await CustomerPushSubscription.updateOne(
          { _id: sub._id },
          { $set: { lastSentAt: new Date(), lastError: null } }
        );
      } catch (err) {
        failed += 1;
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await CustomerPushSubscription.deleteOne({ _id: sub._id });
          removed += 1;
        } else {
          await CustomerPushSubscription.updateOne(
            { _id: sub._id },
            { $set: { lastError: String(err?.message || "Push error").slice(0, 200) } }
          );
        }
      }
    })
  );
  return { ok: true, sent, failed, removed };
};

/**
 * Deduplicated customer notification + Web Push on verified order status transitions.
 * Uses eventKey = `${orderId}:${status}` so duplicate Socket/status events never spam twice.
 */
const sendCustomerOrderPush = async (order, statusOverride = null) => {
  try {
    if (!order?._id || !order?.userId) return { ok: false, skipped: true };
    const status = String(statusOverride || order.status || "").toUpperCase();
    const copy = STATUS_COPY[status];
    if (!copy) return { ok: false, skipped: true };

    const eventKey = `order:${String(order._id)}:${status}`;
    const alreadySent = await Notification.findOne({ "meta.eventKey": eventKey }).lean();
    if (alreadySent) {
      return { ok: true, duplicatePrevented: true, sent: 0 };
    }

    await Notification.create({
      userId: order.userId,
      targetRole: "customer",
      orderId: order._id,
      type: status,
      title: `RG BIRYANI KING — ${copy.title}`,
      body: `Order: ${order.orderNumber} | ${copy.body}`,
      isRead: false,
      meta: { eventKey, orderNumber: order.orderNumber, status },
    });

    const prefs = await CustomerNotificationPref.findOne({ userId: order.userId }).lean();
    if (prefs && prefs.orderUpdatesPush === false) {
      return { ok: true, mutedByUser: true, sent: 0 };
    }

    const subs = await CustomerPushSubscription.find({
      userId: order.userId,
      isActive: true,
    }).lean();
    if (!subs.length) return { ok: true, sent: 0, storedInHistory: true };

    const payload = {
      title: `RG BIRYANI KING — ${copy.title}`,
      body: `Order: ${order.orderNumber} • Status: ${status.replace(/_/g, " ")}. Tap to track your order.`,
      tag: eventKey,
      scope: "customer",
      url: `/orders/${encodeURIComponent(order.orderNumber)}/track`,
      orderNumber: order.orderNumber,
      orderId: String(order._id),
    };

    return await sendCustomerPushToSubs(subs, payload, 300);
  } catch {
    return { ok: false, sent: 0 };
  }
};

module.exports = {
  getPublicVapidKey,
  isPushConfigured,
  sendPushToSubscriptions,
  sendNewOrderPush,
  sendCustomerPushToSubs,
  sendCustomerOrderPush,
};
