const mongoose = require("mongoose");

const { Schema } = mongoose;

/* 33. ShadowfaxShipment (Tracks every staging/prod forward booking & AWB) */
const shadowfaxShipmentSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, unique: true },
    orderNumber: { type: String, required: true, uppercase: true, index: true },
    outletId: { type: Schema.Types.ObjectId, ref: "Outlet", required: true, index: true },
    environment: { type: String, enum: ["staging", "production"], default: "staging" },
    clientOrderId: { type: String, required: true, unique: true, trim: true },
    awbNumber: { type: String, default: null, sparse: true, index: true },
    sfxOrderId: { type: String, default: null },
    status: {
      type: String,
      enum: [
        "BOOKING_PENDING",
        "BOOKED",
        "FAILED",
        "PICKED_UP",
        "IN_TRANSIT",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
        "CANCELLED",
        "RTO",
      ],
      default: "BOOKING_PENDING",
      index: true,
    },
    providerStatus: { type: String, default: "" },
    riderName: { type: String, default: "" },
    riderPhone: { type: String, default: "" },
    trackingUrl: { type: String, default: "" },
    estimatedWeightKg: { type: Number, default: 0.5 },
    lastPolledAt: { type: Date, default: null },
    trackingHistory: [
      {
        status: String,
        location: String,
        remarks: String,
        timestamp: Date,
      },
    ],
    errorMessage: { type: String, default: null },
    requestHistory: [
      {
        action: { type: String, enum: ["CREATE", "TRACK", "CANCEL", "TEST_CREATE"], required: true },
        success: { type: Boolean, default: false },
        httpStatus: { type: Number, default: null },
        clientOrderId: { type: String, default: "" },
        message: { type: String, default: "" },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    rawCreateResponse: { type: Schema.Types.Mixed, default: null },
    rawTrackResponse: { type: Schema.Types.Mixed, default: null },
    bookedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    isTestBooking: { type: Boolean, default: false },
  },
  { timestamps: true }
);

shadowfaxShipmentSchema.index({ createdAt: -1 });

/* 34. ShadowfaxWebhookEvent (Deduplicated webhook event audit log) */
const shadowfaxWebhookEventSchema = new Schema(
  {
    eventId: { type: String, required: true, unique: true },
    eventType: { type: String, default: "" },
    awbNumber: { type: String, default: null, index: true },
    clientOrderId: { type: String, default: null },
    signatureValid: { type: Boolean, default: false },
    processed: { type: Boolean, default: false },
    payload: { type: Schema.Types.Mixed, default: {} },
    error: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = {
  ShadowfaxShipment:
    mongoose.models.ShadowfaxShipment ||
    mongoose.model("ShadowfaxShipment", shadowfaxShipmentSchema),
  ShadowfaxWebhookEvent:
    mongoose.models.ShadowfaxWebhookEvent ||
    mongoose.model("ShadowfaxWebhookEvent", shadowfaxWebhookEventSchema),
};
