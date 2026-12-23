const mongoose = require("mongoose");
const {
  Order,
  User,
  Outlet,
  Product,
  Inventory,
  Coupon,
  DeliveryPartner,
  Notification,
  AdminActivity,
  ORDER_STATUSES,
} = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { ALL_ROLES } = require("../middleware/authMiddleware");
const { getIO } = require("../sockets");
const { sendCustomerOrderPush } = require("../services/pushService");

const logAudit = async (req, { action, resourceType, resourceId = null, outletId = null, details = {} }) => {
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
    // Never fail main transaction due to audit write
  }
};

const emitAdminAlert = (payload) => {
  const io = getIO();
  if (io) io.to("admins").emit("admin:alert", payload);
};

const toCsvCell = (val) => {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
};

/* ---- 1. OVERVIEW STATS & REAL ANALYTICS ---- */
const getOverview = async (_req, res, next) => {
  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const [
      totalOrders,
      todayOrders,
      pendingOrders,
      completedOrders,
      cancelledOrders,
      activeCustomers,
      registeredRiders,
      activeOutlets,
      revenueAgg,
      revenueByDay,
      outletPerf,
      paymentBreakdown,
      bestsellingProducts,
      lowStockAlerts,
      recentOrders,
      unreadAlerts,
    ] = await Promise.all([
      Order.countDocuments({}),
      Order.countDocuments({ createdAt: { $gte: todayStart } }),
      Order.countDocuments({
        status: {
          $in: [
            "ORDER_PLACED",
            "PAYMENT_CONFIRMED",
            "ORDER_ACCEPTED",
            "PREPARING_FOOD",
            "FOOD_READY",
            "RIDER_ASSIGNED",
            "RIDER_PICKED_UP",
            "ON_THE_WAY",
            "NEAR_YOUR_LOCATION",
          ],
        },
      }),
      Order.countDocuments({ status: "DELIVERED" }),
      Order.countDocuments({ status: { $in: ["CANCELLED", "REJECTED"] } }),
      User.countDocuments({ role: "customer", isActive: true, isBlocked: false }),
      DeliveryPartner.countDocuments({}),
      Outlet.countDocuments({ isActive: true }),
      Order.aggregate([
        { $match: { status: { $nin: ["CANCELLED", "REJECTED"] } } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: "$pricing.grandTotal" },
            count: { $sum: 1 },
          },
        },
      ]),
      Order.aggregate([
        {
          $match: {
            createdAt: { $gte: sevenDaysAgo },
            status: { $nin: ["CANCELLED", "REJECTED"] },
          },
        },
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
        { $match: { status: { $nin: ["CANCELLED", "REJECTED"] } } },
        {
          $group: {
            _id: "$outletId",
            revenue: { $sum: "$pricing.grandTotal" },
            orders: { $sum: 1 },
          },
        },
        {
          $lookup: {
            from: "outlets",
            localField: "_id",
            foreignField: "_id",
            as: "outlet",
          },
        },
        {
          $project: {
            _id: 1,
            revenue: 1,
            orders: 1,
            area: { $arrayElemAt: ["$outlet.area", 0] },
            code: { $arrayElemAt: ["$outlet.code", 0] },
          },
        },
        { $sort: { revenue: -1 } },
      ]),
      Order.aggregate([
        {
          $group: {
            _id: "$paymentMethod",
            count: { $sum: 1 },
            amount: { $sum: "$pricing.grandTotal" },
          },
        },
      ]),
      Order.aggregate([
        { $match: { status: { $nin: ["CANCELLED", "REJECTED"] } } },
        { $unwind: "$items" },
        {
          $group: {
            _id: "$items.name",
            qtySold: { $sum: "$items.quantity" },
            revenue: { $sum: "$items.lineTotal" },
          },
        },
        { $sort: { qtySold: -1 } },
        { $limit: 5 },
      ]),
      Inventory.find({ $expr: { $lte: ["$stockQty", "$lowStockThreshold"] } })
        .populate("outletId", "area code")
        .populate("productId", "name")
        .limit(15)
        .lean(),
      Order.find({})
        .populate("userId", "name mobile")
        .populate("outletId", "area code")
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
      Notification.countDocuments({ isRead: false, targetRole: { $in: ["admin", "all"] } }),
    ]);

    const totalRevenue = revenueAgg[0]?.totalRevenue || 0;
    const avgOrderValue =
      revenueAgg[0]?.count > 0 ? Math.round(totalRevenue / revenueAgg[0].count) : 0;

    return sendSuccess(res, {
      overview: {
        stats: {
          totalRevenue: Math.round(totalRevenue * 100) / 100,
          totalOrders,
          todayOrders,
          pendingOrders,
          completedOrders,
          cancelledOrders,
          activeCustomers,
          registeredRiders,
          activeOutlets,
          avgOrderValue,
          unreadAlerts,
        },
        revenueByDay,
        outletPerformance: outletPerf,
        paymentBreakdown,
        bestsellingProducts,
        lowStockAlerts,
        recentOrders,
      },
    });
  } catch (err) {
    next(err);
  }
};

