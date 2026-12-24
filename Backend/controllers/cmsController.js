const cloudinary = require("../config/cloudinary");
const {
  MEDIA_FOLDERS,
  HeroBanner,
  HomepageSection,
  WebsiteSettings,
  MediaAsset,
  PromotionalCampaign,
  PolicyDocument,
  ContactInquiry,
  NewsletterSubscriber,
  Product,
  Category,
} = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { sendContactInquiryEmail } = require("../services/web3formsService");
const { env } = require("../config/env");

const hasCloudinary = () =>
  Boolean(env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret);

/** Strip dangerous HTML/script payloads from admin-entered CMS text */
const sanitizeText = (val = "") =>
  String(val || "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "")
    .trim();

const computeBannerStatus = (b, now = new Date()) => {
  if (!b.isActive) return "PAUSED";
  if (b.startsAt && new Date(b.startsAt) > now) return "SCHEDULED";
  if (b.expiresAt && new Date(b.expiresAt) < now) return "EXPIRED";
  return "ACTIVE";
};

const DEFAULT_SECTIONS = [
  { key: "announcement", title: "Announcement Bar", isVisible: true, sortOrder: 1 },
  { key: "hero", title: "Hero Banners", isVisible: true, sortOrder: 2 },
  { key: "categories", title: "Explore by Category", isVisible: true, sortOrder: 3 },
  { key: "popular_biryani", title: "Popular Biryani", subtitle: "Hand-crafted saffron dum biryanis", isVisible: true, sortOrder: 4 },
  { key: "bestsellers", title: "Best Sellers", subtitle: "Most loved pure veg royal dishes", isVisible: true, sortOrder: 5 },
  { key: "recommended", title: "Recommended For You", subtitle: "Chef-selected pure veg favourites", isVisible: true, sortOrder: 6 },
  { key: "new_arrivals", title: "New Arrivals", subtitle: "Fresh additions from our royal kitchen", isVisible: true, sortOrder: 7 },
  { key: "special_combos", title: "Special Combos", subtitle: "Curated value meals for individuals & families", isVisible: true, sortOrder: 8 },
  { key: "thali_specials", title: "Thali Specials", subtitle: "Complete royal vegetarian platters", isVisible: true, sortOrder: 9 },
  { key: "offers", title: "Promotional Offers & Coupons", isVisible: true, sortOrder: 10 },
  { key: "collections", title: "Popular Collections", isVisible: true, sortOrder: 11 },
  { key: "why_choose", title: "Why Choose RG Biryani King", subtitle: "100% Pure Veg • Fresh Dum Handis • Sealed Packaging", isVisible: true, sortOrder: 12 },
  { key: "outlets", title: "Five City Outlets", isVisible: true, sortOrder: 13 },
  { key: "testimonials", title: "Customer Reviews", isVisible: true, sortOrder: 14 },
  { key: "app_download", title: "Install RG Biryani King App", subtitle: "Faster ordering, live tracking & order alerts", isVisible: true, sortOrder: 15 },
  { key: "newsletter", title: "Stay Connected With Us", subtitle: "Updates on new dishes, combos & offers", isVisible: true, sortOrder: 16 },
];

const ensureDefaultSections = async () => {
  const existing = await HomepageSection.find({}).select("key").lean();
  const keys = new Set(existing.map((s) => s.key));
  const missing = DEFAULT_SECTIONS.filter((s) => !keys.has(s.key));
  if (missing.length > 0) {
    await HomepageSection.insertMany(missing, { ordered: false }).catch(() => {});
  }
};

const ensureSettings = async () => {
  let settings = await WebsiteSettings.findOne({ key: "default" });
  if (!settings) {
    settings = await WebsiteSettings.create({ key: "default" });
  }
  return settings;
};

/* ---- PUBLIC SITE CONTENT ---- */
const getPublicSiteContent = async (_req, res, next) => {
  try {
    await ensureDefaultSections();
    const now = new Date();

    const activeDateFilter = {
      isActive: true,
      $and: [
        { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
        { $or: [{ expiresAt: null }, { expiresAt: { $gte: now } }] },
      ],
    };

    const [heroBanners, sections, settings, campaigns] = await Promise.all([
      HeroBanner.find(activeDateFilter).sort({ sortOrder: 1, createdAt: -1 }).lean(),
      HomepageSection.find({}).sort({ sortOrder: 1 }).lean(),
      ensureSettings(),
      PromotionalCampaign.find(activeDateFilter).sort({ sortOrder: 1, createdAt: -1 }).lean(),
    ]);

    return sendSuccess(res, {
      site: {
        heroBanners,
        sections,
        settings,
        campaigns,
      },
    });
  } catch (err) {
    next(err);
  }
};

/* ---- CLOUDINARY MEDIA LIBRARY ---- */
const uploadMedia = async (req, res, next) => {
  try {
    if (!hasCloudinary()) {
      return sendError(
        res,
        "Cloudinary credentials are missing in Backend/.env.",
        503
      );
    }
    if (!req.file) {
      return sendError(res, "Please select an image file to upload.", 400);
    }

    const folder = MEDIA_FOLDERS.includes(req.body?.folder)
      ? req.body.folder
      : "rg-biryani-king/general";

    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: "image",
          transformation: [{ quality: "auto", fetch_format: "auto" }],
        },
        (err, resData) => (err ? reject(err) : resolve(resData))
      );
      stream.end(req.file.buffer);
    });

    const asset = await MediaAsset.create({
      filename: req.file.originalname || result.public_id,
      folder,
      publicId: result.public_id,
      secureUrl: result.secure_url,
      format: result.format || "",
      width: result.width || 0,
      height: result.height || 0,
      bytes: result.bytes || req.file.size || 0,
      uploadedBy: req.user.id,
    });

    return sendSuccess(res, { asset }, "Image uploaded to Cloudinary.", 201);
  } catch (err) {
    next(err);
  }
};

