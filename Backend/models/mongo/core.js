const mongoose = require("mongoose");

const { Schema } = mongoose;

/* 1. User */
const userSchema = new Schema(
  {
    name: { type: String, trim: true, maxlength: 80 },
    mobile: { type: String, unique: true, sparse: true, trim: true },
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    passwordHash: { type: String, select: false },
    googleId: { type: String, unique: true, sparse: true },
    profilePhoto: { type: String, default: null },
    loginMethod: { type: String, enum: ["mobile", "google", "password"], default: "mobile" },
    role: {
      type: String,
      enum: ["customer", "admin", "super_admin", "outlet_manager", "delivery_partner", "support_staff"],
      default: "customer",
    },
    managedOutletId: { type: Schema.Types.ObjectId, ref: "Outlet", default: null },
    walletBalance: { type: Number, default: 0, min: 0 },
    rewardPoints: { type: Number, default: 0, min: 0 },
    loyaltyTier: { type: String, enum: ["Bronze", "Silver", "Gold", "Royal"], default: "Bronze" },
    referralCode: { type: String, unique: true, sparse: true },
    referredBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    dateOfBirth: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    isBlocked: { type: Boolean, default: false },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);
userSchema.index({ role: 1, isActive: 1 });

/* 2. RefreshToken */
const refreshTokenSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    userAgent: { type: String, default: "" },
    ipAddress: { type: String, default: "" },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

/* 3. Address */
const addressSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    label: { type: String, enum: ["Home", "Work", "Other"], default: "Home" },
    recipientName: { type: String, trim: true },
    phone: { type: String, trim: true },
    houseFlat: { type: String, required: true, trim: true },
    streetArea: { type: String, required: true, trim: true },
    landmark: { type: String, trim: true, default: "" },
    city: { type: String, required: true, trim: true },
    state: { type: String, default: "" },
    pincode: { type: String, required: true, trim: true },
    location: {
      type: { type: String, enum: ["Point"], default: "Point" },
      coordinates: { type: [Number], default: [0, 0] }, // [lng, lat]
    },
    isDefault: { type: Boolean, default: false },
    source: { type: String, enum: ["GPS", "MANUAL", "MAP"], default: "MANUAL" },
  },
  { timestamps: true }
);
addressSchema.index({ location: "2dsphere" });

/* 4. Outlet (5 independent outlets in one city) */
const outletSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    phone: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    addressLine: { type: String, required: true },
    area: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, default: "Madhya Pradesh", trim: true },
    pincode: { type: String, required: true },
    mapsUrl: { type: String, default: "", trim: true },
    managerName: { type: String, default: "", trim: true },
    managerPhone: { type: String, default: "", trim: true },
    location: {
      type: { type: String, enum: ["Point"], default: "Point" },
      coordinates: { type: [Number], required: true }, // [lng, lat]
    },
    deliveryRadiusKm: { type: Number, default: 10, min: 1, max: 30 },
    useCustomDeliverySlabs: { type: Boolean, default: false },
    maxAutoDeliveryKm: { type: Number, default: 10, min: 1, max: 50 },
    deliverySlabs: [
      {
        label: { type: String, required: true, trim: true },
        minKm: { type: Number, required: true, min: 0 },
        maxKm: { type: Number, required: true, min: 0 },
        feeInr: { type: Number, required: true, min: 0 },
        isActive: { type: Boolean, default: true },
      },
    ],
    avgPrepTimeMins: { type: Number, default: 25, min: 5 },
    openingTime: { type: String, default: "10:00" },
    closingTime: { type: String, default: "23:00" },
    open24Hours: { type: Boolean, default: false },
    closureReason: { type: String, default: "", trim: true },
    temporaryClosedUntil: { type: Date, default: null },
    weeklySchedule: [
      {
        day: { type: String, trim: true },
        open: { type: String, default: "10:00" },
        close: { type: String, default: "23:00" },
        isClosed: { type: Boolean, default: false },
      },
    ],
    isOpen: { type: Boolean, default: true },
    isAcceptingOrders: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
    locationVerified: { type: Boolean, default: false },
    locationStatus: {
      type: String,
      enum: ["NEEDS_VERIFICATION", "VERIFIED"],
      default: "NEEDS_VERIFICATION",
    },
    managerId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    rating: { type: Number, default: 4.5, min: 0, max: 5 },
    totalOrders: { type: Number, default: 0 },
  },
  { timestamps: true }
);
outletSchema.index({ location: "2dsphere" });
outletSchema.index({ isActive: 1, isOpen: 1, isAcceptingOrders: 1 });

/* 5. Category */
const categorySchema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    description: { type: String, default: "" },
    image: { type: String, default: "" },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

/* 6. Product (100% Pure Vegetarian) */
const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true, index: true },
    description: { type: String, default: "" },
    ingredients: [{ type: String, trim: true }],
    images: [{ type: String }],
    price: { type: Number, required: true, min: 0 },
    discountPrice: { type: Number, default: null, min: 0 },
    isPureVeg: { type: Boolean, default: true, immutable: true },
    spiceLevel: { type: String, enum: ["Mild", "Medium", "Spicy", "Royal Hot"], default: "Medium" },
    servingSize: { type: String, default: "Serves 1" },
    prepTimeMins: { type: Number, default: 20 },
    tags: [{ type: String, trim: true }],
    addOns: [
      {
        name: { type: String, required: true },
        price: { type: Number, required: true, min: 0 },
        isAvailable: { type: Boolean, default: true },
      },
    ],
    variants: [
      {
        label: { type: String, required: true },
        price: { type: Number, required: true, min: 0 },
        isAvailable: { type: Boolean, default: true },
      },
    ],
    isBestseller: { type: Boolean, default: false },
    isPopular: { type: Boolean, default: false },
    isRecommended: { type: Boolean, default: false },
    isNewArrival: { type: Boolean, default: false },
    isAvailable: { type: Boolean, default: true },
    rating: { type: Number, default: 4.6, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);
productSchema.index({ name: "text", description: "text", tags: "text", ingredients: "text" });
productSchema.index({ isAvailable: 1, isBestseller: 1, isPopular: 1, isNewArrival: 1 });
productSchema.index({ price: 1, discountPrice: 1 });
productSchema.index({ rating: -1, ratingCount: -1 });
productSchema.index({ createdAt: -1 });

/* 7. Inventory (Outlet-specific pricing & availability) */
const inventorySchema = new Schema(
  {
    outletId: { type: Schema.Types.ObjectId, ref: "Outlet", required: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    stockQty: { type: Number, default: 50, min: 0 },
    lowStockThreshold: { type: Number, default: 10, min: 0 },
    outletPrice: { type: Number, default: null, min: 0 },
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true }
);
inventorySchema.index({ outletId: 1, productId: 1 }, { unique: true });

module.exports = {
  User: mongoose.models.User || mongoose.model("User", userSchema),
  RefreshToken: mongoose.models.RefreshToken || mongoose.model("RefreshToken", refreshTokenSchema),
  Address: mongoose.models.Address || mongoose.model("Address", addressSchema),
  Outlet: mongoose.models.Outlet || mongoose.model("Outlet", outletSchema),
  Category: mongoose.models.Category || mongoose.model("Category", categorySchema),
  Product: mongoose.models.Product || mongoose.model("Product", productSchema),
  Inventory: mongoose.models.Inventory || mongoose.model("Inventory", inventorySchema),
};
