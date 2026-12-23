const { Server } = require("socket.io");
const mongoose = require("mongoose");
const { verifyToken } = require("../utils/jwt");
const { env } = require("../config/env");
const { Order, DeliveryPartner, RiderLocation, User } = require("../models/mongo");

let ioInstance = null;

const STAFF_ROLES = ["admin", "super_admin", "outlet_manager", "support_staff"];
const INACTIVE_ORDER_STATUSES = ["DELIVERED", "CANCELLED", "REJECTED", "REFUNDED"];

const canAccessOrder = async (user, orderId) => {
  if (!user?.id || !mongoose.Types.ObjectId.isValid(orderId)) return { ok: false };
  const order = await Order.findById(orderId)
    .select("userId outletId deliveryPartnerId status")
    .lean();
  if (!order) return { ok: false };

  const isStaff = user.is_admin === 1 || STAFF_ROLES.includes(user.role);
  const isOwner = String(order.userId) === String(user.id);

  let isAssignedRider = false;
  if (user.role === "delivery_partner" && order.deliveryPartnerId) {
    const partner = await DeliveryPartner.findOne({ userId: user.id }).select("_id").lean();
    isAssignedRider = Boolean(
      partner && String(order.deliveryPartnerId) === String(partner._id)
    );
  }

  return { ok: isStaff || isOwner || isAssignedRider, order, isAssignedRider, isStaff };
};

const initSocket = (httpServer) => {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.isProd ? env.allowedOrigins : true,
      methods: ["GET", "POST"],
      credentials: true,
    },
    pingTimeout: 30000,
    pingInterval: 25000,
  });

  // Strict JWT verification handshake (loads live user role from MongoDB)
  ioInstance.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, "");

      if (!token) {
        socket.user = null;
        return next();
      }

      const decoded = verifyToken(token);
      if (decoded?.id && mongoose.Types.ObjectId.isValid(decoded.id)) {
        const dbUser = await User.findById(decoded.id)
          .select("role isActive isBlocked managedOutletId")
          .lean();
        if (!dbUser || !dbUser.isActive || dbUser.isBlocked) {
          socket.user = null;
          return next();
        }
        socket.user = {
          id: String(dbUser._id),
          role: dbUser.role,
          is_admin: dbUser.role === "admin" || dbUser.role === "super_admin" ? 1 : 0,
          managedOutletId: dbUser.managedOutletId ? String(dbUser.managedOutletId) : null,
        };
      } else {
        socket.user = decoded;
      }
      return next();
    } catch {
      socket.user = null;
      return next();
    }
  });

  ioInstance.on("connection", (socket) => {
    const user = socket.user;

    if (user?.id) {
      socket.join(`user:${user.id}`);
      if (user.is_admin === 1 || ["admin", "super_admin", "outlet_manager"].includes(user.role)) {
        socket.join("admins");
      }
      if (user.role === "delivery_partner") {
        socket.join(`rider:${user.id}`);
      }
    }

    // Authorized order room subscription
    socket.on("order:subscribe", async (orderId, ack) => {
      try {
        const access = await canAccessOrder(user, orderId);
        if (!access.ok) {
          if (typeof ack === "function") ack({ ok: false, message: "Unauthorized for this order." });
          socket.emit("order:error", { orderId, message: "Unauthorized for this order." });
          return;
        }
        socket.join(`order:${orderId}`);
        if (typeof ack === "function") ack({ ok: true, orderId });
      } catch {
        if (typeof ack === "function") ack({ ok: false, message: "Subscription failed." });
      }
    });

    socket.on("order:unsubscribe", (orderId) => {
      if (!orderId || typeof orderId !== "string") return;
      socket.leave(`order:${orderId}`);
    });

    socket.on("outlet:subscribe", (outletId) => {
      if (!outletId || typeof outletId !== "string") return;
      if (
        user &&
        (user.is_admin === 1 || ["admin", "super_admin", "outlet_manager"].includes(user.role))
      ) {
        socket.join(`outlet:${outletId}`);
      }
    });

    // Live GPS update — ONLY from the authenticated assigned delivery partner on an active order
    socket.on("rider:location", async (payload = {}, ack) => {
      try {
        if (!user || user.role !== "delivery_partner") {
          if (typeof ack === "function") ack({ ok: false, message: "Delivery partner auth required." });
          return;
        }

        const { orderId, latitude, longitude, heading = 0, speedKmh = 0, accuracyMeters = null } = payload;
        const lat = Number(latitude);
        const lng = Number(longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
          if (typeof ack === "function") ack({ ok: false, message: "Invalid GPS coordinates." });
          return;
        }

        const access = await canAccessOrder(user, orderId);
        if (!access.ok || !access.isAssignedRider) {
          if (typeof ack === "function") ack({ ok: false, message: "Not assigned to this order." });
          return;
        }
        if (INACTIVE_ORDER_STATUSES.includes(access.order.status)) {
          if (typeof ack === "function") ack({ ok: false, message: "Order is no longer active." });
          return;
        }

        const partner = await DeliveryPartner.findOne({ userId: user.id }).select("_id isOnline").lean();
        if (!partner || !partner.isOnline) {
          if (typeof ack === "function") ack({ ok: false, message: "Partner is offline." });
          return;
        }

        const saved = await RiderLocation.create({
          deliveryPartnerId: partner._id,
          orderId: access.order._id,
          location: { type: "Point", coordinates: [lng, lat] },
          heading: Number(heading) || 0,
          speedKmh: Number(speedKmh) || 0,
          accuracyMeters: accuracyMeters != null ? Number(accuracyMeters) : null,
          recordedAt: new Date(),
        });

        const livePacket = {
          orderId: String(access.order._id),
          latitude: lat,
          longitude: lng,
          heading: saved.heading,
          speedKmh: saved.speedKmh,
          accuracyMeters: saved.accuracyMeters,
          recordedAt: saved.recordedAt,
        };

        ioInstance.to(`order:${String(access.order._id)}`).emit("order:rider_location", livePacket);
        ioInstance.to("admins").emit("order:rider_location", livePacket);

        if (typeof ack === "function") ack({ ok: true, recordedAt: saved.recordedAt });
      } catch {
        if (typeof ack === "function") ack({ ok: false, message: "Could not save location." });
      }
    });

    socket.on("disconnect", () => {
      // Automatic room cleanup handled by Socket.IO
    });
  });

  return ioInstance;
};

const getIO = () => ioInstance;

module.exports = { initSocket, getIO };