const listMedia = async (req, res, next) => {
  try {
    const { folder, q = "" } = req.query;
    const filter = {};
    if (folder && folder !== "all") filter.folder = folder;
    if (String(q).trim()) {
      const safe = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.filename = new RegExp(safe, "i");
    }

    const assets = await MediaAsset.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, { assets, folders: MEDIA_FOLDERS });
  } catch (err) {
    next(err);
  }
};

const deleteMedia = async (req, res, next) => {
  try {
    const asset = await MediaAsset.findById(req.params.id);
    if (!asset) return sendError(res, "Media asset not found.", 404);

    // Check whether this URL or publicId is currently in use anywhere
    const url = asset.secureUrl;
    const pid = asset.publicId;
    const [inBanner, inProduct, inCategory, inCampaign, inSettings] = await Promise.all([
      HeroBanner.countDocuments({
        $or: [{ desktopImage: url }, { mobileImage: url }, { desktopPublicId: pid }, { mobilePublicId: pid }],
      }),
      Product.countDocuments({ images: url }),
      Category.countDocuments({ image: url }),
      PromotionalCampaign.countDocuments({ $or: [{ bannerImage: url }, { publicId: pid }] }),
      WebsiteSettings.countDocuments({
        $or: [{ logoUrl: url }, { faviconUrl: url }, { logoPublicId: pid }],
      }),
    ]);

    const totalUses = inBanner + inProduct + inCategory + inCampaign + inSettings;
    if (totalUses > 0) {
      return sendError(
        res,
        `Cannot delete: this image is currently used in ${totalUses} active item(s). Replace it there first.`,
        409
      );
    }

    if (hasCloudinary() && asset.publicId) {
      await cloudinary.uploader.destroy(asset.publicId).catch(() => {});
    }

    await MediaAsset.deleteOne({ _id: asset._id });
    return sendSuccess(res, {}, "Media asset deleted.");
  } catch (err) {
    next(err);
  }
};

