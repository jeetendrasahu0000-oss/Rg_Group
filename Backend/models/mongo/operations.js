const mongoose = require("mongoose");

const { Schema } = mongoose;

/* 15. DeliveryPartner */
const deliveryPartnerSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    assignedOutletIds: [{ type: Schema.Types.ObjectId, ref: "Outlet" }],
    vehicleType: { type: String, enum: ["BIKE", "SCOOTER", "EV", "CYCLE"], default: "BIKE" },
    vehicleNumber: { type: String, trim: true, uppercase: true, default: "" },
    licenseNumber: { type: String, trim: true, default: "" },
    documents: [
      {
        type: { type: String, enum: ["LICENSE", "ID_PROOF", "RC", "PHOTO"] },
        url: String,
        verified: { type: Boolean, default: false },
      },
    ],
    approvalStatus: { type: String, enum: ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"], default: "PENDING" },
    isOnline: { type: Boolean, default: false },
    isAvailable: { type: Boolean, default: false },
    activeOrderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    totalDeliveries: { type: Number, default: 0 },
    totalEarnings: { type: Number, default: 0 },
    rating: { type: Number, default: 4.8, min: 0, max: 5 },
  },
  { timestamps: true }
);
deliveryPartnerSchema.index({ approvalStatus: 1, isOnline: 1, isAvailable: 1 });

/* 16. RiderLocation */
const riderLocationSchema = new Schema(
  {
    deliveryPartnerId: { type: Schema.Types.ObjectId, ref: "DeliveryPartner", required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null, index: true },
    location: {
      type: { type: String, enum: ["Point"], default: "Point" },
      coordinates: { type: [Number], required: true }, // [lng, lat]
    },
    heading: { type: Number, default: 0 },
    speedKmh: { type: Number, default: 0 },
    accuracyMeters: { type: Number, default: null },
    recordedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
riderLocationSchema.index({ location: "2dsphere" });
riderLocationSchema.index({ recordedAt: -1 });

/* 17. Notification */
const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    targetRole: { type: String, enum: ["customer", "admin", "delivery_partner", "outlet_manager", "all"], default: "customer" },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    type: { type: String, default: "ORDER_UPDATE" },
    title: { type: String, required: true },
    body: { type: String, required: true },
    isRead: { type: Boolean, default: false },
    meta: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

/* 18. SupportTicket */
const supportTicketSchema = new Schema(
  {
    ticketNumber: { type: String, required: true, unique: true, uppercase: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    category: {
      type: String,
      enum: ["ORDER_ISSUE", "MISSING_ITEM", "REFUND", "DELIVERY", "GENERAL", "COMPLAINT"],
      default: "GENERAL",
    },
    subject: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    status: {
      type: String,
      enum: ["OPEN", "IN_PROGRESS", "WAITING_FOR_CUSTOMER", "ESCALATED", "RESOLVED", "CLOSED"],
      default: "OPEN",
      index: true,
    },
    priority: { type: String, enum: ["LOW", "MEDIUM", "HIGH", "URGENT"], default: "MEDIUM" },
    assignedTo: { type: Schema.Types.ObjectId, ref: "User", default: null },
    internalNotes: [{ text: String, authorId: Schema.Types.ObjectId, createdAt: { type: Date, default: Date.now } }],
    resolvedAt: { type: Date, default: null },
    messages: [
      {
        senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
        senderRole: { type: String, default: "customer" },
        text: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

/* 19. AdminActivity (Audit logs) */
const adminActivitySchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String, default: null },
    outletId: { type: Schema.Types.ObjectId, ref: "Outlet", default: null },
    details: { type: Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, default: "" },
  },
  { timestamps: true }
);
adminActivitySchema.index({ createdAt: -1 });

/* 21. DeliveryAssignment (Tracks every rider offer & history) */
const deliveryAssignmentSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    deliveryPartnerId: { type: Schema.Types.ObjectId, ref: "DeliveryPartner", required: true, index: true },
    outletId: { type: Schema.Types.ObjectId, ref: "Outlet", required: true },
    status: {
      type: String,
      enum: ["PENDING", "ACCEPTED", "REJECTED", "COMPLETED", "CANCELLED"],
      default: "PENDING",
      index: true,
    },
    distanceKm: { type: Number, default: 2.5 },
    earningInr: { type: Number, default: 40 },
    assignedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    respondedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: "" },
  },
  { timestamps: true }
);
deliveryAssignmentSchema.index({ orderId: 1, status: 1 });

module.exports = {
  DeliveryPartner: mongoose.models.DeliveryPartner || mongoose.model("DeliveryPartner", deliveryPartnerSchema),
  RiderLocation: mongoose.models.RiderLocation || mongoose.model("RiderLocation", riderLocationSchema),
  Notification: mongoose.models.Notification || mongoose.model("Notification", notificationSchema),
  SupportTicket: mongoose.models.SupportTicket || mongoose.model("SupportTicket", supportTicketSchema),
  AdminActivity: mongoose.models.AdminActivity || mongoose.model("AdminActivity", adminActivitySchema),
  DeliveryAssignment:
    mongoose.models.DeliveryAssignment || mongoose.model("DeliveryAssignment", deliveryAssignmentSchema),
};
