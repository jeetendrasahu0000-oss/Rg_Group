const mongoose = require("mongoose");

const { Schema } = mongoose;

const cartItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    quantity: { type: Number, required: true, min: 1, max: 50 },
    variantLabel: { type: String, default: null },
    unitPrice: { type: Number, required: true, min: 0 },
    addOns: [
      {
        name: String,
        price: Number,
      },
    ],
    specialInstructions: { type: String, maxlength: 250, default: "" },
  },
  { _id: true }
);

/* 8. Cart */
const cartSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", unique: true, sparse: true },
    guestSessionId: { type: String, unique: true, sparse: true },
    items: [cartItemSchema],
    couponCode: { type: String, default: null, uppercase: true },
    deliveryInstructions: { type: String, default: "", maxlength: 300 },
  },
  { timestamps: true }
);

const ORDER_STATUSES = [
  "ORDER_PLACED",
  "PAYMENT_CONFIRMED",
  "ORDER_ACCEPTED",
  "PREPARING_FOOD",
  "FOOD_READY",
  "RIDER_ASSIGNED",
  "RIDER_PICKED_UP",
  "ON_THE_WAY",
  "NEAR_YOUR_LOCATION",
  "DELIVERED",
  "CANCELLED",
  "REJECTED",
  "REFUND_INITIATED",
  "REFUNDED",
];

/* 9. Order */
const orderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true, uppercase: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    outletId: { type: Schema.Types.ObjectId, ref: "Outlet", required: true, index: true },
    deliveryPartnerId: { type: Schema.Types.ObjectId, ref: "DeliveryPartner", default: null, index: true },
    deliveryOtp: {
      codeHash: { type: String, default: null, select: false },
      attempts: { type: Number, default: 0 },
      expiresAt: { type: Date, default: null },
      verifiedAt: { type: Date, default: null },
      verifiedByPartnerId: { type: Schema.Types.ObjectId, ref: "DeliveryPartner", default: null },
    },
    items: [
      {
        productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
        name: { type: String, required: true },
        image: { type: String, default: "" },
        quantity: { type: Number, required: true, min: 1 },
        unitPrice: { type: Number, required: true, min: 0 },
        variantLabel: { type: String, default: null },
        addOns: [{ name: String, price: Number }],
        specialInstructions: { type: String, default: "" },
        lineTotal: { type: Number, required: true, min: 0 },
      },
    ],
    deliveryAddress: {
      label: String,
      recipientName: String,
      phone: String,
      houseFlat: String,
      streetArea: String,
      landmark: String,
      city: String,
      state: String,
      pincode: String,
      location: {
        type: { type: String, enum: ["Point"], default: "Point" },
        coordinates: { type: [Number], default: [0, 0] }, // [lng, lat]
      },
    },
    deliveryInstructions: { type: String, default: "" },
    contactPhone: { type: String, required: true },
    pricing: {
      subtotal: { type: Number, required: true, min: 0 },
      platformFee: { type: Number, default: 0, min: 0 },
      packagingFee: { type: Number, default: 0, min: 0 },
      taxAmount: { type: Number, default: 0, min: 0 },
      deliveryFee: { type: Number, default: 0, min: 0 },
      deliveryDistanceKm: { type: Number, default: null },
      deliveryDistanceSource: { type: String, default: null },
      deliverySlabLabel: { type: String, default: null },
      deliveryRequiresApproval: { type: Boolean, default: false },
      discountAmount: { type: Number, default: 0, min: 0 },
      walletUsed: { type: Number, default: 0, min: 0 },
      grandTotal: { type: Number, required: true, min: 0 },
    },
    couponCode: { type: String, default: null },
    idempotencyKey: { type: String, default: undefined, trim: true, maxlength: 128 },
    paymentMethod: { type: String, enum: ["RAZORPAY", "UPI", "CARD", "NETBANKING", "COD"], required: true },
    paymentStatus: { type: String, enum: ["PENDING", "PAID", "FAILED", "REFUNDED"], default: "PENDING" },
    status: { type: String, enum: ORDER_STATUSES, default: "ORDER_PLACED", index: true },
    statusHistory: [
      {
        status: { type: String, enum: ORDER_STATUSES, required: true },
        note: { type: String, default: "" },
        updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    outletAssignmentReason: { type: String, default: "AUTO_NEAREST_ELIGIBLE" },
    estimatedArrivalAt: { type: Date, default: null },
    cancellationReason: { type: String, default: null },
  },
  { timestamps: true }
);
orderSchema.index({ createdAt: -1 });
orderSchema.index({ outletId: 1, status: 1, createdAt: -1 });
orderSchema.index(
  { idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  }
);