/* ---- 2. ORDER MANAGEMENT & CSV EXPORT ---- */
const buildOrderFilter = (query = {}) => {
  const { q, status, paymentMethod, outletId, date } = query;
  const filter = {};
  if (status && status !== "all") filter.status = status;
  if (paymentMethod && paymentMethod !== "all") filter.paymentMethod = paymentMethod;
  if (outletId && mongoose.Types.ObjectId.isValid(outletId)) filter.outletId = outletId;
  if (date) {
    const start = new Date(date);
    if (!Number.isNaN(start.getTime())) {
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      filter.createdAt = { $gte: start, $lt: end };
    }
  }
  if (q && String(q).trim()) {
    const safe = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(safe, "i");
    filter.$or = [{ orderNumber: rx }, { contactPhone: rx }, { "deliveryAddress.recipientName": rx }];
  }
  return filter;
};

const listOrders = async (req, res, next) => {
  try {
    const filter = buildOrderFilter(req.query);
    const orders = await Order.find(filter)
      .populate("userId", "name mobile email")
      .populate("outletId", "name area code")
      .sort({ createdAt: -1 })
      .limit(150)
      .lean();
    return sendSuccess(res, { orders });
  } catch (err) {
    next(err);
  }
};

const exportOrdersCsv = async (req, res, next) => {
  try {
    const filter = buildOrderFilter(req.query);
    const orders = await Order.find(filter)
      .populate("userId", "name mobile")
      .populate("outletId", "area code")
      .sort({ createdAt: -1 })
      .limit(1000)
      .lean();

    const headers = [
      "Order Number",
      "Date",
      "Customer",
      "Phone",
      "Outlet",
      "Status",
      "Payment Method",
      "Payment Status",
      "Subtotal",
      "Discount",
      "Grand Total",
    ];
    const rows = orders.map((o) =>
      [
        o.orderNumber,
        new Date(o.createdAt).toISOString(),
        o.userId?.name || o.deliveryAddress?.recipientName || "",
        o.contactPhone || o.userId?.mobile || "",
        o.outletId?.area || "",
        o.status,
        o.paymentMethod,
        o.paymentStatus,
        o.pricing?.subtotal || 0,
        o.pricing?.discountAmount || 0,
        o.pricing?.grandTotal || 0,
      ]
        .map(toCsvCell)
        .join(",")
    );

    const csv = [headers.map(toCsvCell).join(","), ...rows].join("\n");
    await logAudit(req, {
      action: "EXPORT_ORDERS_CSV",
      resourceType: "Order",
      details: { count: orders.length },
    });

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="rg-biryani-king-orders.csv"');
    return res.status(200).send(csv);
  } catch (err) {
    next(err);
  }
};

