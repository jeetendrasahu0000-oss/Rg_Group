const mongoose = require("mongoose");

const { Schema } = mongoose;

const MEDIA_FOLDERS = [
  "rg-biryani-king/banners",
  "rg-biryani-king/products",
  "rg-biryani-king/categories",
  "rg-biryani-king/outlets",
  "rg-biryani-king/offers",
  "rg-biryani-king/general",
];

/* 22. HeroBanner (Admin-controlled responsive desktop/mobile carousel slides) */
const heroBannerSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    subtitle: { type: String, default: "", maxlength: 300 },
    badgeText: { type: String, default: "100% Pure Vegetarian", maxlength: 60 },
    buttonText: { type: String, default: "Explore Menu", maxlength: 40 },
    buttonLink: { type: String, default: "/menu", maxlength: 240 },
    desktopImage: { type: String, default: "" },
    desktopPublicId: { type: String, default: "" },
    mobileImage: { type: String, default: "" },
    mobilePublicId: { type: String, default: "" },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
    startsAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);
heroBannerSchema.index({ isActive: 1, sortOrder: 1 });

/* 23. HomepageSection (Visibility & order control) */
const homepageSectionSchema = new Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      enum: [
        "announcement",
        "hero",
        "categories",
        "offers",
        "bestsellers",
        "collections",
        "outlets",
        "testimonials",
      ],
    },
    title: { type: String, required: true },
    subtitle: { type: String, default: "" },
    isVisible: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

/* 24. WebsiteSettings (Singleton site branding, contact, social, footer & policies) */
const websiteSettingsSchema = new Schema(
  {
    key: { type: String, default: "default", unique: true },
    brandName: { type: String, default: "RG Biryani King" },
    tagline: { type: String, default: "100% Pure Vegetarian Royal Kitchen" },
    logoUrl: { type: String, default: "" },
    logoPublicId: { type: String, default: "" },
    faviconUrl: { type: String, default: "" },
    announcementBar: {
      enabled: { type: Boolean, default: false },
      text: { type: String, default: "" },
      link: { type: String, default: "/menu" },
    },
    contactPhone: { type: String, default: "" },
    contactEmail: { type: String, default: "" },
    contactAddress: { type: String, default: "" },
    supportHours: { type: String, default: "10:00 AM - 11:00 PM" },
    socialLinks: {
      instagram: { type: String, default: "" },
      facebook: { type: String, default: "" },
      youtube: { type: String, default: "" },
      whatsapp: { type: String, default: "" },
    },
    footerAbout: { type: String, default: "" },
    copyrightText: { type: String, default: "RG Biryani King. All rights reserved." },
    policies: {
      privacy: { type: String, default: "" },
      terms: { type: String, default: "" },
      refund: { type: String, default: "" },
    },
    deliveryPricing: {
      taxFlatInr: { type: Number, default: 0, min: 0 },
      packagingFeeInr: { type: Number, default: 0, min: 0 },
      freeDeliveryThreshold: { type: Number, default: 499, min: 0 },
      maxAutoDeliveryKm: { type: Number, default: 10, min: 1, max: 50 },
      baseDeliveryFee: { type: Number, default: 29, min: 0 },
      freeRadiusKm: { type: Number, default: 3, min: 0 },
      perKmFee: { type: Number, default: 10, min: 0 },
      maxDeliveryFee: { type: Number, default: 69, min: 0 },
      deliverySlabs: [
        {
          label: { type: String, required: true, trim: true },
          minKm: { type: Number, required: true, min: 0 },
          maxKm: { type: Number, required: true, min: 0 },
          feeInr: { type: Number, required: true, min: 0 },
          isActive: { type: Boolean, default: true },
        },
      ],
    },
  },
  { timestamps: true }
);

/* 25. MediaAsset (Cloudinary Media Library metadata) */
const mediaAssetSchema = new Schema(
  {
    filename: { type: String, required: true, trim: true },
    folder: { type: String, enum: MEDIA_FOLDERS, default: "rg-biryani-king/general", index: true },
    publicId: { type: String, required: true, unique: true },
    secureUrl: { type: String, required: true },
    format: { type: String, default: "" },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    bytes: { type: Number, default: 0 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);
mediaAssetSchema.index({ filename: "text" });

/* 26. PromotionalCampaign (Scheduled promotional offer banners) */
const promotionalCampaignSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, default: "" },
    bannerImage: { type: String, default: "" },
    publicId: { type: String, default: "" },
    ctaText: { type: String, default: "Order Now" },
    ctaLink: { type: String, default: "/menu" },
    couponCode: { type: String, default: "", uppercase: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    startsAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = {
  MEDIA_FOLDERS,
  HeroBanner: mongoose.models.HeroBanner || mongoose.model("HeroBanner", heroBannerSchema),
  HomepageSection:
    mongoose.models.HomepageSection || mongoose.model("HomepageSection", homepageSectionSchema),
  WebsiteSettings:
    mongoose.models.WebsiteSettings || mongoose.model("WebsiteSettings", websiteSettingsSchema),
  MediaAsset: mongoose.models.MediaAsset || mongoose.model("MediaAsset", mediaAssetSchema),
  PromotionalCampaign:
    mongoose.models.PromotionalCampaign ||
    mongoose.model("PromotionalCampaign", promotionalCampaignSchema),
};
