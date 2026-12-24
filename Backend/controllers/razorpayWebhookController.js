const crypto = require("crypto");
const {
  Order,
  RazorpayPaymentLedger,
  RazorpaySettlementLedger,
  RazorpayRefundLedger,
  RazorpayWebhookEvent,
} = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const paiseToInr = (p) => round2((Number(p) || 0) / 100);

const detectEnv = () => {
  const keyId = String(process.env.RAZORPAY_KEY_ID || "").trim();
  if (keyId.startsWith("rzp_live_")) return "live";
  if (keyId.startsWith("rzp_test_")) return "test";
  return "unknown";
};

/**
 * Constant-time HMAC-SHA256 verification against exact raw request body bytes.
 */
const verifyRazorpaySignature = (rawBodyBuffer, signatureHeader, secret) => {
  if (!rawBodyBuffer || !signatureHeader || !secret) return false;
  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(rawBodyBuffer)
    .digest("hex");
  const actualBuf = Buffer.from(String(signatureHeader).trim(), "utf8");
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
};

/**
 * POST /api/payments/webhook
 * Official Razorpay webhook handler:
 * - Requires RAZORPAY_WEBHOOK_SECRET in Backend/.env (503 if unconfigured)
 * - Strictly verifies x-razorpay-signature against untouched rawBody (401 on invalid)
 * - Deduplicates via unique eventId in RazorpayWebhookEvent
 * - Handles: payment.captured, payment.failed, refund.processed, settlement.processed
 */
