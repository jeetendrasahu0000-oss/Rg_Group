const crypto = require("crypto");
const mongoose = require("mongoose");
const {
  Order,
  DeliveryPartner,
  DeliveryAssignment,
  RiderLocation,
  Notification,
  User,
} = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { getIO } = require("../sockets");

const DELIVERY_OTP_MAX_ATTEMPTS = 5;
const DELIVERY_OTP_TTL_MS = 6 * 60 * 60 * 1000;

const hashDeliveryOtp = (otp, orderId) =>
  crypto
    .createHmac("sha256", process.env.JWT_SECRET || "rg-delivery-otp")
    .update(`${String(orderId)}:${String(otp).trim()}`)
    .digest("hex");

const timingSafeMatch = (a, b) => {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
};

const issueDeliveryOtpForOrder = async (order) => {
  const code = String(crypto.randomInt(1000, 9999));
  order.deliveryOtp = {
    codeHash: hashDeliveryOtp(code, order._id),
    attempts: 0,
    expiresAt: new Date(Date.now() + DELIVERY_OTP_TTL_MS),
    verifiedAt: null,
    verifiedByPartnerId: null,
  };
  await order.save();

  // Send strictly to the authenticated customer's private channel (NEVER to rider or order room)
  await notifyUserAndEmit({
    userId: order.userId,
    orderId: order._id,
    type: "DELIVERY_OTP",
    title: `Delivery OTP for #${order.orderNumber}`,
    body: `Share OTP ${code} with your delivery partner ONLY when receiving your order.`,
    targetRole: "customer",
    meta: { orderNumber: order.orderNumber },
  });
  return true;
};

const RIDER_ALLOWED_TRANSITIONS = {
  RIDER_ASSIGNED: ["RIDER_PICKED_UP"],
  RIDER_PICKED_UP: ["ON_THE_WAY"],
  ON_THE_WAY: ["NEAR_YOUR_LOCATION", "DELIVERED"],
  NEAR_YOUR_LOCATION: ["DELIVERED"],
};

const STATUS_MESSAGES = {
  ORDER_PLACED: "Your royal order has been placed!",
  PAYMENT_CONFIRMED: "Payment confirmed! Sending order to kitchen.",
  ORDER_ACCEPTED: "Our kitchen has confirmed your order.",
  PREPARING_FOOD: "Your pure veg handi is being freshly prepared.",
  FOOD_READY: "Food is packed and ready for pickup!",
  RIDER_ASSIGNED: "A delivery partner has been assigned to your order.",
  RIDER_PICKED_UP: "Your delivery partner picked up your order.",
  ON_THE_WAY: "Your order is on the way!",
  NEAR_YOUR_LOCATION: "Your delivery partner is arriving soon!",
  DELIVERED: "Order delivered! Enjoy your royal Pure Veg feast.",
};

const ensurePartnerProfile = async (userId) => {
  let partner = await DeliveryPartner.findOne({ userId });
  if (!partner) {
    partner = await DeliveryPartner.create({
      userId,
      approvalStatus: "APPROVED",
      isOnline: false,
      isAvailable: false,
    });
  }
  return partner;
};

const notifyUserAndEmit = async ({ userId, orderId, type, title, body, targetRole = "customer", meta = {} }) => {
  try {
    const doc = await Notification.create({
      userId: userId || null,
      orderId: orderId || null,
      targetRole,
      type,
      title,
      body,
      meta,
    });

    const io = getIO();
    if (io) {
      if (userId) io.to(`user:${String(userId)}`).emit("notification:new", doc);
      if (orderId) io.to(`order:${String(orderId)}`).emit("notification:new", doc);
    }
    return doc;
  } catch {
    return null;
  }
};

/* ---- 1. RIDER PROFILE & EARNINGS ---- */
const getRiderProfile = async (req, res, next) => {
  try {
    const partner = await ensurePartnerProfile(req.user.id);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todayCompleted = await DeliveryAssignment.find({
      deliveryPartnerId: partner._id,
      status: "COMPLETED",
      updatedAt: { $gte: todayStart },
    }).lean();

    const dailyEarnings = todayCompleted.reduce((s, a) => s + (a.earningInr || 40), 0);

    return sendSuccess(res, {
      partner,
      stats: {
        dailyCompleted: todayCompleted.length,
        dailyEarnings,
        totalDeliveries: partner.totalDeliveries,
        totalEarnings: partner.totalEarnings,
      },
    });
  } catch (err) {
    next(err);
  }
};

