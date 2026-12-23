const crypto = require("crypto");
const axios = require("axios");
const mongoose = require("mongoose");
const {
  Order,
  User,
  Outlet,
  Product,
  Category,
  Inventory,
  Payment,
  Review,
  DeliveryPartner,
  RiderLocation,
  DeliveryIntegrationConfig,
  AdminActivity,
  Notification,
} = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { env } = require("../config/env");

// AES-256-GCM symmetric encryption derived from JWT_SECRET (never exposes secrets to frontend)
const getEncKey = () =>
  crypto.createHash("sha256").update(String(env.jwtSecret || "rg-dev-key-fallback")).digest();

const encryptSecret = (plain) => {
  if (!plain) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
};

const decryptSecret = (payload) => {
  if (!payload || !payload.includes(":")) return "";
  try {
    const [ivHex, tagHex, dataHex] = payload.split(":");
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getEncKey(),
      Buffer.from(ivHex, "hex")
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return "";
  }
};

const logAudit = async (req, action, resourceType, resourceId = null, outletId = null, details = {}) => {
  try {
    await AdminActivity.create({
      actorId: req.user.id,
      actorRole: req.user.role,
      action,
      resourceType,
      resourceId: resourceId ? String(resourceId) : null,
      outletId: outletId || null,
      details,
      ipAddress: String(req.ip || "").slice(0, 64),
    });
  } catch {
    // Non-blocking audit log
  }
};

// Enforce outlet-level scoping for outlet_manager
const resolveScopedOutletId = (req, requestedOutletId) => {
  if (req.user.role === "outlet_manager" && req.user.managedOutletId) {
    return new mongoose.Types.ObjectId(req.user.managedOutletId);
  }
  if (requestedOutletId && requestedOutletId !== "all" && mongoose.Types.ObjectId.isValid(requestedOutletId)) {
    return new mongoose.Types.ObjectId(requestedOutletId);
  }
  return null;
};

const getRangeStart = (range = "30d") => {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (range === "today") return start;
  if (range === "7d") return new Date(start.getTime() - 6 * 86400000);
  if (range === "90d") return new Date(start.getTime() - 89 * 86400000);
  return new Date(start.getTime() - 29 * 86400000);
};

