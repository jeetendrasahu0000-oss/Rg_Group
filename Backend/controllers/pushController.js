const { AdminPushSubscription } = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const {
  getPublicVapidKey,
  isPushConfigured,
  sendPushToSubscriptions,
} = require("../services/pushService");

const getVapidPublicKey = async (_req, res) => {
  const publicKey = getPublicVapidKey();
  return sendSuccess(res, {
    configured: isPushConfigured(),
    publicKey,
  });
};

const subscribeDevice = async (req, res, next) => {
  try {
    const { subscription, deviceLabel = "Admin Device" } = req.body || {};
    const endpoint = subscription?.endpoint;
    const p256dh = subscription?.keys?.p256dh;
    const auth = subscription?.keys?.auth;

    if (!endpoint || !p256dh || !auth) {
      return sendError(res, "Valid PushSubscription (endpoint & keys) is required.", 400);
    }

    const doc = await AdminPushSubscription.findOneAndUpdate(
      { endpoint },
      {
        $set: {
          userId: req.user.id,
          role: req.user.role,
          endpoint,
          keys: { p256dh, auth },
          deviceLabel: String(deviceLabel).trim().slice(0, 120) || "Admin Device",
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
        subscription: {
          _id: doc._id,
          deviceLabel: doc.deviceLabel,
          isActive: doc.isActive,
          createdAt: doc.createdAt,
        },
      },
      "Push notifications enabled on this device.",
      201
    );
  } catch (err) {
    next(err);
  }
};

const unsubscribeDevice = async (req, res, next) => {
  try {
    const { endpoint, id } = req.body || {};
    if (id) {
      await AdminPushSubscription.deleteOne({ _id: id, userId: req.user.id });
      return sendSuccess(res, {}, "Device removed.");
    }
    if (endpoint) {
      await AdminPushSubscription.deleteOne({ endpoint, userId: req.user.id });
      return sendSuccess(res, {}, "Device unsubscribed.");
    }
    return sendError(res, "Provide device id or endpoint.", 400);
  } catch (err) {
    next(err);
  }
};

const listMyDevices = async (req, res, next) => {
  try {
    const devices = await AdminPushSubscription.find({ userId: req.user.id })
      .select("deviceLabel userAgent isActive lastSentAt lastError createdAt")
      .sort({ createdAt: -1 })
      .lean();
    return sendSuccess(res, {
      configured: isPushConfigured(),
      devices,
    });
  } catch (err) {
    next(err);
  }
};

const sendTestPush = async (req, res, next) => {
  try {
    const subs = await AdminPushSubscription.find({
      userId: req.user.id,
      isActive: true,
    }).lean();

    if (!subs.length) {
      return sendError(res, "No registered push devices found for your admin account.", 400);
    }

    const result = await sendPushToSubscriptions(
      subs,
      {
        title: "TEST ALERT — RG BIRYANI KING",
        body: "Push notifications are active on this Central Admin device.",
        tag: `rg-test-${Date.now()}`,
        url: "/admin",
        actions: [{ action: "view", title: "VIEW DASHBOARD" }],
      },
      120
    );

    return sendSuccess(
      res,
      { result },
      result.sent > 0
        ? `Test push sent to ${result.sent} device(s).`
        : "Push delivery attempted, but no device accepted it (expired subscriptions cleaned)."
    );
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getVapidPublicKey,
  subscribeDevice,
  unsubscribeDevice,
  listMyDevices,
  sendTestPush,
};