const toggleAvailability = async (req, res, next) => {
  try {
    const partner = await ensurePartnerProfile(req.user.id);
    const isOnline =
      typeof req.body?.isOnline === "boolean" ? req.body.isOnline : !partner.isOnline;

    partner.isOnline = isOnline;
    partner.isAvailable = isOnline && !partner.activeOrderId;
    await partner.save();

    return sendSuccess(res, { partner }, isOnline ? "You are now Online." : "You are now Offline.");
  } catch (err) {
    next(err);
  }
};

/* ---- 2. RIDER ASSIGNMENTS ---- */
const getRiderAssignments = async (req, res, next) => {
  try {
    const partner = await ensurePartnerProfile(req.user.id);
    const assignments = await DeliveryAssignment.find({
      deliveryPartnerId: partner._id,
    })
      .populate({
        path: "orderId",
        select:
          "orderNumber status pricing deliveryAddress deliveryInstructions contactPhone items paymentMethod paymentStatus outletId createdAt",
        populate: { path: "outletId", select: "name area addressLine phone location" },
      })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    return sendSuccess(res, { assignments });
  } catch (err) {
    next(err);
  }
};

const respondToAssignment = async (req, res, next) => {
  try {
    const { action, reason = "" } = req.body || {};
    if (!["ACCEPT", "REJECT"].includes(action)) {
      return sendError(res, "Action must be ACCEPT or REJECT.", 400);
    }

    const partner = await ensurePartnerProfile(req.user.id);
    const assignment = await DeliveryAssignment.findOne({
      _id: req.params.id,
      deliveryPartnerId: partner._id,
      status: "PENDING",
    });
    if (!assignment) {
      return sendError(res, "Pending assignment not found.", 404);
    }

    if (action === "REJECT") {
      assignment.status = "REJECTED";
      assignment.rejectionReason = String(reason || "Rider unavailable").slice(0, 200);
      assignment.respondedAt = new Date();
      await assignment.save();
      return sendSuccess(res, { assignment }, "Assignment rejected.");
    }

    // Atomic guard: prevent multiple riders from accepting the same order
    const claimedOrder = await Order.findOneAndUpdate(
      {
        _id: assignment.orderId,
        $or: [{ deliveryPartnerId: null }, { deliveryPartnerId: partner._id }],
      },
      {
        $set: {
          deliveryPartnerId: partner._id,
          status: "RIDER_ASSIGNED",
        },
        $push: {
          statusHistory: {
            status: "RIDER_ASSIGNED",
            note: `Assigned to ${req.user.name || "Delivery Partner"}.`,
            updatedBy: req.user.id,
          },
        },
      },
      { returnDocument: "after" }
    );

    if (!claimedOrder) {
      assignment.status = "CANCELLED";
      await assignment.save();
      return sendError(res, "This order has already been accepted by another partner.", 409);
    }

    assignment.status = "ACCEPTED";
    assignment.respondedAt = new Date();
    await assignment.save();

    // Cancel any other pending offers for this same order
    await DeliveryAssignment.updateMany(
      { orderId: claimedOrder._id, _id: { $ne: assignment._id }, status: "PENDING" },
      { $set: { status: "CANCELLED" } }
    );

    partner.activeOrderId = claimedOrder._id;
    partner.isAvailable = false;
    await partner.save();

    const io = getIO();
    if (io) {
      io.to(`order:${String(claimedOrder._id)}`).emit("order:status", {
        orderId: String(claimedOrder._id),
        orderNumber: claimedOrder.orderNumber,
        status: "RIDER_ASSIGNED",
        rider: { name: req.user.name || "Delivery Partner", mobile: req.user.mobile || null },
        timestamp: new Date().toISOString(),
      });
    }

    await notifyUserAndEmit({
      userId: claimedOrder.userId,
      orderId: claimedOrder._id,
      type: "RIDER_ASSIGNED",
      title: "Delivery Partner Assigned",
      body: `${req.user.name || "A rider"} is assigned to order #${claimedOrder.orderNumber}.`,
    });

    return sendSuccess(res, { assignment, order: claimedOrder }, "Assignment accepted!");
  } catch (err) {
    next(err);
  }
};

