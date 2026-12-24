const mongoose = require("mongoose");
const { Schema } = mongoose;

const DONATION_STATUSES = [
  "PENDING_PAYMENT",
  "PAID",
  "APPROVED",
  "PREPARING",
  "READY",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
  "REFUND_PENDING",
  "REFUNDED",
];

/* Configurable Donation Parcel Option */
const donationPackageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    contents: { type: String, required: true, maxlength: 400 },
    priceInr: { type: Number, required: true, min: 1 },
    imageUrl: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

/* Customer Food Donation Record */
const donationSchema = new Schema(
  {
    donationId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    receiptNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    packageId: { type: Schema.Types.ObjectId, ref: "DonationPackage", default: null },
    packageName: { type: String, required: true },
    packageContents: { type: String, default: "" },
    quantity: { type: Number, required: true, min: 1, max: 100 },
    unitPriceInr: { type: Number, required: true, min: 1 },
    totalAmountInr: { type: Number, required: true, min: 1 },
    isAnonymous: { type: Boolean, default: false },
    donorName: { type: String, default: "Anonymous Donor" },
    donorMessage: { type: String, default: "", maxlength: 400 },
    paymentMethod: { type: String, enum: ["RAZORPAY"], default: "RAZORPAY" },
    paymentStatus: { type: String, enum: ["PENDING", "PAID", "FAILED", "REFUNDED"], default: "PENDING" },
    razorpayOrderId: { type: String, default: null },
    razorpayPaymentId: { type: String, default: null },
    status: { type: String, enum: DONATION_STATUSES, default: "PENDING_PAYMENT", index: true },
    deliveredAt: { type: Date, default: null },
    adminNote: { type: String, default: "", maxlength: 600 },
    statusHistory: [
      {
        status: { type: String, enum: DONATION_STATUSES, required: true },
        note: { type: String, default: "" },
        updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        timestamp: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

/* Genuine Cloudinary Video Proof for Delivered Donation (Admin-approved & privacy-safe) */
const donationProofSchema = new Schema(
  {
    donationId: { type: Schema.Types.ObjectId, ref: "Donation", required: true, index: true },
    videoUrl: { type: String, required: true },
    publicId: { type: String, default: "" },
    consentConfirmed: { type: Boolean, default: false },
    isApproved: { type: Boolean, default: false, index: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    approvedAt: { type: Date, default: null },
    notes: { type: String, default: "", maxlength: 400 },
  },
  { timestamps: true }
);

module.exports = {
  DONATION_STATUSES,
  DonationPackage:
    mongoose.models.DonationPackage || mongoose.model("DonationPackage", donationPackageSchema),
  Donation: mongoose.models.Donation || mongoose.model("Donation", donationSchema),
  DonationProof: mongoose.models.DonationProof || mongoose.model("DonationProof", donationProofSchema),
};
