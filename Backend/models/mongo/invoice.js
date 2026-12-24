const mongoose = require("mongoose");

const { Schema } = mongoose;

const invoiceRevisionSchema = new Schema(
  {
    type: { type: String, enum: ["CORRECTION", "REFUND", "CREDIT_NOTE"], required: true },
    amountInr: { type: Number, default: 0, min: 0 },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

/* 31. Invoice (Immutable snapshot generated per valid non-cancelled order) */
const invoiceSchema = new Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, unique: true },
    orderNumber: { type: String, required: true, uppercase: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    outletId: { type: Schema.Types.ObjectId, ref: "Outlet", required: true, index: true },
    issuedAt: { type: Date, default: Date.now, index: true },

    // Immutable customer & delivery snapshot
    customer: {
      name: { type: String, default: "Customer" },
      mobile: { type: String, default: "" },
      email: { type: String, default: "" },
      deliveryAddress: { type: String, default: "" },
    },

    // Immutable outlet snapshot
    outlet: {
      name: { type: String, default: "RG Biryani King" },
      code: { type: String, default: "" },
      area: { type: String, default: "" },
      addressLine: { type: String, default: "" },
      city: { type: String, default: "" },
      phone: { type: String, default: "" },
    },

    // Immutable itemized lines
    items: [
      {
        name: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        unitPrice: { type: Number, required: true, min: 0 },
        itemDiscount: { type: Number, default: 0, min: 0 },
        variantLabel: { type: String, default: null },
        lineTotal: { type: Number, required: true, min: 0 },
      },
    ],

    // Immutable pricing snapshot matching Order.pricing exactly
    pricing: {
      subtotal: { type: Number, required: true, min: 0 },
      itemDiscountTotal: { type: Number, default: 0, min: 0 },
      couponCode: { type: String, default: null },
      couponDiscount: { type: Number, default: 0, min: 0 },
      platformFee: { type: Number, default: 0, min: 0 },
      taxAmount: { type: Number, default: 0, min: 0 },
      packagingFee: { type: Number, default: 0, min: 0 },
      deliveryFee: { type: Number, default: 0, min: 0 },
      deliveryDistanceKm: { type: Number, default: null },
      deliverySlabLabel: { type: String, default: null },
      grandTotal: { type: Number, required: true, min: 0 },
    },

    paymentMethod: {
      type: String,
      enum: ["RAZORPAY", "UPI", "CARD", "NETBANKING", "COD"],
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ["PENDING", "PAID", "FAILED", "REFUNDED"],
      default: "PENDING",
      index: true,
    },
    status: {
      type: String,
      enum: ["ISSUED", "PARTIALLY_REFUNDED", "REFUNDED", "VOID"],
      default: "ISSUED",
      index: true,
    },
    refundedAmount: { type: Number, default: 0, min: 0 },
    emailedAt: { type: Date, default: null },
    emailedTo: { type: String, default: null },

    // Audit trail for corrections & refunds (never silently overwrite issued invoice)
    revisions: [invoiceRevisionSchema],
  },
  { timestamps: true }
);

invoiceSchema.index({ issuedAt: -1 });
invoiceSchema.index({ outletId: 1, issuedAt: -1 });
invoiceSchema.index({ "customer.mobile": 1 });

module.exports = {
  Invoice: mongoose.models.Invoice || mongoose.model("Invoice", invoiceSchema),
};
