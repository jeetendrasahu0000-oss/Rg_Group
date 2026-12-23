const crypto = require("crypto");
const mongoose = require("mongoose");
const { Order, Outlet, ShadowfaxShipment, ShadowfaxWebhookEvent } = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const {
  getConfig,
  safePayload,
  checkServiceability,
  parseServiceabilityMap,
  verifyPickupAndDeliveryServiceability,
  createForwardOrder,
  trackShipment,
  cancelShipment,
} = require("../services/shadowfaxService");

const isAdmin = (user) => ["admin", "super_admin"].includes(user?.role);

const formatProviderError = (err) => {
  const providerData = err?.shadowfaxResponse || err?.response?.data || null;
  const providerDetail =
    providerData?.errors ||
    providerData?.error ||
    providerData?.data?.message ||
    (providerData?.message && providerData.message !== "Failure" ? providerData.message : "");
  const raw = providerDetail
    ? typeof providerDetail === "string"
      ? providerDetail
      : JSON.stringify(providerDetail)
    : String(err?.message || "");
  const status = err?.response?.status || err?.statusCode || null;
  if (
    status === 403 ||
    raw.includes("403") ||
    JSON.stringify(err?.shadowfaxResponse || "").includes('"403"')
  ) {
    return {
      isPermissionDenied: true,
      httpStatus: 403,
      message:
        "Shadowfax Forward Order Creation permission is not enabled for this staging token (HTTP 403). Please request Forward Logistics API activation from Shadowfax 360 support.",
    };
  }
  return {
    isPermissionDenied: false,
    httpStatus: status || 502,
    message: raw || "Shadowfax API request failed.",
  };
};

/* ---- 1. PUBLIC-SAFE STATUS (NEVER EXPOSES TOKEN) ---- */
const getStatus = async (_req, res) => {
  const cfg = getConfig();
  return sendSuccess(res, {
    shadowfax: {
      env: cfg.env,
      baseUrl: cfg.baseUrl,
      configured: cfg.configured,
      isStaging: cfg.isStaging,
      webhookConfigured: Boolean(cfg.webhookSecret),
      pollIntervalMs: cfg.pollIntervalMs,
      mode: cfg.webhookSecret ? "webhook+polling" : "polling-only",
    },
  });
};

/* ---- 2. ADMIN: CHECK SERVICEABILITY ---- */
const checkPincodeServiceability = async (req, res, next) => {
  try {
    const pincodes = req.query.pincodes || req.body?.pincodes || "";
    const list = Array.isArray(pincodes)
      ? pincodes
      : String(pincodes)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
    const result = await checkServiceability(list);
    return sendSuccess(res, { serviceability: result.data, method: result.method });
  } catch (err) {
    return sendError(
      res,
      err.message || "Shadowfax serviceability check failed.",
      err.statusCode || err.response?.status || 502,
      err.shadowfaxResponse || safePayload(err.response?.data) || null
    );
  }
};

/* ---- 2b. ADMIN: CHECK ALL OUTLETS PICKUP SERVICEABILITY ---- */
const checkOutletsServiceability = async (_req, res) => {
  try {
    const cfg = getConfig();
    const envLabel = cfg.isStaging ? "staging" : "production";
    const outlets = await Outlet.find({}).sort({ code: 1 }).lean();
    const uniquePins = [
      ...new Set(
        outlets
          .map((o) => String(o.pincode || "").replace(/\D/g, ""))
          .filter((p) => p.length === 6)
      ),
    ];

    let svcMap = new Map();
    let apiError = null;
    if (uniquePins.length > 0) {
      try {
        const result = await checkServiceability(uniquePins);
        svcMap = parseServiceabilityMap(result.data);
      } catch (err) {
        apiError = err?.message || "Shadowfax serviceability API failed.";
      }
    }

    const results = outlets.map((o) => {
      const pin = String(o.pincode || "").replace(/\D/g, "");
      const hasValidFormat = pin.length === 6;
      const serviceable = hasValidFormat && svcMap.has(pin);
      return {
        _id: o._id,
        code: o.code,
        name: o.name,
        area: o.area,
        city: o.city,
        addressLine: o.addressLine,
        pincode: pin || null,
        locationVerified: Boolean(o.locationVerified),
        isActive: Boolean(o.isActive),
        serviceable,
        services: serviceable ? svcMap.get(pin) : [],
        environment: envLabel,
        note: !hasValidFormat
          ? "Missing or incomplete 6-digit outlet pickup PIN."
          : apiError
          ? `Serviceability check failed: ${apiError}`
          : serviceable
          ? `Pickup PIN ${pin} is serviceable on Shadowfax ${envLabel}.`
          : `Valid Indian PIN ${pin}, but NOT serviceable on Shadowfax ${envLabel}. (Staging & production PIN coverage differ.)`,
      };
    });

    return sendSuccess(res, {
      environment: envLabel,
      baseUrl: cfg.baseUrl,
      isStaging: cfg.isStaging,
      apiError,
      outlets: results,
      note:
        envLabel === "staging"
          ? "Shadowfax staging only supports provider test PINs (e.g. 560068, 560102). Production Indore serviceability must be verified separately using production API credentials."
          : "Live production Shadowfax serviceability results.",
    });
  } catch (err) {
    return sendError(res, err.message || "Could not verify outlet serviceability.", 502);
  }
};