/* ---- 3. RIDER ORDER STATUS UPDATE (WITH SECURE DELIVERY OTP ON DELIVERED) ---- */
const updateDeliveryStatus = async (req, res, next) => {
  try {
    const { status, note = "", deliveryOtp = "" } = req.body || {};
    const partner = await ensurePartnerProfile(req.user.id);
    const order = await Order.findOne({
      _id: req.params.orderId,
      deliveryPartnerId: partner._id,
    }).select("+deliveryOtp.codeHash");

    if (!order) {
      return sendError(res, "Assigned order not found.", 404);
    }

    const allowedNext = RIDER_ALLOWED_TRANSITIONS[order.status] || [];
    if (!allowedNext.includes(status)) {
      return sendError(
        res,
        `Cannot transition order from ${order.status} to ${status}.`,
        400
      );
    }

    // Strict Delivery OTP verification before marking DELIVERED
    if (status === "DELIVERED") {
      if (!order.deliveryOtp?.codeHash) {
        return sendError(res, "Delivery OTP has not been issued for this order yet. Ask customer or Admin.", 400);
      }
      if (order.deliveryOtp.verifiedAt) {
        return sendError(res, "Delivery OTP has already been used.", 409);
      }
      if ((order.deliveryOtp.attempts || 0) >= DELIVERY_OTP_MAX_ATTEMPTS) {
        return sendError(res, "Maximum Delivery OTP attempts reached. Contact Central Admin.", 429);
      }
      if (order.deliveryOtp.expiresAt && new Date(order.deliveryOtp.expiresAt) < new Date()) {
        return sendError(res, "Delivery OTP expired. Ask customer to regenerate OTP.", 400);
      }
      const cleanOtp = String(deliveryOtp || "").trim();
      if (!/^\d{4}$/.test(cleanOtp)) {
        return sendError(res, "Valid 4-digit customer Delivery OTP is required.", 400);
      }
      const candidateHash = hashDeliveryOtp(cleanOtp, order._id);
      if (!timingSafeMatch(candidateHash, order.deliveryOtp.codeHash)) {
        order.deliveryOtp.attempts = (order.deliveryOtp.attempts || 0) + 1;
        await order.save();
        return sendError(
          res,
          `Invalid Delivery OTP. ${Math.max(0, DELIVERY_OTP_MAX_ATTEMPTS - order.deliveryOtp.attempts)} attempt(s) remaining.`,
          400
        );
      }
      order.deliveryOtp.verifiedAt = new Date();
      order.deliveryOtp.verifiedByPartnerId = partner._id;
    }

    order.status = status;
    order.statusHistory.push({
      status,
      note: String(note || STATUS_MESSAGES[status] || status).slice(0, 250),
      updatedBy: req.user.id,
    });
    if (status === "DELIVERED" && order.paymentMethod === "COD") {
      order.paymentStatus = "PAID";
    }
    await order.save();

    // Auto-issue secure Delivery OTP strictly to customer once food is picked up
    if (status === "RIDER_PICKED_UP" && !order.deliveryOtp?.codeHash) {
      await issueDeliveryOtpForOrder(order);
    }

    // Never leak OTP hash in response
    const safeOrder = order.toObject();
    if (safeOrder.deliveryOtp) delete safeOrder.deliveryOtp.codeHash;

    if (status === "DELIVERED") {
      const assignment = await DeliveryAssignment.findOneAndUpdate(
        { orderId: order._id, deliveryPartnerId: partner._id },
        { $set: { status: "COMPLETED" } },
        { returnDocument: "after" }
      );
      const earning = assignment?.earningInr || 40;
      partner.activeOrderId = null;
      partner.isAvailable = partner.isOnline;
      partner.totalDeliveries += 1;
      partner.totalEarnings += earning;
      await partner.save();
    }

    const io = getIO();
    if (io) {
      io.to(`order:${String(order._id)}`).emit("order:status", {
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        status: order.status,
        timestamp: new Date().toISOString(),
      });
      io.to("admins").emit("order:status", {
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        status: order.status,
      });
    }

    await notifyUserAndEmit({
      userId: order.userId,
      orderId: order._id,
      type: status,
      title: `Order #${order.orderNumber}`,
      body: STATUS_MESSAGES[status] || `Status updated to ${status}`,
    });

    return sendSuccess(res, { order: safeOrder }, "Delivery status updated.");
  } catch (err) {
    next(err);
  }
};

