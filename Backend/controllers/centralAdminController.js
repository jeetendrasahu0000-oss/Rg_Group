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
  Coupon,
  Invoice,
  ShadowfaxShipment,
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

// Helper: compute start/end Date in Asia/Kolkata (+05:30)
const getIstBounds = (range = "30d", fromStr = "", toStr = "") => {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const startOfTodayIstUtc =
    Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate()) - IST_OFFSET_MS;
  const endOfTodayIstUtc = startOfTodayIstUtc + 86400000 - 1;

  if (range === "custom" && fromStr && toStr) {
    const f = new Date(`${fromStr}T00:00:00+05:30`);
    const t = new Date(`${toStr}T23:59:59.999+05:30`);
    if (!Number.isNaN(f.getTime()) && !Number.isNaN(t.getTime()) && f <= t) {
      return { start: f, end: t, todayStart: new Date(startOfTodayIstUtc) };
    }
  }
  if (range === "today") {
    return {
      start: new Date(startOfTodayIstUtc),
      end: new Date(endOfTodayIstUtc),
      todayStart: new Date(startOfTodayIstUtc),
    };
  }
  const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;
  return {
    start: new Date(startOfTodayIstUtc - (days - 1) * 86400000),
    end: new Date(endOfTodayIstUtc),
    todayStart: new Date(startOfTodayIstUtc),
  };
};

const calcPct = (curr, prev) => {
  if (!prev || prev === 0) return null; // Honest: insufficient historical data
  return Math.round(((curr - prev) / prev) * 1000) / 10;
};

