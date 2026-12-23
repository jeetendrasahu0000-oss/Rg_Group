const mongoose = require("mongoose");

const { Schema } = mongoose;

/* 27. LoyaltyConfig (Singleton admin-configurable 5-tier membership rules) */
const loyaltyTierDefSchema = new Schema(
  {
    key: {
      type: String,
      enum: ["regular", "silver", "gold", "platinum", "diamond"],
      required: true,
    },
    name: { type: String, required: true },
    minOrders: { type: Number, required: true, min: 0 },
    maxOrders: { type: Number, default: null },
    giftTitle: { type: String, default: "" },
    giftDescription: { type: String, default: "" },
    benefits: [{ type: String }],
    isAvailable: { type: Boolean, default: true },
  },
  { _id: false }
);

const loyaltyConfigSchema = new Schema(
  {
    key: { type: String, default: "default", unique: true },
    tiers: [loyaltyTierDefSchema],
  },
  { timestamps: true }
);

/* 28. LoyaltyRewardGrant (Tracks achieved tier rewards & WhatsApp outreach status) */
const loyaltyRewardGrantSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tierKey: {
      type: String,
      enum: ["silver", "gold", "platinum", "diamond"],
      required: true,
    },
    tierName: { type: String, required: true },
    completedOrdersAtGrant: { type: Number, required: true },
    giftTitle: { type: String, default: "" },
    giftDescription: { type: String, default: "" },
    customerMobile: { type: String, default: "" },
    status: {
      type: String,
      enum: ["EARNED", "CONTACTED", "APPROVED", "DELIVERED", "REDEEMED"],
      default: "EARNED",
      index: true,
    },
    staffNotes: { type: String, default: "" },
    achievedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
loyaltyRewardGrantSchema.index({ userId: 1, tierKey: 1 }, { unique: true });

/* 29. FranchisePackage (Editable ₹2L–₹5L investment packages) */
const franchisePackageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    priceInr: { type: Number, required: true, min: 50000 },
    tagline: { type: String, default: "" },
    spaceRequired: { type: String, default: "150–300 sq ft" },
    staffRequired: { type: String, default: "2–4 staff" },
    setupTimeline: { type: String, default: "20–30 days" },
    image: { type: String, default: "" },
    publicId: { type: String, default: "" },
    includedEquipment: [{ type: String }],
    kitchenSetup: [{ type: String }],
    brandingMaterials: [{ type: String }],
    furniture: [{ type: String }],
    training: [{ type: String }],
    initialInventory: [{ type: String }],
    marketingSupport: [{ type: String }],
    technicalSupport: [{ type: String }],
    benefits: [{ type: String }],
    terms: { type: String, default: "" },
    isAvailable: { type: Boolean, default: true },
    isPopular: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

/* 30. FranchiseEnquiry */
const franchiseEnquirySchema = new Schema(
  {
    enquiryNumber: { type: String, required: true, unique: true, uppercase: true },
    fullName: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, trim: true },
    whatsapp: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    preferredLocation: { type: String, trim: true, default: "" },
    availableInvestment: { type: String, required: true, trim: true },
    commercialSpace: { type: String, trim: true, default: "" },
    experience: { type: String, trim: true, default: "" },
    preferredPackageId: { type: Schema.Types.ObjectId, ref: "FranchisePackage", default: null },
    preferredPackageName: { type: String, default: "Custom Package" },
    requirements: { type: String, maxlength: 1500, default: "" },
    status: {
      type: String,
      enum: ["NEW", "CONTACTED", "MEETING_SCHEDULED", "APPROVED", "REJECTED"],
      default: "NEW",
      index: true,
    },
    meetingDate: { type: Date, default: null },
    internalNotes: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = {
  LoyaltyConfig:
    mongoose.models.LoyaltyConfig || mongoose.model("LoyaltyConfig", loyaltyConfigSchema),
  LoyaltyRewardGrant:
    mongoose.models.LoyaltyRewardGrant ||
    mongoose.model("LoyaltyRewardGrant", loyaltyRewardGrantSchema),
  FranchisePackage:
    mongoose.models.FranchisePackage ||
    mongoose.model("FranchisePackage", franchisePackageSchema),
  FranchiseEnquiry:
    mongoose.models.FranchiseEnquiry ||
    mongoose.model("FranchiseEnquiry", franchiseEnquirySchema),
};