/* ---- 1. CENTRAL 5-OUTLET ANALYTICS ---- */
const getCentralAnalytics = async (req, res, next) => {
  try {
    const range = ["today", "7d", "30d", "90d"].includes(req.query.range) ? req.query.range : "30d";
    const rangeStart = getRangeStart(range);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const scopedOutletId = resolveScopedOutletId(req, req.query.outletId);
    const orderMatch = { createdAt: { $gte: rangeStart } };
    const allTimeOutletMatch = {};
    if (scopedOutletId) {
      orderMatch.outletId = scopedOutletId;
      allTimeOutletMatch.outletId = scopedOutletId;
    }

    const [
      outlets,
      ordersInRange,
      todayOrders,
      newCustomers,
      activeRiders,
      unreadAlerts,
      lowStockCount,
      trendAgg,
      outletAgg,
      topProductsAgg,
      statusAgg,
      peakHoursAgg,
    ] = await Promise.all([
      Outlet.find({}).select("name code area city isOpen isAcceptingOrders isActive deliveryRadiusKm").sort({ name: 1 }).lean(),
      Order.find(orderMatch).select("status paymentMethod paymentStatus pricing items createdAt outletId").lean(),
      Order.find({ ...allTimeOutletMatch, createdAt: { $gte: todayStart } }).select("status pricing").lean(),
      User.countDocuments({ role: "customer", createdAt: { $gte: rangeStart } }),
      DeliveryPartner.countDocuments({ isOnline: true, ...(scopedOutletId ? { assignedOutletIds: scopedOutletId } : {}) }),
      Notification.countDocuments({ targetRole: "admin", isRead: false }),
      Inventory.countDocuments({
        ...(scopedOutletId ? { outletId: scopedOutletId } : {}),
        $expr: { $lte: ["$stockQty", "$lowStockThreshold"] },
      }),
      Order.aggregate([
        { $match: { ...orderMatch, status: { $nin: ["CANCELLED", "REJECTED"] } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            revenue: { $sum: "$pricing.grandTotal" },
            orders: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Order.aggregate([
        { $match: { createdAt: { $gte: rangeStart }, status: { $nin: ["CANCELLED", "REJECTED"] } } },
        {
          $group: {
            _id: "$outletId",
            revenue: { $sum: "$pricing.grandTotal" },
            orders: { $sum: 1 },
          },
        },
      ]),
      Order.aggregate([
        { $match: { ...orderMatch, status: { $nin: ["CANCELLED", "REJECTED"] } } },
        { $unwind: "$items" },
        {
          $group: {
            _id: "$items.name",
            qtySold: { $sum: "$items.quantity" },
            revenue: { $sum: "$items.lineTotal" },
          },
        },
        { $sort: { revenue: -1 } },
        { $limit: 6 },
      ]),
      Order.aggregate([
        { $match: orderMatch },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Order.aggregate([
        { $match: orderMatch },
        { $group: { _id: { $hour: "$createdAt" }, orders: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const kpis = {
      totalRevenue: 0,
      totalOrders: ordersInRange.length,
      newCustomers,
      avgOrderValue: 0,
      todaySales: 0,
      pendingOrders: 0,
      preparingOrders: 0,
      outForDelivery: 0,
      deliveredOrders: 0,
      cancelledOrders: 0,
      activeRiders,
      onlinePayments: 0,
      codCollections: 0,
      unreadAlerts,
      lowStockCount,
    };

    let validCount = 0;
    for (const o of ordersInRange) {
      const grand = Number(o.pricing?.grandTotal || 0);
      if (["CANCELLED", "REJECTED"].includes(o.status)) {
        kpis.cancelledOrders += 1;
        continue;
      }
      validCount += 1;
      kpis.totalRevenue += grand;
      if (o.paymentMethod === "COD") kpis.codCollections += grand;
      else kpis.onlinePayments += grand;

      if (["ORDER_PLACED", "PAYMENT_CONFIRMED"].includes(o.status)) kpis.pendingOrders += 1;
      if (["ORDER_ACCEPTED", "PREPARING_FOOD", "FOOD_READY"].includes(o.status)) kpis.preparingOrders += 1;
      if (["RIDER_ASSIGNED", "RIDER_PICKED_UP", "ON_THE_WAY", "NEAR_YOUR_LOCATION"].includes(o.status)) kpis.outForDelivery += 1;
      if (o.status === "DELIVERED") kpis.deliveredOrders += 1;
    }
    kpis.avgOrderValue = validCount > 0 ? Math.round(kpis.totalRevenue / validCount) : 0;

    for (const o of todayOrders) {
      if (!["CANCELLED", "REJECTED"].includes(o.status)) {
        kpis.todaySales += Number(o.pricing?.grandTotal || 0);
      }
    }

    // Build full 5-outlet comparison (includes outlets with 0 orders honestly)
    const outletAggMap = new Map(outletAgg.map((r) => [String(r._id), r]));
    const outletComparison = outlets.map((o) => {
      const hit = outletAggMap.get(String(o._id));
      return {
        outletId: String(o._id),
        name: o.name,
        area: o.area,
        code: o.code,
        isOpen: o.isOpen,
        isActive: o.isActive,
        revenue: hit ? Math.round(hit.revenue) : 0,
        orders: hit ? hit.orders : 0,
      };
    });

    // Orders by category (real product->category mapping)
    const products = await Product.find({}).select("name categoryId").populate("categoryId", "name").lean();
    const prodCatMap = new Map(products.map((p) => [p.name, p.categoryId?.name || "Other"]));
    const catTotals = new Map();
    for (const o of ordersInRange) {
      if (["CANCELLED", "REJECTED"].includes(o.status)) continue;
      for (const item of o.items || []) {
        const cat = prodCatMap.get(item.name) || "Other";
        catTotals.set(cat, (catTotals.get(cat) || 0) + Number(item.quantity || 1));
      }
    }
    const ordersByCategory = Array.from(catTotals.entries())
      .map(([category, orders]) => ({ category, orders }))
      .sort((a, b) => b.orders - a.orders)
      .slice(0, 6);

    return sendSuccess(res, {
      range,
      scopedOutletId: scopedOutletId ? String(scopedOutletId) : "all",
      kpis,
      charts: {
        trend: trendAgg,
        outletComparison,
        topProducts: topProductsAgg,
        ordersByCategory,
        statusDistribution: statusAgg,
        peakHours: peakHoursAgg,
      },
      outlets,
    });
  } catch (err) {
    next(err);
  }
};

/* ---- 2. GLOBAL SEARCH ---- */
const globalSearch = async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    if (!q || q.length < 2) {
      return sendSuccess(res, { orders: [], customers: [], products: [] });
    }
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const [orders, customers, products] = await Promise.all([
      Order.find({ $or: [{ orderNumber: rx }, { contactPhone: rx }, { "deliveryAddress.recipientName": rx }] })
        .select("orderNumber status pricing.grandTotal createdAt")
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      User.find({ role: "customer", $or: [{ name: rx }, { mobile: rx }, { email: rx }] })
        .select("name mobile email loyaltyTier")
        .limit(6)
        .lean(),
      Product.find({ $or: [{ name: rx }, { slug: rx }] })
        .select("name price discountPrice isAvailable")
        .limit(6)
        .lean(),
    ]);
    return sendSuccess(res, { orders, customers, products });
  } catch (err) {
    next(err);
  }
};

/* ---- 3. CUSTOMERS DIRECTORY ---- */
const listCustomers = async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    const filter = { role: "customer" };
    if (q) {
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: rx }, { mobile: rx }, { email: rx }];
    }
    const users = await User.find(filter)
      .select("name mobile email loyaltyTier rewardPoints isBlocked isActive createdAt")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const userIds = users.map((u) => u._id);
    const stats = await Order.aggregate([
      { $match: { userId: { $in: userIds }, status: { $nin: ["CANCELLED", "REJECTED"] } } },
      { $group: { _id: "$userId", orderCount: { $sum: 1 }, totalSpent: { $sum: "$pricing.grandTotal" } } },
    ]);
    const statsMap = new Map(stats.map((s) => [String(s._id), s]));

    const customers = users.map((u) => ({
      ...u,
      orderCount: statsMap.get(String(u._id))?.orderCount || 0,
      totalSpent: Math.round(statsMap.get(String(u._id))?.totalSpent || 0),
    }));
    return sendSuccess(res, { customers });
  } catch (err) {
    next(err);
  }
};

/* ---- 4. OUTLET-WISE INVENTORY ---- */
const listInventory = async (req, res, next) => {
  try {
    const scopedOutletId = resolveScopedOutletId(req, req.query.outletId);
    const filter = scopedOutletId ? { outletId: scopedOutletId } : {};
    if (req.query.lowStock === "true") {
      filter.$expr = { $lte: ["$stockQty", "$lowStockThreshold"] };
    }
    const items = await Inventory.find(filter)
      .populate("outletId", "name area code")
      .populate("productId", "name price isAvailable images")
      .sort({ stockQty: 1 })
      .limit(200)
      .lean();
    return sendSuccess(res, { inventory: items });
  } catch (err) {
    next(err);
  }
};

const updateInventoryItem = async (req, res, next) => {
  try {
    const updates = {};
    if (req.body?.stockQty !== undefined) updates.stockQty = Math.max(0, Number(req.body.stockQty));
    if (req.body?.lowStockThreshold !== undefined) updates.lowStockThreshold = Math.max(0, Number(req.body.lowStockThreshold));
    if (req.body?.isAvailable !== undefined) updates.isAvailable = Boolean(req.body.isAvailable);
    if (req.body?.outletPrice !== undefined) {
      updates.outletPrice = req.body.outletPrice === "" || req.body.outletPrice === null ? null : Math.max(0, Number(req.body.outletPrice));
    }

    const existing = await Inventory.findById(req.params.id).lean();
    if (!existing) return sendError(res, "Inventory record not found.", 404);
    if (req.user.role === "outlet_manager" && String(existing.outletId) !== String(req.user.managedOutletId)) {
      return sendError(res, "Cannot modify inventory for another outlet.", 403);
    }

    const updated = await Inventory.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: "after" }
    )
      .populate("outletId", "area code")
      .populate("productId", "name");

    await logAudit(req, "INVENTORY_UPDATED", "Inventory", updated._id, updated.outletId?._id, updates);
    return sendSuccess(res, { item: updated }, "Inventory updated.");
  } catch (err) {
    next(err);
  }
};

/* ---- 5. TRANSFER / REASSIGN ORDER BETWEEN OUTLETS ---- */
const reassignOrderOutlet = async (req, res, next) => {
  try {
    const { outletId, reason = "Manual central admin transfer" } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(outletId)) {
      return sendError(res, "Valid target outletId required.", 400);
    }
    const targetOutlet = await Outlet.findById(outletId).lean();
    if (!targetOutlet || !targetOutlet.isActive) {
      return sendError(res, "Target outlet not found or inactive.", 404);
    }
    const order = await Order.findById(req.params.id);
    if (!order) return sendError(res, "Order not found.", 404);

    const prevOutletId = order.outletId;
    order.outletId = targetOutlet._id;
    order.outletAssignmentReason = `MANUAL_TRANSFER: ${String(reason).slice(0, 120)}`;
    order.statusHistory.push({
      status: order.status,
      note: `Order transferred to ${targetOutlet.area} (${targetOutlet.code}). Reason: ${String(reason).slice(0, 120)}`,
      updatedBy: req.user.id,
    });
    await order.save();

    await logAudit(req, "ORDER_OUTLET_REASSIGNED", "Order", order._id, targetOutlet._id, {
      fromOutletId: String(prevOutletId),
      toOutletId: String(targetOutlet._id),
      reason,
    });
    return sendSuccess(res, { order }, `Order transferred to ${targetOutlet.area}.`);
  } catch (err) {
    next(err);
  }
};

/* ---- 6. PAYMENTS LEDGER & REVIEWS ---- */
const listPayments = async (req, res, next) => {
  try {
    const payments = await Payment.find({})
      .populate("orderId", "orderNumber status outletId")
      .populate("userId", "name mobile")
      .sort({ createdAt: -1 })
      .limit(150)
      .lean();
    return sendSuccess(res, { payments });
  } catch (err) {
    next(err);
  }
};

const listReviews = async (_req, res, next) => {
  try {
    const reviews = await Review.find({})
      .populate("userId", "name mobile")
      .populate("productId", "name")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, { reviews });
  } catch (err) {
    next(err);
  }
};

const updateReviewApproval = async (req, res, next) => {
  try {
    const review = await Review.findByIdAndUpdate(
      req.params.id,
      { $set: { isApproved: Boolean(req.body?.isApproved) } },
      { returnDocument: "after" }
    );
    if (!review) return sendError(res, "Review not found.", 404);
    await logAudit(req, "REVIEW_MODERATED", "Review", review._id, null, { isApproved: review.isApproved });
    return sendSuccess(res, { review }, "Review updated.");
  } catch (err) {
    next(err);
  }
};

/* ---- 7. LIVE RIDERS SNAPSHOT (NO SIMULATED GPS) ---- */
const getLiveRiders = async (req, res, next) => {
  try {
    const scopedOutletId = resolveScopedOutletId(req, req.query.outletId);
    const partnerFilter = scopedOutletId ? { assignedOutletIds: scopedOutletId } : {};

    const partners = await DeliveryPartner.find(partnerFilter)
      .populate("userId", "name mobile")
      .populate("assignedOutletIds", "name area code location")
      .populate("activeOrderId", "orderNumber status deliveryAddress estimatedArrivalAt outletId")
      .lean();

    const partnerIds = partners.map((p) => p._id);
    const latestLocs = await RiderLocation.aggregate([
      { $match: { deliveryPartnerId: { $in: partnerIds } } },
      { $sort: { recordedAt: -1 } },
      {
        $group: {
          _id: "$deliveryPartnerId",
          coordinates: { $first: "$location.coordinates" },
          heading: { $first: "$heading" },
          speedKmh: { $first: "$speedKmh" },
          recordedAt: { $first: "$recordedAt" },
        },
      },
    ]);
    const locMap = new Map(latestLocs.map((l) => [String(l._id), l]));

    const riders = partners.map((p) => {
      const loc = locMap.get(String(p._id));
      return {
        ...p,
        latestLocation: loc
          ? {
              latitude: loc.coordinates?.[1] ?? null,
              longitude: loc.coordinates?.[0] ?? null,
              heading: loc.heading,
              speedKmh: loc.speedKmh,
              recordedAt: loc.recordedAt,
            }
          : null,
      };
    });

    return sendSuccess(res, { riders });
  } catch (err) {
    next(err);
  }
};

/* ---- 8. THIRD-PARTY DELIVERY PROVIDER SETTINGS (SUPER ADMIN, ENCRYPTED) ---- */
const maskConfig = (doc) => ({
  providerName: doc?.providerName || "",
  apiBaseUrl: doc?.apiBaseUrl || "",
  merchantId: doc?.merchantId || "",
  mode: doc?.mode || "sandbox",
  isEnabled: Boolean(doc?.isEnabled),
  hasApiKey: Boolean(doc?.apiKeyEnc),
  hasApiSecret: Boolean(doc?.apiSecretEnc),
  hasAccessToken: Boolean(doc?.accessTokenEnc),
  hasWebhookSecret: Boolean(doc?.webhookSecretEnc),
  connectionStatus: doc?.connectionStatus || "NOT_CONFIGURED",
  lastTestedAt: doc?.lastTestedAt || null,
  lastError: doc?.lastError || null,
});

const getDeliveryIntegration = async (_req, res, next) => {
  try {
    const doc = await DeliveryIntegrationConfig.findOne({ key: "default" }).lean();
    return sendSuccess(res, { config: maskConfig(doc) });
  } catch (err) {
    next(err);
  }
};

const updateDeliveryIntegration = async (req, res, next) => {
  try {
    const {
      providerName,
      apiBaseUrl,
      merchantId,
      mode,
      isEnabled,
      apiKey,
      apiSecret,
      accessToken,
      webhookSecret,
    } = req.body || {};

    const updates = { updatedBy: req.user.id };
    if (providerName !== undefined) updates.providerName = String(providerName).trim().slice(0, 100);
    if (apiBaseUrl !== undefined) updates.apiBaseUrl = String(apiBaseUrl).trim().slice(0, 250);
    if (merchantId !== undefined) updates.merchantId = String(merchantId).trim().slice(0, 120);
    if (mode && ["sandbox", "production"].includes(mode)) updates.mode = mode;
    if (isEnabled !== undefined) updates.isEnabled = Boolean(isEnabled);

    // Only overwrite encrypted secret when a non-empty new value is submitted
    if (apiKey) updates.apiKeyEnc = encryptSecret(apiKey);
    if (apiSecret) updates.apiSecretEnc = encryptSecret(apiSecret);
    if (accessToken) updates.accessTokenEnc = encryptSecret(accessToken);
    if (webhookSecret) updates.webhookSecretEnc = encryptSecret(webhookSecret);
    updates.connectionStatus = updates.apiBaseUrl ? "PENDING_TEST" : "NOT_CONFIGURED";

    const doc = await DeliveryIntegrationConfig.findOneAndUpdate(
      { key: "default" },
      { $set: updates },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    ).lean();

    await logAudit(req, "DELIVERY_INTEGRATION_UPDATED", "DeliveryIntegrationConfig", doc._id, null, {
      providerName: doc.providerName,
      mode: doc.mode,
      isEnabled: doc.isEnabled,
    });
    return sendSuccess(res, { config: maskConfig(doc) }, "Delivery integration settings saved securely.");
  } catch (err) {
    next(err);
  }
};

const testDeliveryIntegration = async (req, res, next) => {
  try {
    const doc = await DeliveryIntegrationConfig.findOne({ key: "default" });
    if (!doc || !doc.apiBaseUrl) {
      return sendError(
        res,
        "No delivery provider API Base URL is configured yet. Please save provider credentials first.",
        400
      );
    }

    // Honest reachability probe only — never fakes a successful API handshake
    let ok = false;
    let errMsg = null;
    try {
      const resp = await axios.head(doc.apiBaseUrl, { timeout: 6000, validateStatus: () => true });
      if (resp.status >= 200 && resp.status < 500) {
        ok = true;
      } else {
        errMsg = `Provider host responded with HTTP ${resp.status}.`;
      }
    } catch (e) {
      errMsg = e.message || "Could not reach provider API Base URL.";
    }

    doc.lastTestedAt = new Date();
    doc.connectionStatus = ok ? "CONNECTED" : "FAILED";
    doc.lastError = errMsg;
    await doc.save();

    await logAudit(req, "DELIVERY_INTEGRATION_TESTED", "DeliveryIntegrationConfig", doc._id, null, {
      connectionStatus: doc.connectionStatus,
    });
    return sendSuccess(res, { config: maskConfig(doc.toObject()) }, ok ? "Provider endpoint reachable." : errMsg);
  } catch (err) {
    next(err);
  }
};

/* ---- 9. VERIFIED DELIVERY PROVIDER WEBHOOK (HMAC-SHA256) ---- */
const handleDeliveryWebhook = async (req, res) => {
  try {
    const doc = await DeliveryIntegrationConfig.findOne({ key: "default" }).lean();
    const secret = decryptSecret(doc?.webhookSecretEnc || "");
    if (!secret) {
      return res.status(503).json({
        success: false,
        message: "Delivery provider webhook secret is not configured yet.",
      });
    }

    const signature = req.headers["x-webhook-signature"] || req.headers["x-signature"] || "";
    const rawBody = JSON.stringify(req.body || {});
    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

    const valid =
      signature &&
      expected.length === String(signature).length &&
      crypto.timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(String(signature), "utf8"));

    if (!valid) {
      return res.status(401).json({ success: false, message: "Invalid webhook signature." });
    }

    return res.json({ success: true, received: true });
  } catch {
    return res.status(500).json({ success: false, message: "Webhook processing error." });
  }
};

module.exports = {
  getCentralAnalytics,
  globalSearch,
  listCustomers,
  listInventory,
  updateInventoryItem,
  reassignOrderOutlet,
  listPayments,
  listReviews,
  updateReviewApproval,
  getLiveRiders,
  getDeliveryIntegration,
  updateDeliveryIntegration,
  testDeliveryIntegration,
  handleDeliveryWebhook,
};