const updateOrderStatus = async (req, res, next) => {
  try {
    const { status, reason = "", paymentStatus } = req.body || {};
    if (status && !ORDER_STATUSES.includes(status)) {
      return sendError(res, "Invalid order status.", 400);
    }

    const order = await Order.findById(req.params.id);
    if (!order) return sendError(res, "Order not found.", 404);

    if (status) {
      order.status = status;
      if (["CANCELLED", "REJECTED"].includes(status) && reason) {
        order.cancellationReason = String(reason).slice(0, 250);
      }
      order.statusHistory.push({
        status,
        note: String(reason || `Updated to ${status} by admin`).slice(0, 250),
        updatedBy: req.user.id,
      });
    }

    if (paymentStatus && ["PENDING", "PAID", "FAILED", "REFUNDED"].includes(paymentStatus)) {
      order.paymentStatus = paymentStatus;
    }
    await order.save();

    await logAudit(req, {
      action: "UPDATE_ORDER_STATUS",
      resourceType: "Order",
      resourceId: order._id,
      outletId: order.outletId,
      details: { status, paymentStatus, reason },
    });

    const io = getIO();
    if (io) {
      io.to(`order:${String(order._id)}`).emit("order:status", {
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        status: order.status,
        timestamp: new Date().toISOString(),
      });
      // Synchronize all connected admin dashboards immediately (stops repeating sound alert!)
      io.to("admins").emit("order:acknowledged", {
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        status: order.status,
        acknowledgedBy: req.user.id,
        timestamp: new Date().toISOString(),
      });
    }
    emitAdminAlert({
      type: "ORDER_UPDATED",
      title: `Order #${order.orderNumber}`,
      body: `Status changed to ${order.status}`,
      createdAt: new Date().toISOString(),
    });

    // Send deduplicated customer push + notification history entry
    sendCustomerOrderPush(order, order.status).catch(() => {});

    return sendSuccess(res, { order }, "Order updated.");
  } catch (err) {
    next(err);
  }
};

/* ---- 3. OUTLET CRUD ---- */
const listOutlets = async (_req, res, next) => {
  try {
    const outlets = await Outlet.find({})
      .populate("managerId", "name mobile email")
      .sort({ code: 1 })
      .lean();
    return sendSuccess(res, { outlets });
  } catch (err) {
    next(err);
  }
};

const createOutlet = async (req, res, next) => {
  try {
    const {
      name,
      code,
      area,
      addressLine,
      city = "Raipur",
      pincode,
      phone = "",
      email = "",
      latitude,
      longitude,
      deliveryRadiusKm = 8,
      openingTime = "10:00",
      closingTime = "23:00",
    } = req.body || {};

    if (!name || !code || !area || !addressLine || !pincode) {
      return sendError(res, "Name, code, area, addressLine and pincode are required.", 400);
    }

    const slug = String(area)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

    const outlet = await Outlet.create({
      name: String(name).trim(),
      code: String(code).trim().toUpperCase(),
      slug: `${slug}-${Date.now().toString().slice(-3)}`,
      area: String(area).trim(),
      addressLine: String(addressLine).trim(),
      city: String(city).trim(),
      pincode: String(pincode).trim(),
      phone,
      email,
      location: {
        type: "Point",
        coordinates: [Number(longitude) || 81.65, Number(latitude) || 21.25],
      },
      deliveryRadiusKm: Number(deliveryRadiusKm) || 8,
      openingTime,
      closingTime,
    });

    await logAudit(req, {
      action: "CREATE_OUTLET",
      resourceType: "Outlet",
      resourceId: outlet._id,
      outletId: outlet._id,
      details: { code: outlet.code, area: outlet.area },
    });

    return sendSuccess(res, { outlet }, "Outlet created.", 201);
  } catch (err) {
    next(err);
  }
};

