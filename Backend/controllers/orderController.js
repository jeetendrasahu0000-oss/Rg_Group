const crypto = require("crypto");
const axios = require("axios");
const mongoose = require("mongoose");
const { Cart, Order, Payment, Address, Inventory, Coupon, User, NotificationActionToken, ORDER_STATUSES } = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { resolveEligibleOutlet, calculateCartPricing } = require("../services/checkoutService");
const { getIO } = require("../sockets");
const { validateIndianPincode } = require("../services/routingService");
const { isOutletOpenNowIST } = require("../utils/outletHours");
const { env } = require("../config/env");
const { ensureInvoiceForOrder } = require("../services/invoiceService");
const { sendAdminNewOrderEmail } = require("../services/web3formsService");
const { sendNewOrderPush, sendCustomerOrderPush } = require("../services/pushService");

const generateOrderNumber = () => {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(
    d.getDate()
  ).padStart(2, "0")}`;
  const rand = crypto.randomInt(1000, 9999);
  return `RGBK-${ymd}-${rand}`;
};

const hasRazorpayKeys = () => Boolean(env.razorpayKeyId && env.razorpayKeySecret);

const createRazorpayOrder = async ({ amountInr, receipt }) => {
  const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64");
  const { data } = await axios.post(
    "https://api.razorpay.com/v1/orders",
    {
      amount: Math.round(amountInr * 100), // paise
      currency: "INR",
      receipt,
      payment_capture: 1,
    },
    {
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      timeout: 15000,
    }
  );
  return data;
};

const emitOrderEvent = (event, payload, order) => {
  const io = getIO();
  if (!io) return;
  io.to("admins").emit(event, payload);
  if (order?.outletId) {
    io.to(`outlet:${String(order.outletId)}`).emit(event, payload);
  }
  if (order?.userId) {
    io.to(`user:${String(order.userId)}`).emit(event, payload);
  }
  if (order?._id) {
    io.to(`order:${String(order._id)}`).emit(event, payload);
  }
};

/* ---- 1. LIVE CHECKOUT QUOTE ---- */
const getCheckoutQuote = async (req, res, next) => {
  try {
    const { addressId, couponCode } = req.body || {};
    const cart = await Cart.findOne({ userId: req.user.id }).lean();
    if (!cart || !cart.items?.length) {
      return sendError(res, "Your cart is empty.", 400);
    }

    let lat = NaN;
    let lng = NaN;
    if (addressId && mongoose.Types.ObjectId.isValid(addressId)) {
      const addr = await Address.findOne({ _id: addressId, userId: req.user.id }).lean();
      if (addr?.location?.coordinates?.length === 2) {
        [lng, lat] = addr.location.coordinates;
      }
    }

    const outlet = await resolveEligibleOutlet(lat, lng);
    const computed = await calculateCartPricing({
      rawItems: cart.items,
      outlet,
      couponCode: couponCode ?? cart.couponCode,
      userId: req.user.id,
    });

    return sendSuccess(res, {
      quote: {
        ...computed,
        routedOutlet: outlet
          ? {
              id: outlet._id,
              name: outlet.name,
              area: outlet.area,
              code: outlet.code,
              distanceKm: outlet.distanceKm,
              withinRadius: outlet.withinRadius,
              etaMins: Math.round((outlet.avgPrepTimeMins || 22) + (outlet.distanceKm || 2) * 3),
            }
          : null,
        razorpayAvailable: hasRazorpayKeys(),
      },
    });
  } catch (err) {
    next(err);
  }
};

/* ---- 2. PLACE ORDER (COD OR RAZORPAY TEST MODE) ---- */
const createOrder = async (req, res, next) => {
  try {
    const {
      addressId,
      paymentMethod = "COD",
      couponCode,
      deliveryInstructions = "",
      contactPhone,
      idempotencyKey,
    } = req.body || {};

    if (!["COD", "RAZORPAY", "UPI", "CARD", "NETBANKING"].includes(paymentMethod)) {
      return sendError(res, "Unsupported payment method.", 400);
    }

    const isOnlinePayment = paymentMethod !== "COD";
    if (isOnlinePayment && !hasRazorpayKeys()) {
      return sendError(
        res,
        "Razorpay Test Mode keys are not configured yet. Please select Cash on Delivery or configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Backend/.env.",
        503
      );
    }

    // Normalize optional idempotency key for atomic duplicate-order prevention
    const cleanIdempotencyKey =
      typeof idempotencyKey === "string" && idempotencyKey.trim()
        ? `${String(req.user.id)}:${idempotencyKey.trim().slice(0, 96)}`
        : undefined;

    if (cleanIdempotencyKey) {
      const existingOrder = await Order.findOne({ idempotencyKey: cleanIdempotencyKey }).lean();
      if (existingOrder) {
        const existingPayment = await Payment.findOne({ orderId: existingOrder._id }).lean();
        return sendSuccess(
          res,
          {
            order: existingOrder,
            duplicatePrevented: true,
            razorpay:
              existingPayment?.razorpayOrderId && existingOrder.paymentStatus !== "PAID"
                ? {
                    orderId: existingPayment.razorpayOrderId,
                    amount: Math.round(existingOrder.pricing.grandTotal * 100),
                    currency: existingPayment.currency || "INR",
                    keyId: env.razorpayKeyId,
                  }
                : null,
          },
          "Order already placed."
        );
      }
    }

    if (!addressId || !mongoose.Types.ObjectId.isValid(addressId)) {
      return sendError(res, "Please select a valid delivery address.", 400);
    }
    const address = await Address.findOne({ _id: addressId, userId: req.user.id }).lean();
    if (!address) {
      return sendError(res, "Selected address not found.", 404);
    }

    const cart = await Cart.findOne({ userId: req.user.id });
    if (!cart || !cart.items?.length) {
      return sendError(res, "Your cart is empty.", 400);
    }

    const [lng, lat] = address.location?.coordinates || [0, 0];
    const outlet = await resolveEligibleOutlet(lat, lng);
    if (!outlet) {
      return sendError(res, "No active outlet available for delivery right now.", 400);
    }

    const computed = await calculateCartPricing({
      rawItems: cart.items,
      outlet,
      couponCode: couponCode ?? cart.couponCode,
      userId: req.user.id,
    });

    if (computed.unavailableItems.length > 0) {
      return sendError(
        res,
        "Some items in your cart are unavailable or out of stock. Please review your cart.",
        409,
        computed.unavailableItems
      );
    }

    if (computed.pricing.deliveryRequiresApproval || (Number.isFinite(computed.pricing.deliveryDistanceKm) && computed.pricing.deliveryDistanceKm > 10)) {
      return sendError(
        res,
        computed.pricing.deliveryUnavailableReason ||
          "Sorry! Your location is outside our 10 KM delivery area.",
        422,
        {
          serviceable: false,
          reason: "OUTSIDE_DELIVERY_RADIUS",
          deliveryRequiresApproval: true,
          deliveryDistanceKm: computed.pricing.deliveryDistanceKm,
          maxAutoDeliveryKm: 10,
        }
      );
    }

    // Strict backend PIN validation (format + real India Post lookup)
    const pinCheck = await validateIndianPincode(address.pincode);
    if (!pinCheck.valid) {
      return sendError(res, pinCheck.message, 422, {
        serviceable: false,
        reason: pinCheck.reason,
      });
    }

    // Strict verified outlet, IST business hours & real road-distance enforcement
    if (outlet.locationVerified === false || (outlet.locationStatus && outlet.locationStatus !== "VERIFIED")) {
      return sendError(res, "Selected outlet location is pending verification. Live ordering is paused.", 422, {
        serviceable: false,
        reason: "OUTLET_UNVERIFIED",
      });
    }
    const hoursCheck = isOutletOpenNowIST(outlet);
    if (!hoursCheck.open) {
      return sendError(res, hoursCheck.message, 422, {
        serviceable: false,
        reason: hoursCheck.reason,
        nextOpeningLabel: hoursCheck.nextOpeningLabel,
      });
    }
    if (
      computed.pricing.deliveryDistanceKm === null ||
      computed.pricing.deliveryDistanceSource === "HAVERSINE_FALLBACK" ||
      computed.pricing.deliveryDistanceSource === "LOCATION_REQUIRED"
    ) {
      return sendError(
        res,
        "Location verification unavailable. Please confirm your exact delivery address before ordering.",
        422,
        {
          serviceable: false,
          reason: "ROUTING_UNAVAILABLE",
        }
      );
    }

    const phone = String(contactPhone || address.phone || req.user.mobile || "").trim();
    const normalizedPhone = phone
      .replace(/\s+/g, "")
      .replace(/^(?:\+91|91(?=\d{10}$))/, "");
    if (!/^[6-9]\d{9}$/.test(normalizedPhone)) {
      return sendError(res, "Please provide a valid 10-digit contact mobile number.", 400);
    }

    // Atomic inventory check & decrement for each item
    const decremented = [];
    for (const item of computed.items) {
      const invExists = await Inventory.findOne({
        outletId: outlet._id,
        productId: item.productId,
      }).lean();
      if (invExists) {
        const resDec = await Inventory.updateOne(
          {
            outletId: outlet._id,
            productId: item.productId,
            isAvailable: true,
            stockQty: { $gte: item.quantity },
          },
          { $inc: { stockQty: -item.quantity } }
        );
        if (resDec.modifiedCount === 0) {
          // Rollback previously decremented stock
          for (const d of decremented) {
            await Inventory.updateOne(
              { outletId: outlet._id, productId: d.productId },
              { $inc: { stockQty: d.quantity } }
            );
          }
          return sendError(res, `${item.name} just went out of stock.`, 409);
        }
        decremented.push({ productId: item.productId, quantity: item.quantity });
      }
    }

    const rollbackInventory = async () => {
      for (const d of decremented) {
        await Inventory.updateOne(
          { outletId: outlet._id, productId: d.productId },
          { $inc: { stockQty: d.quantity } }
        );
      }
    };

    const orderNumber = generateOrderNumber();
    const etaMins = Math.round((outlet.avgPrepTimeMins || 22) + (outlet.distanceKm || 2) * 3);

    let order;
    let couponIncremented = false;
    let razorpayOrder = null;

    try {
      order = await Order.create({
        orderNumber,
        userId: req.user.id,
        outletId: outlet._id,
        idempotencyKey: cleanIdempotencyKey,
        items: computed.items.map((i) => ({
          productId: i.productId,
          name: i.name,
          image: i.image,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          variantLabel: i.variantLabel,
          addOns: i.addOns,
          specialInstructions: i.specialInstructions,
          lineTotal: i.lineTotal,
        })),
        deliveryAddress: {
          label: address.label,
          recipientName: address.recipientName || req.user.name || "Customer",
          phone,
          houseFlat: address.houseFlat,
          streetArea: address.streetArea,
          landmark: address.landmark,
          city: address.city,
          state: address.state,
          pincode: address.pincode,
          location: address.location,
        },
        deliveryInstructions: String(deliveryInstructions || "").slice(0, 300),
        contactPhone: phone,
        pricing: {
          subtotal: computed.pricing.subtotal,
          platformFee: computed.pricing.platformFee,
          packagingFee: computed.pricing.packagingFee,
          taxAmount: computed.pricing.taxAmount,
          deliveryFee: computed.pricing.deliveryFee,
          deliveryDistanceKm: computed.pricing.deliveryDistanceKm,
          deliveryDistanceSource: computed.pricing.deliveryDistanceSource,
          deliverySlabLabel: computed.pricing.deliverySlabLabel,
          deliveryRequiresApproval: Boolean(computed.pricing.deliveryRequiresApproval),
          discountAmount: computed.pricing.discountAmount,
          walletUsed: 0,
          grandTotal: computed.pricing.grandTotal,
        },
        couponCode: computed.coupon ? computed.coupon.code : null,
        paymentMethod,
        paymentStatus: "PENDING",
        status: "ORDER_PLACED",
        statusHistory: [
          {
            status: "ORDER_PLACED",
            note:
              paymentMethod === "COD"
                ? "Order placed with Cash on Delivery."
                : "Awaiting Razorpay payment verification.",
            updatedBy: req.user.id,
          },
        ],
        outletAssignmentReason: outlet.autoFallback ? "AUTO_FALLBACK_OPEN" : "AUTO_NEAREST_ELIGIBLE",
        estimatedArrivalAt: new Date(Date.now() + etaMins * 60 * 1000),
      });

      if (computed.coupon?.code) {
        await Coupon.updateOne({ code: computed.coupon.code }, { $inc: { usedCount: 1 } });
        couponIncremented = true;
      }

      if (isOnlinePayment) {
        razorpayOrder = await createRazorpayOrder({
          amountInr: computed.pricing.grandTotal,
          receipt: orderNumber,
        });
      }

      await Payment.create({
        orderId: order._id,
        userId: req.user.id,
        method: paymentMethod,
        amount: computed.pricing.grandTotal,
        currency: "INR",
        status: "CREATED",
        razorpayOrderId: razorpayOrder?.id || null,
        rawMeta: { idempotencyKey: cleanIdempotencyKey || null },
      });
    } catch (txErr) {
      // Safe rollback: restore inventory, restore coupon usage, remove incomplete order & payment
      await rollbackInventory().catch(() => {});
      if (couponIncremented && computed.coupon?.code) {
        await Coupon.updateOne(
          { code: computed.coupon.code, usedCount: { $gt: 0 } },
          { $inc: { usedCount: -1 } }
        ).catch(() => {});
      }
      if (order?._id) {
        await Payment.deleteMany({ orderId: order._id }).catch(() => {});
        await Order.deleteOne({ _id: order._id }).catch(() => {});
      }

      // Atomic duplicate race: return the winning order cleanly
      if (txErr?.code === 11000 && cleanIdempotencyKey) {
        const winningOrder = await Order.findOne({ idempotencyKey: cleanIdempotencyKey }).lean();
        if (winningOrder) {
          return sendSuccess(
            res,
            { order: winningOrder, duplicatePrevented: true },
            "Order already placed."
          );
        }
      }

      throw txErr;
    }

    // Clear cart ONLY after successful order creation (for COD immediately)
    if (!isOnlinePayment) {
      cart.items = [];
      cart.couponCode = null;
      await cart.save();

      emitOrderEvent(
        "order:new",
        {
          orderId: String(order._id),
          orderNumber: order.orderNumber,
          customerName: req.user.name || "Customer",
          amount: order.pricing.grandTotal,
          itemCount: order.items.length,
          outletArea: outlet.area,
          status: order.status,
        },
        order
      );

      // Automatically issue immutable invoice & notify admin + customer
      ensureInvoiceForOrder(order).catch(() => {});
      sendNewOrderPush(order).catch(() => {});
      sendCustomerOrderPush(order, "ORDER_PLACED").catch(() => {});
      sendAdminNewOrderEmail(order, outlet).catch(() => {});
    }

    return sendSuccess(
      res,
      {
        order,
        outlet: { id: outlet._id, name: outlet.name, area: outlet.area, code: outlet.code },
        razorpay: razorpayOrder
          ? {
              orderId: razorpayOrder.id,
              amount: razorpayOrder.amount,
              currency: razorpayOrder.currency,
              keyId: env.razorpayKeyId, // public key ID only, NEVER secret
            }
          : null,
      },
      isOnlinePayment ? "Order created. Complete Razorpay payment." : "Order placed successfully!",
      201
    );
  } catch (err) {
    next(err);
  }
};

/* ---- 3. VERIFY RAZORPAY SIGNATURE (HMAC-SHA256) ---- */
const verifyRazorpayPayment = async (req, res, next) => {
  try {
    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    if (!hasRazorpayKeys()) {
      return sendError(res, "Razorpay keys are not configured.", 503);
    }
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return sendError(res, "Missing Razorpay payment verification fields.", 400);
    }

    const expected = crypto
      .createHmac("sha256", env.razorpayKeySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const isValid =
      expected.length === razorpay_signature.length &&
      crypto.timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(razorpay_signature, "utf8"));

    const order = await Order.findOne({ _id: orderId, userId: req.user.id });
    if (!order) return sendError(res, "Order not found.", 404);

    if (!isValid) {
      await Payment.updateOne(
        { orderId: order._id },
        { $set: { status: "FAILED" } }
      );
      order.paymentStatus = "FAILED";
      await order.save();
      return sendError(res, "Payment signature verification failed.", 400);
    }

    await Payment.updateOne(
      { orderId: order._id },
      {
        $set: {
          status: "CAPTURED",
          razorpayPaymentId: razorpay_payment_id,
          razorpaySignature: razorpay_signature,
        },
      }
    );

    order.paymentStatus = "PAID";
    order.status = "PAYMENT_CONFIRMED";
    order.statusHistory.push({
      status: "PAYMENT_CONFIRMED",
      note: "Razorpay payment signature verified on backend.",
      updatedBy: req.user.id,
    });
    await order.save();

    // Now clear customer's cart after verified payment
    await Cart.updateOne({ userId: req.user.id }, { $set: { items: [], couponCode: null } });

    // Automatically issue immutable invoice & notify admin + customer
    ensureInvoiceForOrder(order).catch(() => {});
    sendNewOrderPush(order).catch(() => {});
    sendCustomerOrderPush(order, "PAYMENT_CONFIRMED").catch(() => {});

    emitOrderEvent(
      "order:new",
      {
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        amount: order.pricing.grandTotal,
        paymentStatus: "PAID",
        status: order.status,
      },
      order
    );

    return sendSuccess(res, { order }, "Payment verified successfully!");
  } catch (err) {
    next(err);
  }
};

/* ---- 4. GET ORDER DETAIL (SCOPED) ---- */
const getOrderByIdOrNumber = async (req, res, next) => {
  try {
    const key = req.params.id;
    const filter = mongoose.Types.ObjectId.isValid(key)
      ? { $or: [{ _id: key }, { orderNumber: key.toUpperCase() }] }
      : { orderNumber: String(key).toUpperCase() };

    const order = await Order.findOne(filter)
      .populate("outletId", "name area code addressLine phone openingTime closingTime")
      .populate("userId", "name mobile email")
      .lean();

    if (!order) return sendError(res, "Order not found.", 404);

    const isOwner = String(order.userId?._id || order.userId) === String(req.user.id);
    const isStaff = ["admin", "super_admin", "outlet_manager", "support_staff"].includes(
      req.user.role
    );
    if (!isOwner && !isStaff) {
      return sendError(res, "Access denied to this order.", 403);
    }

    return sendSuccess(res, { order });
  } catch (err) {
    next(err);
  }
};

/* ---- 5. ADMIN ORDER MANAGEMENT ---- */
const adminListOrders = async (req, res, next) => {
  try {
    const { status, paymentStatus, outletId, date } = req.query;
    const filter = {};
    if (status && status !== "all") filter.status = status;
    if (paymentStatus && paymentStatus !== "all") filter.paymentStatus = paymentStatus;
    if (outletId && mongoose.Types.ObjectId.isValid(outletId)) filter.outletId = outletId;
    if (date) {
      const start = new Date(date);
      if (!Number.isNaN(start.getTime())) {
        const end = new Date(start);
        end.setDate(end.getDate() + 1);
        filter.createdAt = { $gte: start, $lt: end };
      }
    }

    const orders = await Order.find(filter)
      .populate("userId", "name mobile email")
      .populate("outletId", "name area code")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return sendSuccess(res, { orders });
  } catch (err) {
    next(err);
  }
};

const adminUpdateOrderStatus = async (req, res, next) => {
  try {
    const { status, note = "" } = req.body || {};
    if (!ORDER_STATUSES.includes(status)) {
      return sendError(res, "Invalid order status.", 400);
    }

    const order = await Order.findById(req.params.id);
    if (!order) return sendError(res, "Order not found.", 404);

    order.status = status;
    order.statusHistory.push({
      status,
      note: String(note || `Status updated to ${status}`).slice(0, 250),
      updatedBy: req.user.id,
    });
    await order.save();

    emitOrderEvent(
      "order:status",
      {
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        status: order.status,
        timestamp: new Date().toISOString(),
      },
      order
    );

    return sendSuccess(res, { order }, "Order status updated.");
  } catch (err) {
    next(err);
  }
};

/* ---- SECURE LOCK-SCREEN PUSH NOTIFICATION ACTION (SINGLE-USE TOKEN, ATOMIC) ---- */
const handleNotificationAction = async (req, res) => {
  try {
    const { orderId, action, token } = req.body || {};
    if (!orderId || !token || !["confirm_order", "cancel_order"].includes(action)) {
      return sendError(res, "Invalid notification action request.", 400);
    }
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return sendError(res, "Invalid order identifier.", 400);
    }

    const tokenHash = crypto.createHash("sha256").update(String(token)).digest("hex");
    const tokenDoc = await NotificationActionToken.findOne({ tokenHash, orderId, action });
    if (!tokenDoc) {
      return sendError(res, "Invalid or unauthorized action token.", 401);
    }
    if (tokenDoc.revokedAt) {
      return sendError(res, "Action token has been revoked.", 401);
    }
    if (tokenDoc.usedAt) {
      const latest = await Order.findById(orderId).select("orderNumber status").lean();
      return sendError(
        res,
        `This notification action was already used. Current order status: ${latest?.status || "UNKNOWN"}.`,
        409
      );
    }
    if (new Date(tokenDoc.expiresAt) < new Date()) {
      return sendError(res, "Notification action expired. Please open Central Admin Dashboard.", 401);
    }

    const admin = await User.findById(tokenDoc.adminUserId).select("name role isActive isBlocked").lean();
    if (!admin || !admin.isActive || admin.isBlocked || !["admin", "super_admin", "outlet_manager"].includes(admin.role)) {
      return sendError(res, "Admin account is no longer authorized.", 403);
    }

    const targetStatus = action === "confirm_order" ? "ORDER_ACCEPTED" : "CANCELLED";
    const note =
      action === "confirm_order"
        ? `Confirmed from lock-screen push notification by ${admin.name || admin.role}`
        : `Cancelled from lock-screen push notification by ${admin.name || admin.role}`;

    // Atomic race-condition-proof update — mutually exclusive Confirm vs Cancel
    const updatedOrder = await Order.findOneAndUpdate(
      { _id: orderId, status: { $in: ["ORDER_PLACED", "PAYMENT_CONFIRMED"] } },
      {
        $set: {
          status: targetStatus,
          ...(action === "cancel_order" ? { cancellationReason: note } : {}),
        },
        $push: {
          statusHistory: {
            status: targetStatus,
            note,
            updatedBy: admin._id,
            timestamp: new Date(),
          },
        },
      },
      { returnDocument: "after" }
    );

    // Mark both confirm & cancel tokens for this order+admin used so neither can replay
    await NotificationActionToken.updateMany(
      { orderId, usedAt: null },
      { $set: { usedAt: new Date(), usedResult: updatedOrder ? targetStatus : "CONFLICT" } }
    );

    if (!updatedOrder) {
      const current = await Order.findById(orderId).select("orderNumber status").lean();
      return sendError(
        res,
        `Order already processed by another admin. Current status: ${current?.status || "UNKNOWN"}.`,
        409
      );
    }

    // Sync Admin Dashboards (stop ringtone) + notify customer
    const io = getIO();
    if (io) {
      io.emit("order_alert_acknowledged", {
        orderId: String(updatedOrder._id),
        orderNumber: updatedOrder.orderNumber,
        status: updatedOrder.status,
        acknowledgedBy: admin.name || admin.role,
        source: "push_notification",
      });
      io.to(`order:${String(updatedOrder._id)}`).emit("order_status_updated", {
        orderId: String(updatedOrder._id),
        orderNumber: updatedOrder.orderNumber,
        status: updatedOrder.status,
      });
    }
    sendCustomerOrderPush(updatedOrder, updatedOrder.status).catch(() => {});

    return sendSuccess(
      res,
      { orderId: updatedOrder._id, orderNumber: updatedOrder.orderNumber, status: updatedOrder.status },
      action === "confirm_order" ? "Order confirmed successfully!" : "Order cancelled successfully."
    );
  } catch (err) {
    return sendError(res, err?.message || "Could not process notification action.", 500);
  }
};

module.exports = {
  getCheckoutQuote,
  createOrder,
  verifyRazorpayPayment,
  getOrderByIdOrNumber,
  adminListOrders,
  adminUpdateOrderStatus,
  handleNotificationAction,
};