/* ---- 3. ADMIN: SHIP ORDER WITH SHADOWFAX (MANUAL APPROVAL REQUIRED) ---- */
const shipOrderWithShadowfax = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const { weightKg = 0.5, isTestBooking = false } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return sendError(res, "Valid orderId is required.", 400);
    }

    const existing = await ShadowfaxShipment.findOne({ orderId });
    if (existing && ["BOOKED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"].includes(existing.status)) {
      return sendSuccess(
        res,
        { shipment: existing, duplicatePrevented: true },
        "Shipment already booked for this order."
      );
    }

    const order = await Order.findById(orderId).populate("userId", "name mobile email").lean();
    if (!order) return sendError(res, "Order not found.", 404);
    if (["CANCELLED", "REJECTED"].includes(order.status)) {
      return sendError(res, "Cannot ship a cancelled or rejected order.", 422);
    }

    const outlet = await Outlet.findById(order.outletId).lean();
    if (!outlet) return sendError(res, "Assigned outlet not found.", 404);

    // Protect against shipping unverified Raipur outlet records as real Indore deliveries
    if (!outlet.locationVerified && !isTestBooking) {
      return sendError(
        res,
        `Outlet ${outlet.code} (${outlet.area}) is marked NEEDS_VERIFICATION. Update its verified Indore address in Outlets (5) before booking a live delivery.`,
        422
      );
    }

    const cfg = getConfig();
    const clientOrderId = isTestBooking
      ? `test_${order.orderNumber}_${Date.now().toString().slice(-4)}`
      : `${order.orderNumber}`;

    const isCod = order.paymentMethod === "COD";
    const codAmount = isCod ? Number(order.pricing?.grandTotal || 0) : 0;
    const productValue = Number(order.pricing?.subtotal || order.pricing?.grandTotal || 0);
    const estWeight = Math.max(0.1, Number(weightKg) || 0.5);

    const customerAddrLine = [
      order.deliveryAddress?.houseFlat,
      order.deliveryAddress?.streetArea,
      order.deliveryAddress?.landmark,
    ]
      .filter(Boolean)
      .join(", ");
    const outletAddrLine = `${outlet.addressLine}, ${outlet.area}`;
    const outletPincode = String(outlet.pincode || "").replace(/\D/g, "");
    const custPincode = String(order.deliveryAddress?.pincode || "").replace(/\D/g, "");

    // Strictly verify BOTH outlet pickup PIN and customer delivery PIN via live Shadowfax API
    if (!isTestBooking) {
      let svcCheck;
      try {
        svcCheck = await verifyPickupAndDeliveryServiceability(outletPincode, custPincode);
      } catch (svcErr) {
        return sendError(
          res,
          `Could not verify Shadowfax serviceability right now: ${svcErr.message || "Provider error"}`,
          502
        );
      }
      if (!svcCheck.ok) {
        return sendError(res, svcCheck.message, 422, {
          failedSide: svcCheck.failedSide,
          environment: svcCheck.environment,
          pickup: svcCheck.pickup,
          delivery: svcCheck.delivery,
          bookingBlocked: true,
        });
      }
    }

    const payload = {
      order_details: {
        client_order_id: clientOrderId,
        payment_mode: isCod ? "cod" : "prepaid",
        cod_amount: codAmount,
        product_value: productValue,
        total_amount: Number(order.pricing?.grandTotal || productValue),
        actual_weight: estWeight,
        weight: estWeight,
      },
      customer_details: {
        name: order.deliveryAddress?.recipientName || order.userId?.name || "Customer",
        contact: String(order.contactPhone || order.deliveryAddress?.phone || "").replace(/\D/g, "").slice(-10),
        address_line_1: customerAddrLine || "Delivery Address",
        city: order.deliveryAddress?.city || "Indore",
        state: order.deliveryAddress?.state || "Madhya Pradesh",
        pincode: Number(custPincode),
      },
      pickup_details: {
        pickup_type: "seller",
        name: outlet.name,
        contact: String(outlet.phone || "9000000000").replace(/\D/g, "").slice(-10),
        address_line_1: outletAddrLine,
        city: outlet.city,
        pincode: Number(outletPincode),
      },
      rts_details: {
        name: outlet.name,
        contact: String(outlet.phone || "9000000000").replace(/\D/g, "").slice(-10),
        address_line_1: outletAddrLine,
        city: outlet.city,
        pincode: Number(outletPincode),
      },
      product_details: (order.items || []).map((item, idx) => ({
        sku_name: item.name,
        sku_id: String(item.productId || `item_${idx + 1}`),
        price: Number(item.unitPrice || 0),
        quantity: Number(item.quantity || 1),
      })),
    };

    let shipment = existing;
    if (!shipment) {
      shipment = await ShadowfaxShipment.create({
        orderId: order._id,
        orderNumber: order.orderNumber,
        outletId: outlet._id,
        environment: cfg.isStaging ? "staging" : "production",
        clientOrderId,
        status: "BOOKING_PENDING",
        estimatedWeightKg: estWeight,
        bookedBy: req.user.id,
        isTestBooking: Boolean(isTestBooking),
      });
    }

    try {
      const created = await createForwardOrder(payload);
      shipment.awbNumber = created.awbNumber;
      shipment.sfxOrderId = created.sfxOrderId ? String(created.sfxOrderId) : null;
      shipment.trackingUrl = created.trackingUrl || "";
      shipment.status = "BOOKED";
      shipment.providerStatus = "CREATED";
      shipment.errorMessage = null;
      shipment.rawCreateResponse = created.raw;
      shipment.trackingHistory.push({
        status: "BOOKED",
        location: outlet.area,
        remarks: `Booked on Shadowfax ${cfg.isStaging ? "staging" : "production"} API.`,
        timestamp: new Date(),
      });
      shipment.requestHistory.push({
        action: isTestBooking ? "TEST_CREATE" : "CREATE",
        success: true,
        httpStatus: 200,
        clientOrderId,
        message: created.awbNumber ? `AWB issued: ${created.awbNumber}` : "Shipment created",
        timestamp: new Date(),
      });
      await shipment.save();

      return sendSuccess(res, { shipment }, "Shipment booked with Shadowfax!", 201);
    } catch (apiErr) {
      const formatted = formatProviderError(apiErr);
      shipment.status = "FAILED";
      shipment.errorMessage = formatted.message;
      shipment.rawCreateResponse = apiErr.shadowfaxResponse || safePayload(apiErr.response?.data) || null;
      shipment.requestHistory.push({
        action: isTestBooking ? "TEST_CREATE" : "CREATE",
        success: false,
        httpStatus: formatted.httpStatus,
        clientOrderId,
        message: formatted.message,
        timestamp: new Date(),
      });
      await shipment.save();

      return sendError(
        res,
        formatted.message,
        formatted.httpStatus,
        { shipment, permissionDenied: formatted.isPermissionDenied }
      );
    }
  } catch (err) {
    next(err);
  }
};

