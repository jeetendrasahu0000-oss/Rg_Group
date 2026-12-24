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
    description: { type: String, default: "", maxlength: 600 },
    badgeText: { type: String, default: "100% Pure Vegetarian", maxlength: 60 },
    buttonText: { type: String, default: "Explore Menu", maxlength: 40 },
    buttonLink: { type: String, default: "/menu", maxlength: 240 },
    desktopImage: { type: String, default: "" },
    desktopPublicId: { type: String, default: "" },
    mobileImage: { type: String, default: "" },
    mobilePublicId: { type: String, default: "" },
    priority: { type: Number, default: 0 },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
    startsAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    startTime: { type: String, default: "" },
    endTime: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);
heroBannerSchema.index({ isActive: 1, priority: -1, sortOrder: 1 });

/* 23. HomepageSection (Visibility, order, copy, products, categories & image control) */
const homepageSectionSchema = new Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      enum: [
        "announcement",
        "hero",
        "popular_biryani",
        "categories",
        "offers",
        "bestsellers",
        "recommended",
        "new_arrivals",
        "special_combos",
        "thali_specials",
        "collections",
        "outlets",
        "why_choose",
        "testimonials",
        "app_download",
        "newsletter",
      ],
    },
    title: { type: String, required: true },
    subtitle: { type: String, default: "" },
    isVisible: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    imageUrl: { type: String, default: "" },
    imagePublicId: { type: String, default: "" },
    ctaText: { type: String, default: "" },
    ctaLink: { type: String, default: "" },
    productIds: [{ type: Schema.Types.ObjectId, ref: "Product" }],
    categoryIds: [{ type: Schema.Types.ObjectId, ref: "Category" }],
  },
  { timestamps: true }
);

/* 24. WebsiteSettings (Singleton site branding, contact, social, footer, SEO, about, FAQs & policies) */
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
    whatsappNumber: { type: String, default: "" },
    contactEmail: { type: String, default: "" },
    contactAddress: { type: String, default: "" },
    googleMapsUrl: { type: String, default: "" },
    supportHours: { type: String, default: "10:00 AM - 11:00 PM" },
    socialLinks: {
      instagram: { type: String, default: "" },
      facebook: { type: String, default: "" },
      youtube: { type: String, default: "" },
      whatsapp: { type: String, default: "" },
    },
    aboutContent: {
      story: { type: String, default: "" },
      aboutText: { type: String, default: "" },
      mission: { type: String, default: "" },
      vision: { type: String, default: "" },
      pureVegCommitment: { type: String, default: "" },
      qualityFreshness: { type: String, default: "" },
      foodPreparation: { type: String, default: "" },
      bannerImage: { type: String, default: "" },
      videoUrl: { type: String, default: "" },
    },
    seo: {
      title: { type: String, default: "RG Biryani King | 100% Pure Veg Royal Biryani Delivery" },
      description: {
        type: String,
        default:
          "Order authentic 100% pure vegetarian dum biryanis, dosas, idlis, lassis, combos and maharaja thalis from RG Biryani King.",
      },
      keywords: { type: String, default: "pure veg biryani, RG Biryani King, Indore biryani, vegetarian food delivery" },
      ogImage: { type: String, default: "" },
      faviconUrl: { type: String, default: "" },
      googleAnalyticsId: { type: String, default: "" },
      allowIndexing: { type: Boolean, default: true },
    },
    footerAbout: { type: String, default: "" },
    footerLinks: {
      quickLinks: [{ label: String, url: String }],
      supportLinks: [{ label: String, url: String }],
      legalLinks: [{ label: String, url: String }],
    },
    copyrightText: { type: String, default: "RG Biryani King. All rights reserved." },
    faqs: [
      {
        question: { type: String, required: true, trim: true },
        answer: { type: String, required: true, trim: true },
        isActive: { type: Boolean, default: true },
        sortOrder: { type: Number, default: 0 },
      },
    ],
    policies: {
      privacy: { type: String, default: "" },
      terms: { type: String, default: "" },
      refund: { type: String, default: "" },
      shipping: { type: String, default: "" },
      disclaimer: { type: String, default: "" },
      cookie: { type: String, default: "" },
      returnPolicy: { type: String, default: "" },
      paymentPolicy: { type: String, default: "" },
      loyaltyTerms: { type: String, default: "" },
      couponTerms: { type: String, default: "" },
      accessibility: { type: String, default: "" },
      supportPolicy: { type: String, default: "" },
    },
    deliveryPricing: {
      platformFeeInr: { type: Number, default: 4, min: 0 },
      taxFlatInr: { type: Number, default: 6, min: 0 },
      packagingFeeInr: { type: Number, default: 7, min: 0 },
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

/* 27. PolicyDocument (Versioned legal/policy pages with full audit history) */
const policyDocumentSchema = new Schema(
  {
    slug: { type: String, required: true, trim: true, lowercase: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    version: { type: Number, required: true, min: 1, default: 1 },
    status: { type: String, enum: ["DRAFT", "PUBLISHED", "ARCHIVED"], default: "DRAFT", index: true },
    content: { type: String, required: true, maxlength: 50000 },
    changeNote: { type: String, default: "", maxlength: 400 },
    publishedAt: { type: Date, default: null },
    publishedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);
policyDocumentSchema.index({ slug: 1, version: -1 });

/* 28. ContactInquiry (Public Contact Us form submissions visible in Central Admin Support) */
const contactInquirySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, default: "", trim: true, lowercase: true, maxlength: 160 },
    phone: { type: String, default: "", trim: true, maxlength: 20 },
    subject: { type: String, default: "General Enquiry", trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    status: { type: String, enum: ["OPEN", "IN_PROGRESS", "RESOLVED"], default: "OPEN", index: true },
    adminNote: { type: String, default: "", maxlength: 1000 },
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

/* 29. NewsletterSubscriber (Footer newsletter persistence) */
const newsletterSubscriberSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 160 },
    isActive: { type: Boolean, default: true },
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
  PolicyDocument:
    mongoose.models.PolicyDocument || mongoose.model("PolicyDocument", policyDocumentSchema),
  ContactInquiry:
    mongoose.models.ContactInquiry || mongoose.model("ContactInquiry", contactInquirySchema),
  NewsletterSubscriber:
    mongoose.models.NewsletterSubscriber ||
    mongoose.model("NewsletterSubscriber", newsletterSubscriberSchema),
};
