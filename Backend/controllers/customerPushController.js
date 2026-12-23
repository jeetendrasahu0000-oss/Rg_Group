const {
  CustomerPushSubscription,
  CustomerNotificationPref,
  Notification,
} = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const {
  getPublicVapidKey,
  isPushConfigured,
  sendCustomerPushToSubs,
} = require("../services/pushService");

const getCustomerPublicKey = async (_req, res) =>
  sendSuccess(res, {
    configured: isPushConfigured(),
    publicKey: getPublicVapidKey(),
  });

const getPreferences = async (req, res, next) => {
  try {
    let prefs = await CustomerNotificationPref.findOne({ userId: req.user.id }).lean();
    if (!prefs) {
      prefs = await CustomerNotificationPref.create({ userId: req.user.id });
    }
    return sendSuccess(res, { preferences: prefs });
  } catch (err) {
    next(err);
  }
};

const updatePreferences = async (req, res, next) => {
  try {
    const allowed = ["orderUpdatesPush", "soundEnabled", "marketingOptIn", "loyaltyUpdatesPush"];
    const updates = {};
    for (const k of allowed) {
      if (req.body?.[k] !== undefined) updates[k] = Boolean(req.body[k]);
    }
    const prefs = await CustomerNotificationPref.findOneAndUpdate(
      { userId: req.user.id },
      { $set: updates },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    ).lean();
    return sendSuccess(res, { preferences: prefs }, "Notification preferences updated.");
  } catch (err) {
    next(err);
  }
};

const subscribeCustomerDevice = async (req, res, next) => {
  try {
    const { subscription, deviceLabel = "My Device" } = req.body || {};
    const endpoint = subscription?.endpoint;
    const p256dh = subscription?.keys?.p256dh;
    const auth = subscription?.keys?.auth;
    if (!endpoint || !p256dh || !auth) {
      return sendError(res, "Valid PushSubscription (endpoint & keys) is required.", 400);
    }

    // Prevent one customer from hijacking another customer's endpoint
    const existing = await CustomerPushSubscription.findOne({ endpoint }).lean();
    if (existing && String(existing.userId) !== String(req.user.id)) {
      return sendError(res, "This push endpoint is already bound to another account.", 403);
    }

    const doc = await CustomerPushSubscription.findOneAndUpdate(
      { endpoint },
      {
        $set: {
          userId: req.user.id,
          endpoint,
          keys: { p256dh, auth },
          deviceLabel: String(deviceLabel).trim().slice(0, 120) || "My Device",
          userAgent: String(req.headers["user-agent"] || "").slice(0, 300),
          isActive: true,
          lastError: null,
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );

    return sendSuccess(
      res,
      {
        device: {
          _id: doc._id,
          deviceLabel: doc.deviceLabel,
          isActive: doc.isActive,
          createdAt: doc.createdAt,
        },
      },
      "Order notifications enabled on this device!",
      201
    );
  } catch (err) {
    next(err);
  }
};

const listMyDevices = async (req, res, next) => {
  try {
    const devices = await CustomerPushSubscription.find({ userId: req.user.id })
      .select("deviceLabel userAgent isActive lastSentAt lastError createdAt")
      .sort({ createdAt: -1 })
      .lean();
    return sendSuccess(res, { configured: isPushConfigured(), devices });
  } catch (err) {
    next(err);
  }
};

const unsubscribeCustomerDevice = async (req, res, next) => {
  try {
    const { id, endpoint } = req.body || {};
    if (id) {
      const del = await CustomerPushSubscription.deleteOne({ _id: id, userId: req.user.id });
      if (del.deletedCount === 0) return sendError(res, "Device not found.", 404);
      return sendSuccess(res, {}, "Device removed.");
    }
    if (endpoint) {
      await CustomerPushSubscription.deleteOne({ endpoint, userId: req.user.id });
      return sendSuccess(res, {}, "Device unsubscribed.");
    }
    return sendError(res, "Provide device id or endpoint.", 400);
  } catch (err) {
    next(err);
  }
};

const getMyNotificationHistory = async (req, res, next) => {
  try {
    const notifications = await Notification.find({
      userId: req.user.id,
      targetRole: "customer",
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    const unreadCount = notifications.filter((n) => !n.isRead).length;
    return sendSuccess(res, { notifications, unreadCount });
  } catch (err) {
    next(err);
  }
};

const markNotificationRead = async (req, res, next) => {
  try {
    const n = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id, targetRole: "customer" },
      { $set: { isRead: true } },
      { returnDocument: "after" }
    ).lean();
    if (!n) return sendError(res, "Notification not found.", 404);
    return sendSuccess(res, { notification: n });
  } catch (err) {
    next(err);
  }
};

const markAllNotificationsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      { userId: req.user.id, targetRole: "customer", isRead: false },
      { $set: { isRead: true } }
    );
    return sendSuccess(res, {}, "All notifications marked as read.");
  } catch (err) {
    next(err);
  }
};

const sendMyTestPush = async (req, res, next) => {
  try {
    const subs = await CustomerPushSubscription.find({ userId: req.user.id, isActive: true }).lean();
    if (!subs.length) {
      return sendError(res, "No push devices registered yet.", 400);
    }
    const result = await sendCustomerPushToSubs(
      subs,
      {
        title: "RG BIRYANI KING",
        body: "Order status push notifications are active on this device!",
        tag: `cust-test-${Date.now()}`,
        scope: "customer",
        url: "/profile?tab=notifications",
      },
      120
    );
    return sendSuccess(res, { result }, `Attempted test push to ${subs.length} device(s).`);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getCustomerPublicKey,
  getPreferences,
  updatePreferences,
  subscribeCustomerDevice,
  listMyDevices,
  unsubscribeCustomerDevice,
  getMyNotificationHistory,
  markNotificationRead,
  markAllNotificationsRead,
  sendMyTestPush,
};