/* ---- 4. TRACK SHIPMENT (CUSTOMER OWN ORDER OR ADMIN) ---- */
const getShipmentTracking = async (req, res, next) => {
  try {
    const key = req.params.orderId;
    const orderQuery = mongoose.Types.ObjectId.isValid(key)
      ? { _id: key }
      : { orderNumber: String(key).toUpperCase() };
    const order = await Order.findOne(orderQuery).select("_id userId orderNumber").lean();
    if (!order) return sendError(res, "Order not found.", 404);

    if (!isAdmin(req.user) && String(order.userId) !== String(req.user.id)) {
      return sendError(res, "Access denied to this shipment.", 403);
    }

    const shipment = await ShadowfaxShipment.findOne({ orderId: order._id });
    if (!shipment) {
      return sendSuccess(res, { shipment: null, trackingAvailable: false });
    }

    // Poll Shadowfax staging API if requested or stale (> pollInterval)
    const refId = shipment.awbNumber || shipment.clientOrderId;
    const forcePoll = req.query.refresh === "true";
    const cfg = getConfig();
    const isStale =
      !shipment.lastPolledAt || Date.now() - new Date(shipment.lastPolledAt).getTime() >= cfg.pollIntervalMs;

    if (refId && shipment.status !== "FAILED" && (forcePoll || isStale) && cfg.configured) {
      try {
        const tracked = await trackShipment(refId);
        shipment.lastPolledAt = new Date();
        shipment.rawTrackResponse = tracked.data;
        const pStatus =
          tracked.data?.data?.status ||
          tracked.data?.status ||
          tracked.data?.order_details?.status ||
          shipment.providerStatus;
        if (pStatus) shipment.providerStatus = String(pStatus);
        const rider = tracked.data?.data?.rider_details || tracked.data?.rider_details;
        if (rider?.name) shipment.riderName = String(rider.name);
        if (rider?.contact) shipment.riderPhone = String(rider.contact);
        await shipment.save();
      } catch {
        // Keep last saved snapshot honestly if polling call fails
      }
    }

    return sendSuccess(res, {
      shipment: {
        _id: shipment._id,
        orderNumber: shipment.orderNumber,
        environment: shipment.environment,
        awbNumber: shipment.awbNumber,
        sfxOrderId: shipment.sfxOrderId,
        status: shipment.status,
        providerStatus: shipment.providerStatus,
        riderName: shipment.riderName,
        riderPhone: shipment.riderPhone,
        trackingUrl: shipment.trackingUrl,
        lastPolledAt: shipment.lastPolledAt,
        trackingHistory: shipment.trackingHistory,
        isTestBooking: shipment.isTestBooking,
      },
      trackingAvailable: Boolean(shipment.awbNumber),
    });
  } catch (err) {
    next(err);
  }
};