/* ---- HERO BANNERS CRUD ---- */
const listBanners = async (_req, res, next) => {
  try {
    const raw = await HeroBanner.find({}).sort({ priority: -1, sortOrder: 1, createdAt: -1 }).lean();
    const now = new Date();
    const banners = raw.map((b) => ({ ...b, computedStatus: computeBannerStatus(b, now) }));
    return sendSuccess(res, { banners });
  } catch (err) {
    next(err);
  }
};

const createBanner = async (req, res, next) => {
  try {
    const {
      title,
      subtitle = "",
      description = "",
      badgeText = "100% Pure Vegetarian",
      buttonText = "Explore Menu",
      buttonLink = "/menu",
      desktopImage = "",
      desktopPublicId = "",
      mobileImage = "",
      mobilePublicId = "",
      priority = 0,
      sortOrder = 0,
      isActive = true,
      startsAt = null,
      expiresAt = null,
      startTime = "",
      endTime = "",
    } = req.body || {};

    if (!title || String(title).trim().length < 2) {
      return sendError(res, "Banner title is required.", 400);
    }

    const banner = await HeroBanner.create({
      title: sanitizeText(title),
      subtitle: sanitizeText(subtitle),
      description: sanitizeText(description),
      badgeText: sanitizeText(badgeText),
      buttonText: sanitizeText(buttonText),
      buttonLink: sanitizeText(buttonLink) || "/menu",
      desktopImage,
      desktopPublicId,
      mobileImage,
      mobilePublicId,
      priority: Number(priority) || 0,
      sortOrder: Number(sortOrder) || 0,
      isActive: Boolean(isActive),
      startsAt: startsAt ? new Date(startsAt) : null,
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      startTime: String(startTime || "").trim(),
      endTime: String(endTime || "").trim(),
      createdBy: req.user.id,
    });

    return sendSuccess(res, { banner }, "Hero banner created.", 201);
  } catch (err) {
    next(err);
  }
};

const duplicateBanner = async (req, res, next) => {
  try {
    const src = await HeroBanner.findById(req.params.id).lean();
    if (!src) return sendError(res, "Banner not found.", 404);
    const { _id, createdAt, updatedAt, __v, ...rest } = src;
    const banner = await HeroBanner.create({
      ...rest,
      title: `${src.title} (Copy)`.slice(0, 140),
      isActive: false,
      createdBy: req.user.id,
    });
    return sendSuccess(res, { banner }, "Banner duplicated (saved as paused).", 201);
  } catch (err) {
    next(err);
  }
};

const updateBanner = async (req, res, next) => {
  try {
    const allowed = [
      "title",
      "subtitle",
      "description",
      "badgeText",
      "buttonText",
      "buttonLink",
      "desktopImage",
      "desktopPublicId",
      "mobileImage",
      "mobilePublicId",
      "priority",
      "sortOrder",
      "isActive",
      "startsAt",
      "expiresAt",
      "startTime",
      "endTime",
    ];
    const updates = {};
    allowed.forEach((k) => {
      if (req.body?.[k] !== undefined) {
        updates[k] = ["title", "subtitle", "description", "badgeText", "buttonText", "buttonLink"].includes(k)
          ? sanitizeText(req.body[k])
          : req.body[k];
      }
    });
    if (updates.startsAt === "") updates.startsAt = null;
    if (updates.expiresAt === "") updates.expiresAt = null;

    const banner = await HeroBanner.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );
    if (!banner) return sendError(res, "Banner not found.", 404);
    return sendSuccess(res, { banner }, "Hero banner updated.");
  } catch (err) {
    next(err);
  }
};

const deleteBanner = async (req, res, next) => {
  try {
    const deleted = await HeroBanner.findByIdAndDelete(req.params.id);
    if (!deleted) return sendError(res, "Banner not found.", 404);
    return sendSuccess(res, {}, "Hero banner deleted.");
  } catch (err) {
    next(err);
  }
};