const updateOutlet = async (req, res, next) => {
  try {
    const allowed = [
      "name",
      "phone",
      "email",
      "addressLine",
      "area",
      "city",
      "state",
      "pincode",
      "mapsUrl",
      "managerName",
      "managerPhone",
      "deliveryRadiusKm",
      "openingTime",
      "closingTime",
      "isOpen",
      "isAcceptingOrders",
      "isActive",
      "locationVerified",
      "managerId",
    ];
    const updates = {};
    allowed.forEach((k) => {
      if (req.body?.[k] !== undefined) updates[k] = req.body[k];
    });
    let serviceAreaWarning = null;
    if (req.body?.latitude !== undefined && req.body?.longitude !== undefined) {
      const lat = Number(req.body.latitude);
      const lng = Number(req.body.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        return sendError(res, "Invalid latitude or longitude coordinates.", 400);
      }
      updates.location = {
        type: "Point",
        coordinates: [lng, lat],
      };
      // Validate against Indore service area bounding box
      const inIndoreBox = lat >= 22.55 && lat <= 22.90 && lng >= 75.65 && lng <= 76.05;
      if (!inIndoreBox) {
        serviceAreaWarning =
          "Warning: Coordinates are outside the Indore service area (lat 22.55–22.90, lng 75.65–76.05). Marked as NEEDS_VERIFICATION.";
        updates.locationVerified = false;
        updates.locationStatus = "NEEDS_VERIFICATION";
      } else {
        updates.locationStatus = updates.locationVerified === false ? "NEEDS_VERIFICATION" : "VERIFIED";
        if (req.body?.locationVerified === undefined) updates.locationVerified = true;
      }
    } else if (req.body?.locationVerified !== undefined) {
      updates.locationStatus = req.body.locationVerified ? "VERIFIED" : "NEEDS_VERIFICATION";
    }

    const outlet = await Outlet.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );
    if (!outlet) return sendError(res, "Outlet not found.", 404);

    await logAudit(req, {
      action: "UPDATE_OUTLET",
      resourceType: "Outlet",
      resourceId: outlet._id,
      outletId: outlet._id,
      details: updates,
    });

    if (typeof updates.isOpen === "boolean") {
      emitAdminAlert({
        type: "OUTLET_STATUS",
        title: `Outlet ${outlet.code}`,
        body: `${outlet.area} is now ${outlet.isOpen ? "OPEN" : "CLOSED"}.`,
        createdAt: new Date().toISOString(),
      });
    }

    return sendSuccess(
      res,
      { outlet, warning: serviceAreaWarning },
      serviceAreaWarning || "Outlet updated."
    );
  } catch (err) {
    next(err);
  }
};

/* ---- 4. USERS & SENSITIVE ROLE MANAGEMENT (SUPER ADMIN ONLY FOR ROLES) ---- */
const listUsers = async (req, res, next) => {
  try {
    const { q = "", role = "all" } = req.query;
    const filter = {};
    if (role && role !== "all") filter.role = role;
    if (String(q).trim()) {
      const safe = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const rx = new RegExp(safe, "i");
      filter.$or = [{ name: rx }, { mobile: rx }, { email: rx }];
    }

    const users = await User.find(filter)
      .select("-passwordHash")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, { users });
  } catch (err) {
    next(err);
  }
};

const updateUserStatus = async (req, res, next) => {
  try {
    const { isActive, isBlocked } = req.body || {};
    const updates = {};
    if (typeof isActive === "boolean") updates.isActive = isActive;
    if (typeof isBlocked === "boolean") updates.isBlocked = isBlocked;

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: "after" }
    ).select("-passwordHash");
    if (!user) return sendError(res, "User not found.", 404);

    await logAudit(req, {
      action: "UPDATE_USER_STATUS",
      resourceType: "User",
      resourceId: user._id,
      details: updates,
    });
    return sendSuccess(res, { user }, "User status updated.");
  } catch (err) {
    next(err);
  }
};

const updateUserRole = async (req, res, next) => {
  try {
    const { role, managedOutletId = null } = req.body || {};
    if (!ALL_ROLES.includes(role)) {
      return sendError(res, "Invalid role.", 400);
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: { role, managedOutletId: managedOutletId || null } },
      { returnDocument: "after" }
    ).select("-passwordHash");
    if (!user) return sendError(res, "User not found.", 404);

    await logAudit(req, {
      action: "UPDATE_USER_ROLE",
      resourceType: "User",
      resourceId: user._id,
      details: { newRole: role, managedOutletId },
    });
    return sendSuccess(res, { user }, `Role updated to ${role}.`);
  } catch (err) {
    next(err);
  }
};