/* ---- 5. ADMIN: LIST SHIPMENTS, CANCEL & WEBHOOK LOGS ---- */
const listShipments = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.outletId && req.query.outletId !== "all" && mongoose.Types.ObjectId.isValid(req.query.outletId)) {
      filter.outletId = req.query.outletId;
    }
    if (req.query.status && req.query.status !== "all") {
      filter.status = req.query.status;
    }
    const shipments = await ShadowfaxShipment.find(filter)
      .populate("outletId", "name area code")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, { shipments });
  } catch (err) {
    next(err);
  }
};

const cancelShadowfaxShipment = async (req, res, next) => {
  try {
    const shipment = await ShadowfaxShipment.findById(req.params.shipmentId);
    if (!shipment) return sendError(res, "Shipment not found.", 404);
    const reqId = shipment.awbNumber || shipment.clientOrderId;

    try {
      const cancelled = await cancelShipment(reqId);
      shipment.status = "CANCELLED";
      shipment.providerStatus = "CANCELLED";
      shipment.trackingHistory.push({
        status: "CANCELLED",
        location: "",
        remarks: "Cancelled via Central Admin Dashboard.",
        timestamp: new Date(),
      });
      await shipment.save();
      return sendSuccess(res, { shipment, response: cancelled.data }, "Shipment cancelled.");
    } catch (err) {
      return sendError(
        res,
        err.message || "Shadowfax cancellation failed.",
        err.statusCode || err.response?.status || 502,
        err.shadowfaxResponse || safePayload(err.response?.data) || null
      );
    }
  } catch (err) {
    next(err);
  }
};