const toIstDateKey = (dt) =>
  new Date(dt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/* ---- 1. CENTRAL 5-OUTLET ANALYTICS (REAL MONGODB, IST, COMPARISONS & SPARKLINES) ---- */
const getCentralAnalytics = async (req, res, next) => {
  try {
    const range = ["today", "7d", "30d", "90d", "custom"].includes(req.query.range)
      ? req.query.range
      : "30d";
    const { start: rangeStart, end: rangeEnd, todayStart } = getIstBounds(
      range,
      req.query.from,
      req.query.to
    );
    const durationMs = Math.max(86400000, rangeEnd.getTime() - rangeStart.getTime() + 1);
    const prevStart = new Date(rangeStart.getTime() - durationMs);
    const prevEnd = new Date(rangeStart.getTime() - 1);

    const scopedOutletId = resolveScopedOutletId(req, req.query.outletId);
    const orderMatch = { createdAt: { $gte: rangeStart, $lte: rangeEnd } };
    const prevOrderMatch = { createdAt: { $gte: prevStart, $lte: prevEnd } };
    const allTimeOutletMatch = {};
    if (scopedOutletId) {
      orderMatch.outletId = scopedOutletId;
      prevOrderMatch.outletId = scopedOutletId;
      allTimeOutletMatch.outletId = scopedOutletId;
    }

    const [
      outlets,
      ordersInRange,
      prevOrders,
      todayOrders,
      totalRegisteredCustomers,
      newCustomers,
      prevNewCustomers,
      activeRiders,
      unreadAlerts,
      lowStockCount,
      outOfStockCount,
      totalProducts,
      invoicesInRange,
      shipmentsInRange,
      trendAgg,
      outletAgg,
      topProductsAgg,
      statusAgg,
      peakHoursAgg,
      recentOrders,
      recentShipments,
      recentUsers,
    ] = await Promise.all([
      Outlet.find({})
        .select("name code area city isOpen isAcceptingOrders isActive deliveryRadiusKm")
        .sort({ code: 1 })
        .lean(),
      Order.find(orderMatch)
        .select("orderNumber userId status paymentMethod paymentStatus pricing items createdAt outletId")
        .lean(),
      Order.find(prevOrderMatch).select("status pricing").lean(),
      Order.find({ ...allTimeOutletMatch, createdAt: { $gte: todayStart } })
        .select("status pricing")
        .lean(),
      User.countDocuments({ role: "customer" }),
      User.countDocuments({ role: "customer", createdAt: { $gte: rangeStart, $lte: rangeEnd } }),
      User.countDocuments({ role: "customer", createdAt: { $gte: prevStart, $lte: prevEnd } }),
      DeliveryPartner.countDocuments({
        isOnline: true,
        ...(scopedOutletId ? { assignedOutletIds: scopedOutletId } : {}),
      }),
      Notification.countDocuments({ targetRole: "admin", isRead: false }),
      Inventory.countDocuments({
        ...(scopedOutletId ? { outletId: scopedOutletId } : {}),
        stockQty: { $gt: 0 },
        $expr: { $lte: ["$stockQty", "$lowStockThreshold"] },
      }),
      Inventory.countDocuments({
        ...(scopedOutletId ? { outletId: scopedOutletId } : {}),
        stockQty: { $lte: 0 },
      }),
      Product.countDocuments({ isActive: { $ne: false } }),
      Invoice.find({
        issuedAt: { $gte: rangeStart, $lte: rangeEnd },
        ...(scopedOutletId ? { outletId: scopedOutletId } : {}),
      })
        .select("refundedAmount pricing.taxAmount")
        .lean(),
      ShadowfaxShipment.find({
        createdAt: { $gte: rangeStart, $lte: rangeEnd },
        ...(scopedOutletId ? { outletId: scopedOutletId } : {}),
      })
        .select("orderNumber awbNumber status errorMessage environment createdAt updatedAt")
        .lean(),
      Order.aggregate([
        { $match: { ...orderMatch, status: { $nin: ["CANCELLED", "REJECTED"] } } },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$createdAt",
                timezone: "Asia/Kolkata",
              },
            },
            revenue: { $sum: "$pricing.grandTotal" },
            orders: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Order.aggregate([
        { $match: { createdAt: { $gte: rangeStart, $lte: rangeEnd } } },
        {
          $group: {
            _id: "$outletId",
            orders: { $sum: 1 },
            completedOrders: { $sum: { $cond: [{ $eq: ["$status", "DELIVERED"] }, 1, 0] } },
            cancelledOrders: {
              $sum: { $cond: [{ $in: ["$status", ["CANCELLED", "REJECTED"]] }, 1, 0] },
            },
            revenue: {
              $sum: {
                $cond: [
                  { $in: ["$status", ["CANCELLED", "REJECTED"]] },
                  0,
                  "$pricing.grandTotal",
                ],
              },
            },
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
        { $limit: 8 },
      ]),
      Order.aggregate([
        { $match: orderMatch },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Order.aggregate([
        { $match: orderMatch },
        {
          $group: {
            _id: { $hour: { date: "$createdAt", timezone: "Asia/Kolkata" } },
            orders: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Order.find(allTimeOutletMatch)
        .select("orderNumber status pricing.grandTotal paymentStatus createdAt")
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      ShadowfaxShipment.find(allTimeOutletMatch)
        .select("orderNumber awbNumber status environment updatedAt createdAt")
        .sort({ updatedAt: -1 })
        .limit(4)
        .lean(),
      User.find({ role: "customer" })
        .select("name createdAt")
        .sort({ createdAt: -1 })
        .limit(3)
        .lean(),
    ]);

    const refundAmount = invoicesInRange.reduce((s, inv) => s + Number(inv.refundedAmount || 0), 0);
    const taxTotal = invoicesInRange.reduce((s, inv) => s + Number(inv.pricing?.taxAmount || 0), 0);

    const kpis = {
      totalRevenue: 0,
      grossOrderValue: 0,
      netBusinessRevenue: 0,
      totalOrders: ordersInRange.length,
      todayOrders: todayOrders.length,
      newCustomers,
      totalRegisteredCustomers,
      activeCustomers: 0,
      repeatCustomers: 0,
      totalProducts,
      avgOrderValue: 0,
      todaySales: 0,
      pendingOrders: 0,
      preparingOrders: 0,
      outForDelivery: 0,
      deliveredOrders: 0,
      cancelledOrders: 0,
      refundAmount: Math.round(refundAmount * 100) / 100,
      activeRiders,
      onlinePayments: 0,
      codCollections: 0,
      unreadAlerts,
      lowStockCount,
      outOfStockCount,
    };

    const buyerSet = new Set();
    const buyerOrderCounts = new Map();
    const paymentAnalytics = {
      razorpay: 0,
      cod: 0,
      paid: 0,
      pending: 0,
      failed: 0,
      refunded: 0,
    };

    let validCount = 0;
    const dailyMap = new Map();

    for (const o of ordersInRange) {
      const grand = Number(o.pricing?.grandTotal || 0);
      const dayKey = toIstDateKey(o.createdAt);
      const bucket = dailyMap.get(dayKey) || {
        date: dayKey,
        orders: 0,
        validOrders: 0,
        revenue: 0,
        completed: 0,
        pending: 0,
        cancelled: 0,
        buyers: new Set(),
      };
      bucket.orders += 1;

      if (o.paymentStatus === "PAID") paymentAnalytics.paid += 1;
      else if (o.paymentStatus === "FAILED") paymentAnalytics.failed += 1;
      else if (o.paymentStatus === "REFUNDED") paymentAnalytics.refunded += 1;
      else paymentAnalytics.pending += 1;

      if (["CANCELLED", "REJECTED"].includes(o.status)) {
        kpis.cancelledOrders += 1;
        bucket.cancelled += 1;
        dailyMap.set(dayKey, bucket);
        continue;
      }

      validCount += 1;
      kpis.totalRevenue += grand;
      kpis.grossOrderValue += grand;
      bucket.validOrders += 1;
      bucket.revenue += grand;
      if (o.userId) bucket.buyers.add(String(o.userId));
      dailyMap.set(dayKey, bucket);

      if (o.userId) {
        const uid = String(o.userId);
        buyerSet.add(uid);
        buyerOrderCounts.set(uid, (buyerOrderCounts.get(uid) || 0) + 1);
      }

      if (o.paymentMethod === "COD") {
        kpis.codCollections += grand;
        paymentAnalytics.cod += 1;
      } else {
        kpis.onlinePayments += grand;
        paymentAnalytics.razorpay += 1;
      }

      if (["ORDER_PLACED", "PAYMENT_CONFIRMED"].includes(o.status)) {
        kpis.pendingOrders += 1;
        bucket.pending += 1;
      }
      if (["ORDER_ACCEPTED", "PREPARING_FOOD", "FOOD_READY"].includes(o.status)) kpis.preparingOrders += 1;
      if (["RIDER_ASSIGNED", "RIDER_PICKED_UP", "ON_THE_WAY", "NEAR_YOUR_LOCATION"].includes(o.status)) kpis.outForDelivery += 1;
      if (o.status === "DELIVERED") {
        kpis.deliveredOrders += 1;
        bucket.completed += 1;
      }
    }

    kpis.grossOrderValue = Math.round(kpis.grossOrderValue * 100) / 100;
    kpis.totalRevenue = Math.round(kpis.totalRevenue * 100) / 100;
    kpis.netBusinessRevenue = Math.max(0, Math.round((kpis.grossOrderValue - kpis.refundAmount - taxTotal) * 100) / 100);
    kpis.avgOrderValue = validCount > 0 ? Math.round(kpis.totalRevenue / validCount) : 0;
    kpis.activeCustomers = buyerSet.size;
    kpis.repeatCustomers = Array.from(buyerOrderCounts.values()).filter((c) => c >= 2).length;

    for (const o of todayOrders) {
      if (!["CANCELLED", "REJECTED"].includes(o.status)) {
        kpis.todaySales += Number(o.pricing?.grandTotal || 0);
      }
    }
    kpis.todaySales = Math.round(kpis.todaySales * 100) / 100;

    let prevRevenue = 0;
    let prevDelivered = 0;
    let prevCancelled = 0;
    for (const o of prevOrders) {
      if (["CANCELLED", "REJECTED"].includes(o.status)) {
        prevCancelled += 1;
      } else {
        prevRevenue += Number(o.pricing?.grandTotal || 0);
        if (o.status === "DELIVERED") prevDelivered += 1;
      }
    }
    const comparisons = {
      totalOrdersPct: calcPct(kpis.totalOrders, prevOrders.length),
      grossOrderValuePct: calcPct(kpis.grossOrderValue, prevRevenue),
      deliveredPct: calcPct(kpis.deliveredOrders, prevDelivered),
      cancelledPct: calcPct(kpis.cancelledOrders, prevCancelled),
      newCustomersPct: calcPct(newCustomers, prevNewCustomers),
    };

    const outletAggMap = new Map(outletAgg.map((r) => [String(r._id), r]));
    const outletComparison = outlets.map((o) => {
      const hit = outletAggMap.get(String(o._id));
      const validOrders = hit ? Math.max(0, hit.orders - hit.cancelledOrders) : 0;
      const rev = hit ? Math.round(hit.revenue) : 0;
      return {
        outletId: String(o._id),
        name: o.name,
        area: o.area,
        code: o.code,
        isOpen: o.isOpen,
        isActive: o.isActive,
        revenue: rev,
        orders: hit ? hit.orders : 0,
        completedOrders: hit ? hit.completedOrders : 0,
        cancelledOrders: hit ? hit.cancelledOrders : 0,
        avgOrderValue: validOrders > 0 ? Math.round(rev / validOrders) : 0,
      };
    });

    const products = await Product.find({}).select("name categoryId").populate("categoryId", "name").lean();
    const prodCatMap = new Map(products.map((p) => [p.name, p.categoryId?.name || "Other"]));
    const catTotals = new Map();
    for (const o of ordersInRange) {
      if (["CANCELLED", "REJECTED"].includes(o.status)) continue;
      for (const item of o.items || []) {
        const cat = prodCatMap.get(item.name) || "Other";
        const cur = catTotals.get(cat) || { category: cat, orders: 0, revenue: 0 };
        cur.orders += Number(item.quantity || 1);
        cur.revenue += Number(item.lineTotal || 0);
        catTotals.set(cat, cur);
      }
    }
    const ordersByCategory = Array.from(catTotals.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    const shadowfaxAnalytics = {
      total: shipmentsInRange.length,
      booked: shipmentsInRange.filter((s) => s.status === "BOOKED").length,
      failed: shipmentsInRange.filter((s) => s.status === "FAILED").length,
      inTransit: shipmentsInRange.filter((s) => ["PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"].includes(s.status)).length,
      delivered: shipmentsInRange.filter((s) => s.status === "DELIVERED").length,
      cancelled: shipmentsInRange.filter((s) => s.status === "CANCELLED").length,
    };

    const sortedBuckets = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    const sparklines = {
      orders: sortedBuckets.map((b) => ({ date: b.date, value: b.orders })),
      revenue: sortedBuckets.map((b) => ({ date: b.date, value: Math.round(b.revenue * 100) / 100 })),
      avgOrderValue: sortedBuckets.map((b) => ({
        date: b.date,
        value: b.validOrders > 0 ? Math.round(b.revenue / b.validOrders) : 0,
      })),
      completed: sortedBuckets.map((b) => ({ date: b.date, value: b.completed })),
      pending: sortedBuckets.map((b) => ({ date: b.date, value: b.pending })),
      cancelled: sortedBuckets.map((b) => ({ date: b.date, value: b.cancelled })),
      activeCustomers: sortedBuckets.map((b) => ({ date: b.date, value: b.buyers.size })),
    };

    const recentActivity = [
      ...recentOrders.map((o) => ({
        id: `ord-${o._id}`,
        type: "ORDER",
        title: `Order #${o.orderNumber} (${o.status})`,
        subtitle: `₹${Number(o.pricing?.grandTotal || 0).toFixed(2)} • ${o.paymentStatus}`,
        timestamp: o.createdAt,
      })),
      ...recentShipments.map((s) => ({
        id: `sfx-${s._id}`,
        type: "SHADOWFAX",
        title: `Shadowfax ${s.status}${s.awbNumber ? ` • ${s.awbNumber}` : ""}`,
        subtitle: `Order #${s.orderNumber} (${s.environment})`,
        timestamp: s.updatedAt || s.createdAt,
      })),
      ...recentUsers.map((u) => ({
        id: `usr-${u._id}`,
        type: "CUSTOMER",
        title: "New Customer Registered",
        subtitle: u.name || "Customer",
        timestamp: u.createdAt,
      })),
    ]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 10);

    return sendSuccess(res, {
      range,
      scopedOutletId: scopedOutletId ? String(scopedOutletId) : "all",
      kpis,
      comparisons,
      sparklines,
      recentActivity,
      charts: {
        trend: trendAgg,
        outletComparison,
        topProducts: topProductsAgg,
        ordersByCategory,
        statusDistribution: statusAgg,
        peakHours: peakHoursAgg,
        paymentAnalytics,
        shadowfaxAnalytics,
        inventoryAnalytics: {
          totalActiveProducts: totalProducts,
          lowStockCount,
          outOfStockCount,
        },
      },
      outlets,
    });
  } catch (err) {
    next(err);
  }
};

/* ---- 2. GLOBAL SEARCH (8 REAL COLLECTIONS, ZERO SENSITIVE FIELDS) ---- */
const globalSearch = async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim().slice(0, 80);
    if (!q || q.length < 2) {
      return sendSuccess(res, {
        orders: [],
        customers: [],
        products: [],
        categories: [],
        outlets: [],
        coupons: [],
        invoices: [],
        shipments: [],
      });
    }
    // Strictly escape regex metacharacters to prevent ReDoS / injection
    const safe = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(safe, "i");

    const [orders, customers, products, categories, outlets, coupons, invoices, shipments] =
      await Promise.all([
        Order.find({
          $or: [
            { orderNumber: rx },
            { contactPhone: rx },
            { "deliveryAddress.recipientName": rx },
          ],
        })
          .select("orderNumber status pricing.grandTotal deliveryAddress.recipientName contactPhone createdAt")
          .sort({ createdAt: -1 })
          .limit(5)
          .lean(),
        User.find({
          role: "customer",
          $or: [{ name: rx }, { mobile: rx }, { email: rx }],
        })
          .select("name mobile email loyaltyTier")
          .limit(5)
          .lean(),
        Product.find({
          $or: [{ name: rx }, { slug: rx }, { sku: rx }],
        })
          .select("name slug sku price discountPrice isAvailable")
          .limit(5)
          .lean(),
        Category.find({
          $or: [{ name: rx }, { slug: rx }],
        })
          .select("name slug isActive")
          .limit(5)
          .lean(),
        Outlet.find({
          $or: [{ name: rx }, { code: rx }, { area: rx }, { city: rx }, { pincode: rx }],
        })
          .select("name code area city pincode locationVerified")
          .limit(5)
          .lean(),
        Coupon.find({
          $or: [{ code: rx }, { title: rx }],
        })
          .select("code title discountType discountValue isActive")
          .limit(5)
          .lean(),
        Invoice.find({
          $or: [
            { invoiceNumber: rx },
            { orderNumber: rx },
            { "customer.name": rx },
            { "customer.mobile": rx },
          ],
        })
          .select("invoiceNumber orderNumber customer.name pricing.grandTotal paymentStatus")
          .sort({ issuedAt: -1 })
          .limit(5)
          .lean(),
        ShadowfaxShipment.find({
          $or: [{ awbNumber: rx }, { orderNumber: rx }, { clientOrderId: rx }],
        })
          .select("awbNumber orderNumber status environment")
          .sort({ createdAt: -1 })
          .limit(5)
          .lean(),
      ]);

    return sendSuccess(res, {
      orders,
      customers,
      products,
      categories,
      outlets,
      coupons,
      invoices,
      shipments,
    });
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