/* ---- 4. REST GPS FALLBACK (SAME STRICT GUARDS AS SOCKET) ---- */
const postRiderLocation = async (req, res, next) => {
  try {
    const { latitude, longitude, heading = 0, speedKmh = 0, accuracyMeters = null } = req.body || {};
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return sendError(res, "Valid latitude and longitude are required.", 400);
    }

    const partner = await ensurePartnerProfile(req.user.id);
    const order = await Order.findOne({
      _id: req.params.orderId,
      deliveryPartnerId: partner._id,
    }).select("status _id");

    if (!order) return sendError(res, "Assigned order not found.", 404);
    if (["DELIVERED", "CANCELLED", "REJECTED", "REFUNDED"].includes(order.status)) {
      return sendError(res, "Location sharing is stopped for completed orders.", 400);
    }

    const saved = await RiderLocation.create({
      deliveryPartnerId: partner._id,
      orderId: order._id,
      location: { type: "Point", coordinates: [lng, lat] },
      heading: Number(heading) || 0,
      speedKmh: Number(speedKmh) || 0,
      accuracyMeters: accuracyMeters != null ? Number(accuracyMeters) : null,
      recordedAt: new Date(),
    });

    const io = getIO();
    const packet = {
      orderId: String(order._id),
      latitude: lat,
      longitude: lng,
      heading: saved.heading,
      speedKmh: saved.speedKmh,
      accuracyMeters: saved.accuracyMeters,
      recordedAt: saved.recordedAt,
    };
    if (io) {
      io.to(`order:${String(order._id)}`).emit("order:rider_location", packet);
      io.to("admins").emit("order:rider_location", packet);
    }

    return sendSuccess(res, { location: packet }, "Location updated.");
  } catch (err) {
    next(err);
  }
};

/* ---- 5. AUTHORIZED LIVE TRACKING SNAPSHOT ---- */
const getOrderTracking = async (req, res, next) => {
  try {
    const key = req.params.orderId;
    const filter = mongoose.Types.ObjectId.isValid(key)
      ? { $or: [{ _id: key }, { orderNumber: key.toUpperCase() }] }
      : { orderNumber: String(key).toUpperCase() };

    const order = await Order.findOne(filter)
      .populate("outletId", "name area code addressLine phone location")
      .populate({
        path: "deliveryPartnerId",
        populate: { path: "userId", select: "name mobile profilePhoto" },
      })
      .lean();

    if (!order) return sendError(res, "Order not found.", 404);

    const isStaff = ["admin", "super_admin", "outlet_manager", "support_staff"].includes(
      req.user.role
    );
    const isOwner = String(order.userId) === String(req.user.id);
    const isAssignedRider = Boolean(
      order.deliveryPartnerId?.userId &&
        String(order.deliveryPartnerId.userId._id) === String(req.user.id)
    );

    if (!isStaff && !isOwner && !isAssignedRider) {
      return sendError(res, "Access denied to this order tracking.", 403);
    }

    const [latestLocation, notifications] = await Promise.all([
      RiderLocation.findOne({ orderId: order._id })
        .sort({ recordedAt: -1 })
        .lean(),
      Notification.find({ orderId: order._id })
        .sort({ createdAt: -1 })
        .limit(15)
        .lean(),
    ]);

    const riderInfo = order.deliveryPartnerId?.userId
      ? {
          name: order.deliveryPartnerId.userId.name || "Delivery Partner",
          mobile: order.deliveryPartnerId.userId.mobile || null,
          profilePhoto: order.deliveryPartnerId.userId.profilePhoto || null,
          vehicleType: order.deliveryPartnerId.vehicleType || "BIKE",
          vehicleNumber: order.deliveryPartnerId.vehicleNumber || "",
          rating: order.deliveryPartnerId.rating || 4.8,
        }
      : null;

    return sendSuccess(res, {
      tracking: {
        orderId: order._id,
        orderNumber: order.orderNumber,
        status: order.status,
        statusHistory: order.statusHistory || [],
        estimatedArrivalAt: order.estimatedArrivalAt,
        outlet: order.outletId,
        deliveryAddress: order.deliveryAddress,
        items: order.items,
        pricing: order.pricing,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        rider: riderInfo,
        latestLocation: latestLocation
          ? {
              latitude: latestLocation.location.coordinates[1],
              longitude: latestLocation.location.coordinates[0],
              heading: latestLocation.heading,
              speedKmh: latestLocation.speedKmh,
              accuracyMeters: latestLocation.accuracyMeters,
              recordedAt: latestLocation.recordedAt,
            }
          : null,
        notifications,
      },
    });
  } catch (err) {
    next(err);
  }
};