const listWebhookLogs = async (_req, res, next) => {
  try {
    const logs = await ShadowfaxWebhookEvent.find({}).sort({ createdAt: -1 }).limit(100).lean();
    return sendSuccess(res, { logs });
  } catch (err) {
    next(err);
  }
};

/* ---- 6. OPTIONAL WEBHOOK RECEIVER (FOR FUTURE PUBLIC DOMAIN) ---- */
const handleShadowfaxWebhook = async (req, res) => {
  try {
    const cfg = getConfig();
    if (!cfg.webhookSecret) {
      return res.status(503).json({
        success: false,
        message: "Shadowfax webhook secret is not configured. Using polling mode.",
      });
    }

    const sig = String(
      req.headers["x-shadowfax-signature"] ||
        req.headers["x-webhook-signature"] ||
        req.headers["x-signature"] ||
        ""
    );
    const raw = JSON.stringify(req.body || {});
    const expected = crypto.createHmac("sha256", cfg.webhookSecret).update(raw).digest("hex");
    const valid =
      sig.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(sig, "utf8"), Buffer.from(expected, "utf8"));

    if (!valid) {
      return res.status(401).json({ success: false, message: "Invalid webhook signature." });
    }

    const eventId = String(
      req.body?.event_id ||
        crypto.createHash("sha256").update(raw).digest("hex").slice(0, 32)
    );
    const exists = await ShadowfaxWebhookEvent.findOne({ eventId }).lean();
    if (exists) return res.json({ success: true, duplicate: true });

    await ShadowfaxWebhookEvent.create({
      eventId,
      eventType: String(req.body?.event || req.body?.status || ""),
      awbNumber: req.body?.awb_number || null,
      clientOrderId: req.body?.client_order_id || null,
      signatureValid: true,
      processed: true,
      payload: safePayload(req.body),
    });

    // Safely update matching ShadowfaxShipment from verified provider event only
    const awb = req.body?.awb_number ? String(req.body.awb_number).trim() : null;
    const cOrderId = req.body?.client_order_id ? String(req.body.client_order_id).trim() : null;
    if (awb || cOrderId) {
      const shQuery = awb ? { awbNumber: awb } : { clientOrderId: cOrderId };
      const shipment = await ShadowfaxShipment.findOne(shQuery);
      if (shipment) {
        const providerRaw = String(req.body?.status || req.body?.event || "").toUpperCase();
        const statusMap = {
          CREATED: "BOOKED",
          NEW: "BOOKED",
          PICKED: "PICKED_UP",
          PICKED_UP: "PICKED_UP",
          IN_TRANSIT: "IN_TRANSIT",
          OFD: "OUT_FOR_DELIVERY",
          OUT_FOR_DELIVERY: "OUT_FOR_DELIVERY",
          DELIVERED: "DELIVERED",
          CANCELLED: "CANCELLED",
          CANCELED: "CANCELLED",
        };
        if (providerRaw) shipment.providerStatus = providerRaw;
        if (statusMap[providerRaw]) shipment.status = statusMap[providerRaw];
        if (req.body?.rider_name) shipment.riderName = String(req.body.rider_name);
        if (req.body?.rider_contact) shipment.riderPhone = String(req.body.rider_contact);
        shipment.trackingHistory.push({
          status: shipment.status,
          location: String(req.body?.location || ""),
          remarks: `Verified webhook update: ${providerRaw || "EVENT"}`,
          timestamp: new Date(),
        });
        await shipment.save();
      }
    }

    return res.json({ success: true, received: true });
  } catch {
    return res.status(500).json({ success: false, message: "Webhook error." });
  }
};