/* ---- HOMEPAGE SECTIONS ---- */
const listSections = async (_req, res, next) => {
  try {
    await ensureDefaultSections();
    const sections = await HomepageSection.find({}).sort({ sortOrder: 1 }).lean();
    return sendSuccess(res, { sections });
  } catch (err) {
    next(err);
  }
};

const updateSection = async (req, res, next) => {
  try {
    const updates = {};
    [
      "title",
      "subtitle",
      "isVisible",
      "sortOrder",
      "imageUrl",
      "imagePublicId",
      "ctaText",
      "ctaLink",
      "productIds",
      "categoryIds",
    ].forEach((k) => {
      if (req.body?.[k] !== undefined) {
        updates[k] = ["title", "subtitle", "ctaText", "ctaLink"].includes(k)
          ? sanitizeText(req.body[k])
          : req.body[k];
      }
    });
    const section = await HomepageSection.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: "after" }
    );
    if (!section) return sendError(res, "Section not found.", 404);
    return sendSuccess(res, { section }, "Section updated.");
  } catch (err) {
    next(err);
  }
};

/* ---- WEBSITE SETTINGS ---- */
const getSettings = async (_req, res, next) => {
  try {
    const settings = await ensureSettings();
    return sendSuccess(res, { settings });
  } catch (err) {
    next(err);
  }
};

const updateSettings = async (req, res, next) => {
  try {
    const allowed = [
      "brandName",
      "tagline",
      "logoUrl",
      "logoPublicId",
      "faviconUrl",
      "announcementBar",
      "contactPhone",
      "whatsappNumber",
      "contactEmail",
      "contactAddress",
      "googleMapsUrl",
      "supportHours",
      "socialLinks",
      "aboutContent",
      "seo",
      "footerAbout",
      "footerLinks",
      "copyrightText",
      "faqs",
      "policies",
    ];
    const updates = {};
    allowed.forEach((k) => {
      if (req.body?.[k] !== undefined) updates[k] = req.body[k];
    });

    // Sanitize about content fields
    if (updates.aboutContent && typeof updates.aboutContent === "object") {
      const cleanAbout = {};
      Object.entries(updates.aboutContent).forEach(([k, v]) => {
        cleanAbout[k] = typeof v === "string" ? sanitizeText(v) : v;
      });
      updates.aboutContent = cleanAbout;
    }

    const settings = await WebsiteSettings.findOneAndUpdate(
      { key: "default" },
      { $set: updates },
      { upsert: true, returnDocument: "after" }
    );
    return sendSuccess(res, { settings }, "Website settings saved.");
  } catch (err) {
    next(err);
  }
};

/* ---- VERSIONED POLICY DOCUMENTS ---- */
const POLICY_CATALOG = [
  { slug: "terms", title: "Terms & Conditions" },
  { slug: "privacy", title: "Privacy Policy" },
  { slug: "refund", title: "Refund & Cancellation Policy" },
  { slug: "shipping", title: "Shipping & Delivery Policy" },
  { slug: "disclaimer", title: "Disclaimer" },
  { slug: "cookie", title: "Cookie Policy" },
  { slug: "return-policy", title: "Food Order Issue & Return Policy" },
  { slug: "payment-policy", title: "Payment Policy" },
  { slug: "loyalty-terms", title: "Loyalty & Rewards Terms" },
  { slug: "coupon-terms", title: "Offers & Coupon Terms" },
  { slug: "accessibility", title: "Accessibility Statement" },
  { slug: "support-policy", title: "Customer Support Policy" },
];

const getPublicPolicyBySlug = async (req, res, next) => {
  try {
    const slug = String(req.params.slug || "").toLowerCase().trim();
    const doc = await PolicyDocument.findOne({ slug, status: "PUBLISHED" })
      .sort({ version: -1 })
      .lean();
    return sendSuccess(res, { policy: doc || null });
  } catch (err) {
    next(err);
  }
};