/* 10. Payment */
const paymentSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    method: { type: String, enum: ["RAZORPAY", "UPI", "CARD", "NETBANKING", "COD"], required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "INR" },
    status: { type: String, enum: ["CREATED", "AUTHORIZED", "CAPTURED", "FAILED", "REFUNDED"], default: "CREATED" },
    razorpayOrderId: { type: String, sparse: true, index: true },
    razorpayPaymentId: { type: String, sparse: true, index: true },
    razorpaySignature: { type: String, default: null },
    refundId: { type: String, default: null },
    refundAmount: { type: Number, default: 0 },
    rawMeta: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

/* 11. Coupon */
const couponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    title: { type: String, required: true },
    description: { type: String, default: "" },
    discountType: { type: String, enum: ["PERCENTAGE", "FIXED"], required: true },
    discountValue: { type: Number, required: true, min: 0 },
    maxDiscountAmount: { type: Number, default: null },
    minCartValue: { type: Number, default: 0 },
    firstOrderOnly: { type: Boolean, default: false },
    existingCustomerOnly: { type: Boolean, default: false },
    freeDelivery: { type: Boolean, default: false },
    applicableProductIds: [{ type: Schema.Types.ObjectId, ref: "Product" }],
    applicableCategoryIds: [{ type: Schema.Types.ObjectId, ref: "Category" }],
    outletIds: [{ type: Schema.Types.ObjectId, ref: "Outlet" }],
    usageLimit: { type: Number, default: null },
    usedCount: { type: Number, default: 0 },
    perUserLimit: { type: Number, default: 1 },
    startsAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    startTime: { type: String, default: "" },
    endTime: { type: String, default: "" },
    terms: { type: String, default: "" },
    image: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

/* 12. Reward */
const rewardSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    type: { type: String, enum: ["EARN", "REDEEM", "REFERRAL", "BIRTHDAY", "CASHBACK", "ADJUSTMENT"], required: true },
    points: { type: Number, required: true },
    amountInr: { type: Number, default: 0 },
    description: { type: String, default: "" },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);
rewardSchema.index(
  { orderId: 1, type: 1 },
  { unique: true, partialFilterExpression: { orderId: { $type: "objectId" } } }
);

/* 13. Review */
const reviewSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    productId: { type: Schema.Types.ObjectId, ref: "Product", default: null, index: true },
    outletId: { type: Schema.Types.ObjectId, ref: "Outlet", default: null },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, maxlength: 1000, default: "" },
    images: [{ type: String }],
    isApproved: { type: Boolean, default: true },
  },
  { timestamps: true }
);

/* 14. Wishlist */
const wishlistSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    productIds: [{ type: Schema.Types.ObjectId, ref: "Product" }],
  },
  { timestamps: true }
);

module.exports = {
  Cart: mongoose.models.Cart || mongoose.model("Cart", cartSchema),
  Order: mongoose.models.Order || mongoose.model("Order", orderSchema),
  Payment: mongoose.models.Payment || mongoose.model("Payment", paymentSchema),
  Coupon: mongoose.models.Coupon || mongoose.model("Coupon", couponSchema),
  Reward: mongoose.models.Reward || mongoose.model("Reward", rewardSchema),
  Review: mongoose.models.Review || mongoose.model("Review", reviewSchema),
  Wishlist: mongoose.models.Wishlist || mongoose.model("Wishlist", wishlistSchema),
  ORDER_STATUSES,
};