/* ---- 7. SUPER ADMIN: SAFE STAGING TEST PROBE (NEVER USES UNVERIFIED OUTLET OR REAL CUSTOMER) ---- */
const runStagingTestBooking = async (req, res) => {
  const cfg = getConfig();
  if (!cfg.isStaging) {
    return sendError(res, "Staging test booking is disabled in production mode.", 403);
  }
  const body = req.body || {};
  const clientOrderId = `test_probe_${Date.now()}`;
  const amount = Math.max(1, Number(body.amount) || 249);
  const paymentMode = String(body.paymentMode || "prepaid").toLowerCase() === "cod" ? "cod" : "prepaid";
  const destPincode = Number(String(body.pincode || "560102").replace(/\D/g, "")) || 560102;
  const destName = String(body.customerName || "Test Staging Receiver").trim().slice(0, 80);
  const destContact = String(body.contact || "9876543210").replace(/\D/g, "").slice(-10) || "9876543210";
  const destAddress = String(body.address || "123 Test Staging Road, HSR Layout").trim().slice(0, 200);
  const destCity = String(body.city || "Bangalore").trim().slice(0, 60);
  const destState = String(body.state || "Karnataka").trim().slice(0, 60);
  const itemName = String(body.itemName || "Royal Paneer Dum Biryani (Staging Test)").trim().slice(0, 120);

  const payload = {
    order_details: {
      client_order_id: clientOrderId,
      payment_mode: paymentMode,
      cod_amount: paymentMode === "cod" ? amount : 0,
      product_value: amount,
      total_amount: amount,
      actual_weight: 0.5,
    },
    customer_details: {
      name: destName,
      contact: destContact,
      address_line_1: destAddress,
      pincode: destPincode,
      city: destCity,
      state: destState,
    },
    pickup_details: {
      pickup_type: "seller",
      name: "RG Biryani King Staging Test",
      contact: "9000000001",
      address_line_1: "45 Test Staging Hub, Bommanahalli",
      pincode: 560068,
      city: "Bangalore",
    },
    rts_details: {
      name: "RG Biryani King Staging Test",
      contact: "9000000001",
      address_line_1: "45 Test Staging Hub, Bommanahalli",
      pincode: 560068,
      city: "Bangalore",
    },
    product_details: [
      {
        sku_id: "test_item_1",
        sku_name: itemName,
        price: amount,
        quantity: 1,
      },
    ],
  };

  try {
    const created = await createForwardOrder(payload);
    // Persist strictly as a separate TEST shipment record in MongoDB (never mixes with real customer orders)
    const outlet = await Outlet.findOne({ isActive: true }).select("_id").lean();
    let shipment = null;
    if (outlet?._id) {
      shipment = await ShadowfaxShipment.create({
        orderId: new mongoose.Types.ObjectId(),
        orderNumber: clientOrderId,
        outletId: outlet._id,
        clientOrderId,
        awbNumber: created.awbNumber,
        sfxOrderId: created.sfxOrderId ? String(created.sfxOrderId) : null,
        trackingUrl: created.trackingUrl || "",
        environment: "staging",
        isTestBooking: true,
        bookedBy: req.user?.id || null,
        status: "BOOKED",
        rawCreateResponse: safePayload(created.raw || created),
        requestHistory: [
          {
            action: "TEST_CREATE",
            success: true,
            httpStatus: 200,
            clientOrderId,
            message: "TEST ORDER – NOT A REAL CUSTOMER ORDER",
          },
        ],
      });
    }
    return sendSuccess(res, {
      ok: true,
      isTestOrder: true,
      label: "TEST ORDER – NOT A REAL CUSTOMER ORDER",
      clientOrderId,
      awbNumber: created.awbNumber,
      sfxOrderId: created.sfxOrderId,
      trackingUrl: created.trackingUrl,
      shipment,
    }, "Staging test shipment created & saved! Forward Order Creation is enabled.");
  } catch (apiErr) {
    const formatted = formatProviderError(apiErr);
    return sendError(res, formatted.message, formatted.httpStatus, {
      ok: false,
      clientOrderId,
      permissionDenied: formatted.isPermissionDenied,
      providerResponse: apiErr.shadowfaxResponse || safePayload(apiErr.response?.data) || null,
    });
  }
};

module.exports = {
  getStatus,
  checkPincodeServiceability,
  checkOutletsServiceability,
  shipOrderWithShadowfax,
  getShipmentTracking,
  listShipments,
  cancelShadowfaxShipment,
  listWebhookLogs,
  handleShadowfaxWebhook,
  runStagingTestBooking,
};