/* ---- 6. ADMIN: LIST PARTNERS & ASSIGN ORDER ---- */
const adminListPartners = async (_req, res, next) => {
  try {
    const partners = await DeliveryPartner.find({})
      .populate("userId", "name mobile email profilePhoto")
      .sort({ isOnline: -1, isAvailable: -1 })
      .lean();
    return sendSuccess(res, { partners });
  } catch (err) {
    next(err);
  }
};

const adminAssignOrder = async (req, res, next) => {
  try {
    const { orderId, deliveryPartnerId, distanceKm = 2.5 } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return sendError(res, "Valid orderId required.", 400);
    }

    const order = await Order.findById(orderId);
    if (!order) return sendError(res, "Order not found.", 404);

    let partner = null;
    if (deliveryPartnerId && mongoose.Types.ObjectId.isValid(deliveryPartnerId)) {
      partner = await DeliveryPartner.findById(deliveryPartnerId);
    } else {
      partner = await DeliveryPartner.findOne({
        approvalStatus: "APPROVED",
        isOnline: true,
        isAvailable: true,
      }).sort({ totalDeliveries: 1 });
    }

    if (!partner) {
      return sendError(res, "No available online delivery partner found.", 404);
    }

    const earningInr = Math.round(40 + Math.max(0, Number(distanceKm) || 2.5) * 6);
    const assignment = await DeliveryAssignment.create({
      orderId: order._id,
      deliveryPartnerId: partner._id,
      outletId: order.outletId,
      status: "PENDING",
      distanceKm: Number(distanceKm) || 2.5,
      earningInr,
      assignedBy: req.user.id,
    });

    await notifyUserAndEmit({
      userId: partner.userId,
      orderId: order._id,
      targetRole: "delivery_partner",
      type: "NEW_ASSIGNMENT",
      title: `New Delivery #${order.orderNumber}`,
      body: `Earn ₹${earningInr} • Tap to accept or reject.`,
      meta: { assignmentId: String(assignment._id) },
    });

    return sendSuccess(res, { assignment }, "Delivery assignment sent to partner.", 201);
  } catch (err) {
    next(err);
  }
};

/* ---- 7. NOTIFICATIONS ---- */
const getMyNotifications = async (req, res, next) => {
  try {
    const notifications = await Notification.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    return sendSuccess(res, { notifications });
  } catch (err) {
    next(err);
  }
};

const markNotificationsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      { userId: req.user.id, isRead: false },
      { $set: { isRead: true } }
    );
    return sendSuccess(res, {}, "Notifications marked as read.");
  } catch (err) {
    next(err);
  }
};

const regenerateDeliveryOtp = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.orderId);
    if (!order) return sendError(res, "Order not found.", 404);
    const isAdmin = ["admin", "super_admin", "outlet_manager"].includes(req.user.role);
    const isOwner = String(order.userId) === String(req.user.id);
    if (!isAdmin && !isOwner) {
      return sendError(res, "Unauthorized.", 403);
    }
    if (order.status === "DELIVERED" || order.status === "CANCELLED") {
      return sendError(res, "Cannot issue Delivery OTP for closed order.", 400);
    }
    await issueDeliveryOtpForOrder(order);
    return sendSuccess(res, {}, "Fresh Delivery OTP sent to customer notifications.");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getRiderProfile,
  toggleAvailability,
  getRiderAssignments,
  respondToAssignment,
  updateDeliveryStatus,
  regenerateDeliveryOtp,
  postRiderLocation,
  getOrderTracking,
  adminListPartners,
  adminAssignOrder,
  getMyNotifications,
  markNotificationsRead,
};