const handleRazorpayWebhook = async (req, res, next) => {
  try {
    const secret = String(process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();
    if (!secret) {
      return sendError(
        res,
        "RAZORPAY_WEBHOOK_SECRET is not configured. Rejecting webhook for security.",
        503
      );
    }

    const signature = req.headers["x-razorpay-signature"];
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}), "utf8");
    const signatureValid = verifyRazorpaySignature(rawBody, signature, secret);

    const payload = req.body || {};
    const eventType = String(payload.event || "");
    const headerEventId = String(req.headers["x-razorpay-event-id"] || "").trim();
    const eventId =
      headerEventId ||
      `rzp-${crypto.createHash("sha256").update(rawBody).digest("hex").slice(0, 24)}`;

    const paymentEntity = payload.payload?.payment?.entity || null;
    const refundEntity = payload.payload?.refund?.entity || null;
    const settlementEntity = payload.payload?.settlement?.entity || null;
    const environment = detectEnv();

    if (!signatureValid) {
      await RazorpayWebhookEvent.create({
        eventId: `invalid-${eventId}-${Date.now()}`,
        eventType,
        razorpayPaymentId: paymentEntity?.id || "",
        signatureValid: false,
        processed: false,
        environment,
        payload: { event: eventType },
        error: "Invalid HMAC signature.",
      }).catch(() => {});
      return sendError(res, "Invalid Razorpay webhook signature.", 401);
    }

    // Atomic duplicate check
    const existing = await RazorpayWebhookEvent.findOne({ eventId }).lean();
    if (existing) {
      return sendSuccess(
        res,
        { duplicate: true, eventId },
        "Duplicate webhook event ignored."
      );
    }

    let eventDoc;
    try {
      eventDoc = await RazorpayWebhookEvent.create({
        eventId,
        eventType,
        razorpayPaymentId: paymentEntity?.id || refundEntity?.payment_id || "",
        razorpayOrderId: paymentEntity?.order_id || "",
        refundId: refundEntity?.id || "",
        settlementId: settlementEntity?.id || "",
        signatureValid: true,
        processed: false,
        environment,
        payload,
      });
    } catch (dupErr) {
      if (dupErr?.code === 11000) {
        return sendSuccess(
          res,
          { duplicate: true, eventId },
          "Duplicate webhook event ignored."
        );
      }
      throw dupErr;
    }

    // Process only verified events
    if (eventType === "payment.captured" && paymentEntity?.id) {
      const amountInr = paiseToInr(paymentEntity.amount);
      const feeInr = paymentEntity.fee != null ? paiseToInr(paymentEntity.fee) : 0;
      const taxOnFeeInr = paymentEntity.tax != null ? paiseToInr(paymentEntity.tax) : 0;
      const amountRefundedInr = paiseToInr(paymentEntity.amount_refunded || 0);
      const netAmountInr = round2(amountInr - feeInr - taxOnFeeInr - amountRefundedInr);

      await RazorpayPaymentLedger.findOneAndUpdate(
        { razorpayPaymentId: paymentEntity.id },
        {
          $set: {
            razorpayOrderId: paymentEntity.order_id || "",
            amountInr,
            feeInr,
            taxOnFeeInr,
            amountRefundedInr,
            netAmountInr,
            method: paymentEntity.method || "",
            status: "captured",
            paymentCreatedAt: paymentEntity.created_at
              ? new Date(paymentEntity.created_at * 1000)
              : new Date(),
            environment,
            syncedAt: new Date(),
          },
        },
        { upsert: true }
      );

      if (paymentEntity.order_id) {
        await Order.updateOne(
          { razorpayOrderId: paymentEntity.order_id, paymentStatus: { $ne: "PAID" } },
          { $set: { paymentStatus: "PAID", razorpayPaymentId: paymentEntity.id } }
        );
      }
    } else if (eventType === "payment.failed" && paymentEntity?.id) {
      const amountInr = paiseToInr(paymentEntity.amount);
      await RazorpayPaymentLedger.findOneAndUpdate(
        { razorpayPaymentId: paymentEntity.id },
        {
          $set: {
            razorpayOrderId: paymentEntity.order_id || "",
            amountInr,
            netAmountInr: 0,
            status: "failed",
            reconciliationStatus: "FAILED",
            errorCode: paymentEntity.error_code || "",
            errorDescription: paymentEntity.error_description || "",
            paymentCreatedAt: paymentEntity.created_at
              ? new Date(paymentEntity.created_at * 1000)
              : new Date(),
            environment,
            syncedAt: new Date(),
          },
        },
        { upsert: true }
      );
    } else if (eventType === "refund.processed" && refundEntity?.id) {
      await RazorpayRefundLedger.findOneAndUpdate(
        { refundId: refundEntity.id },
        {
          $set: {
            razorpayPaymentId: refundEntity.payment_id || "",
            amountInr: paiseToInr(refundEntity.amount),
            status: refundEntity.status || "processed",
            speedProcessed: refundEntity.speed_processed || "",
            notes: refundEntity.notes || {},
            refundCreatedAt: refundEntity.created_at
              ? new Date(refundEntity.created_at * 1000)
              : new Date(),
            environment,
            syncedAt: new Date(),
          },
        },
        { upsert: true }
      );
    } else if (eventType === "settlement.processed" && settlementEntity?.id) {
      const netTransferredInr = paiseToInr(settlementEntity.amount);
      const feeInr = paiseToInr(settlementEntity.fees || 0);
      const taxInr = paiseToInr(settlementEntity.tax || 0);
      await RazorpaySettlementLedger.findOneAndUpdate(
        { settlementId: settlementEntity.id },
        {
          $set: {
            grossAmountInr: round2(netTransferredInr + feeInr + taxInr),
            feeInr,
            taxInr,
            netTransferredInr,
            utr: settlementEntity.utr || "",
            status: settlementEntity.status || "processed",
            settledAt: settlementEntity.created_at
              ? new Date(settlementEntity.created_at * 1000)
              : new Date(),
            environment,
            syncedAt: new Date(),
          },
        },
        { upsert: true }
      );
    }

    eventDoc.processed = true;
    await eventDoc.save();

    return sendSuccess(
      res,
      { eventId, eventType, processed: true, environment },
      "Verified Razorpay webhook processed."
    );
  } catch (err) {
    next(err);
  }
};

module.exports = { handleRazorpayWebhook, verifyRazorpaySignature };