const listPolicyDocuments = async (_req, res, next) => {
  try {
    const docs = await PolicyDocument.find({}).sort({ slug: 1, version: -1 }).lean();
    return sendSuccess(res, { catalog: POLICY_CATALOG, policies: docs });
  } catch (err) {
    next(err);
  }
};

const savePolicyDraft = async (req, res, next) => {
  try {
    const slug = String(req.params.slug || req.body?.slug || "").toLowerCase().trim();
    const meta = POLICY_CATALOG.find((p) => p.slug === slug);
    if (!meta) return sendError(res, "Invalid policy slug.", 400);

    const content = sanitizeText(req.body?.content || "");
    if (!content) return sendError(res, "Policy content cannot be empty.", 400);

    const publishNow = Boolean(req.body?.publishNow);
    const changeNote = sanitizeText(req.body?.changeNote || "");

    const latest = await PolicyDocument.findOne({ slug }).sort({ version: -1 }).lean();
    const nextVersion = latest ? latest.version + 1 : 1;

    if (publishNow) {
      await PolicyDocument.updateMany(
        { slug, status: "PUBLISHED" },
        { $set: { status: "ARCHIVED" } }
      );
    }

    const doc = await PolicyDocument.create({
      slug,
      title: sanitizeText(req.body?.title || meta.title),
      version: nextVersion,
      status: publishNow ? "PUBLISHED" : "DRAFT",
      content,
      changeNote,
      publishedAt: publishNow ? new Date() : null,
      publishedBy: publishNow ? req.user.id : null,
      updatedBy: req.user.id,
    });

    return sendSuccess(
      res,
      { policy: doc },
      publishNow
        ? `${doc.title} v${doc.version} published.`
        : `${doc.title} v${doc.version} saved as draft.`,
      201
    );
  } catch (err) {
    next(err);
  }
};

const publishPolicyVersion = async (req, res, next) => {
  try {
    const doc = await PolicyDocument.findById(req.params.id);
    if (!doc) return sendError(res, "Policy version not found.", 404);

    await PolicyDocument.updateMany(
      { slug: doc.slug, status: "PUBLISHED" },
      { $set: { status: "ARCHIVED" } }
    );
    doc.status = "PUBLISHED";
    doc.publishedAt = new Date();
    doc.publishedBy = req.user.id;
    await doc.save();

    return sendSuccess(res, { policy: doc }, `${doc.title} v${doc.version} is now live.`);
  } catch (err) {
    next(err);
  }
};

/* ---- PUBLIC CONTACT US FORM -> CENTRAL ADMIN SUPPORT ---- */
const submitContactInquiry = async (req, res, next) => {
  try {
    const name = sanitizeText(req.body?.name || "");
    const email = String(req.body?.email || "").trim().toLowerCase();
    const phone = String(req.body?.phone || "").trim();
    const subject = sanitizeText(req.body?.subject || "General Enquiry");
    const message = sanitizeText(req.body?.message || "");

    if (name.length < 2) return sendError(res, "Please enter your full name.", 400);
    if (message.length < 5) return sendError(res, "Please enter your message.", 400);
    if (!email && !phone) {
      return sendError(res, "Please provide an email address or phone number.", 400);
    }

    const inquiry = await ContactInquiry.create({
      name,
      email,
      phone,
      subject,
      message,
      userId: req.user?.id || null,
    });

    const skipEmail = req.body?.skipEmail === true;
    const emailResult = skipEmail
      ? { sent: false, skippedByClient: true, reason: "Submitted directly from browser via Web3Forms." }
      : await sendContactInquiryEmail(inquiry).catch((e) => ({
          sent: false,
          reason: e?.message || "Email dispatch failed.",
        }));

    return sendSuccess(
      res,
      {
        inquiryId: inquiry._id,
        emailSent: Boolean(emailResult.sent),
        emailNote: emailResult.sent ? "Admin notified via Web3Forms." : emailResult.reason,
      },
      emailResult.sent
        ? "Thank you! Your message has been saved and emailed to RG Biryani King Support."
        : "Your message has been saved in Support!",
      201
    );
  } catch (err) {
    next(err);
  }
};