/* ---- 5. COUPONS CRUD ---- */
const listCoupons = async (_req, res, next) => {
  try {
    const coupons = await Coupon.find({}).sort({ createdAt: -1 }).lean();
    return sendSuccess(res, { coupons });
  } catch (err) {
    next(err);
  }
};

const createCoupon = async (req, res, next) => {
  try {
    const {
      code,
      title,
      description = "",
      discountType = "PERCENTAGE",
      discountValue,
      maxDiscountAmount = null,
      minCartValue = 0,
      usageLimit = null,
      expiresAt,
      isActive = true,
    } = req.body || {};

    if (!code || !title || !discountValue || !expiresAt) {
      return sendError(res, "Code, title, discountValue and expiresAt are required.", 400);
    }

    const coupon = await Coupon.create({
      code: String(code).trim().toUpperCase(),
      title: String(title).trim(),
      description,
      discountType,
      discountValue: Number(discountValue),
      maxDiscountAmount: maxDiscountAmount !== null && maxDiscountAmount !== "" ? Number(maxDiscountAmount) : null,
      minCartValue: Number(minCartValue) || 0,
      usageLimit: usageLimit !== null && usageLimit !== "" ? Number(usageLimit) : null,
      expiresAt: new Date(expiresAt),
      isActive: Boolean(isActive),
    });

    await logAudit(req, {
      action: "CREATE_COUPON",
      resourceType: "Coupon",
      resourceId: coupon._id,
      details: { code: coupon.code },
    });
    return sendSuccess(res, { coupon }, "Coupon created.", 201);
  } catch (err) {
    next(err);
  }
};

const updateCoupon = async (req, res, next) => {
  try {
    const allowed = [
      "title",
      "description",
      "discountType",
      "discountValue",
      "maxDiscountAmount",
      "minCartValue",
      "usageLimit",
      "expiresAt",
      "isActive",
    ];
    const updates = {};
    allowed.forEach((k) => {
      if (req.body?.[k] !== undefined) updates[k] = req.body[k];
    });
    const coupon = await Coupon.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );
    if (!coupon) return sendError(res, "Coupon not found.", 404);
    await logAudit(req, {
      action: "UPDATE_COUPON",
      resourceType: "Coupon",
      resourceId: coupon._id,
      details: updates,
    });
    return sendSuccess(res, { coupon }, "Coupon updated.");
  } catch (err) {
    next(err);
  }
};

const deleteCoupon = async (req, res, next) => {
  try {
    const deleted = await Coupon.findByIdAndDelete(req.params.id);
    if (!deleted) return sendError(res, "Coupon not found.", 404);
    await logAudit(req, {
      action: "DELETE_COUPON",
      resourceType: "Coupon",
      resourceId: req.params.id,
      details: { code: deleted.code },
    });
    return sendSuccess(res, {}, "Coupon deleted.");
  } catch (err) {
    next(err);
  }
};

/* ---- 6. AUDIT LOGS & ALERTS ---- */
const getAuditLogs = async (_req, res, next) => {
  try {
    const logs = await AdminActivity.find({})
      .populate("actorId", "name mobile role")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, { logs });
  } catch (err) {
    next(err);
  }
};

const getAdminAlerts = async (_req, res, next) => {
  try {
    const alerts = await Notification.find({
      targetRole: { $in: ["admin", "all"] },
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return sendSuccess(res, { alerts });
  } catch (err) {
    next(err);
  }
};

const markAlertsRead = async (_req, res, next) => {
  try {
    await Notification.updateMany(
      { targetRole: { $in: ["admin", "all"] }, isRead: false },
      { $set: { isRead: true } }
    );
    return sendSuccess(res, {}, "Alerts marked as read.");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getOverview,
  listOrders,
  exportOrdersCsv,
  updateOrderStatus,
  listOutlets,
  createOutlet,
  updateOutlet,
  listUsers,
  updateUserStatus,
  updateUserRole,
  listCoupons,
  createCoupon,
  updateCoupon,
  deleteCoupon,
  getAuditLogs,
  getAdminAlerts,
  markAlertsRead,
};