const listContactInquiries = async (_req, res, next) => {
  try {
    const inquiries = await ContactInquiry.find({}).sort({ createdAt: -1 }).limit(100).lean();
    return sendSuccess(res, { inquiries });
  } catch (err) {
    next(err);
  }
};

const updateContactInquiry = async (req, res, next) => {
  try {
    const updates = {};
    if (["OPEN", "IN_PROGRESS", "RESOLVED"].includes(req.body?.status)) {
      updates.status = req.body.status;
    }
    if (req.body?.adminNote !== undefined) {
      updates.adminNote = sanitizeText(req.body.adminNote);
    }
    const inquiry = await ContactInquiry.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: "after" }
    );
    if (!inquiry) return sendError(res, "Inquiry not found.", 404);
    return sendSuccess(res, { inquiry }, "Inquiry updated.");
  } catch (err) {
    next(err);
  }
};

const deleteContactInquiry = async (req, res, next) => {
  try {
    const deleted = await ContactInquiry.findByIdAndDelete(req.params.id);
    if (!deleted) return sendError(res, "Inquiry not found.", 404);
    return sendSuccess(res, {}, "Inquiry deleted.");
  } catch (err) {
    next(err);
  }
};

/* ---- PUBLIC NEWSLETTER ---- */
const subscribeNewsletter = async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendError(res, "Please enter a valid email address.", 400);
    }
    await NewsletterSubscriber.findOneAndUpdate(
      { email },
      { $set: { email, isActive: true } },
      { upsert: true }
    );
    return sendSuccess(res, {}, "Thank you for subscribing to RG Biryani King updates!", 201);
  } catch (err) {
    next(err);
  }
};

/* ---- PROMOTIONAL CAMPAIGNS ---- */
const listCampaigns = async (_req, res, next) => {
  try {
    const campaigns = await PromotionalCampaign.find({}).sort({ sortOrder: 1, createdAt: -1 }).lean();
    return sendSuccess(res, { campaigns });
  } catch (err) {
    next(err);
  }
};

const createCampaign = async (req, res, next) => {
  try {
    if (!req.body?.title) return sendError(res, "Campaign title is required.", 400);
    const campaign = await PromotionalCampaign.create({
      title: String(req.body.title).trim(),
      subtitle: req.body.subtitle || "",
      bannerImage: req.body.bannerImage || "",
      publicId: req.body.publicId || "",
      ctaText: req.body.ctaText || "Order Now",
      ctaLink: req.body.ctaLink || "/menu",
      couponCode: String(req.body.couponCode || "").toUpperCase(),
      sortOrder: Number(req.body.sortOrder) || 0,
      isActive: req.body.isActive !== false,
      startsAt: req.body.startsAt ? new Date(req.body.startsAt) : null,
      expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : null,
    });
    return sendSuccess(res, { campaign }, "Campaign created.", 201);
  } catch (err) {
    next(err);
  }
};

const deleteCampaign = async (req, res, next) => {
  try {
    const deleted = await PromotionalCampaign.findByIdAndDelete(req.params.id);
    if (!deleted) return sendError(res, "Campaign not found.", 404);
    return sendSuccess(res, {}, "Campaign deleted.");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getPublicSiteContent,
  getPublicPolicyBySlug,
  submitContactInquiry,
  subscribeNewsletter,
  uploadMedia,
  listMedia,
  deleteMedia,
  listBanners,
  createBanner,
  duplicateBanner,
  updateBanner,
  deleteBanner,
  listSections,
  updateSection,
  getSettings,
  updateSettings,
  listCampaigns,
  createCampaign,
  deleteCampaign,
  listPolicyDocuments,
  savePolicyDraft,
  publishPolicyVersion,
  listContactInquiries,
  updateContactInquiry,
  deleteContactInquiry,
};
