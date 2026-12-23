const cloudinary = require("../config/cloudinary");
const {
  MEDIA_FOLDERS,
  HeroBanner,
  HomepageSection,
  WebsiteSettings,
  MediaAsset,
  PromotionalCampaign,
  Product,
  Category,
} = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { env } = require("../config/env");

const hasCloudinary = () =>
  Boolean(env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret);

const DEFAULT_SECTIONS = [
  { key: "announcement", title: "Announcement Bar", isVisible: true, sortOrder: 1 },
  { key: "hero", title: "Hero Banners", isVisible: true, sortOrder: 2 },
  { key: "categories", title: "Explore by Category", isVisible: true, sortOrder: 3 },
  { key: "offers", title: "Feast Offers & Coupons", isVisible: true, sortOrder: 4 },
  { key: "bestsellers", title: "Best-Selling Dishes", isVisible: true, sortOrder: 5 },
  { key: "collections", title: "Popular Collections", isVisible: true, sortOrder: 6 },
  { key: "outlets", title: "Five City Outlets", isVisible: true, sortOrder: 7 },
  { key: "testimonials", title: "Verified Reviews", isVisible: true, sortOrder: 8 },
];

const ensureDefaultSections = async () => {
  const count = await HomepageSection.countDocuments({});
  if (count === 0) {
    await HomepageSection.insertMany(DEFAULT_SECTIONS);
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
    const banners = await HeroBanner.find({}).sort({ sortOrder: 1, createdAt: -1 }).lean();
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
      badgeText = "100% Pure Vegetarian",
      buttonText = "Explore Menu",
      buttonLink = "/menu",
      desktopImage = "",
      desktopPublicId = "",
      mobileImage = "",
      mobilePublicId = "",
      sortOrder = 0,
      isActive = true,
      startsAt = null,
      expiresAt = null,
    } = req.body || {};

    if (!title || String(title).trim().length < 2) {
      return sendError(res, "Banner title is required.", 400);
    }

    const banner = await HeroBanner.create({
      title: String(title).trim(),
      subtitle,
      badgeText,
      buttonText,
      buttonLink,
      desktopImage,
      desktopPublicId,
      mobileImage,
      mobilePublicId,
      sortOrder: Number(sortOrder) || 0,
      isActive: Boolean(isActive),
      startsAt: startsAt ? new Date(startsAt) : null,
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      createdBy: req.user.id,
    });

    return sendSuccess(res, { banner }, "Hero banner created.", 201);
  } catch (err) {
    next(err);
  }
};

const updateBanner = async (req, res, next) => {
  try {
    const allowed = [
      "title",
      "subtitle",
      "badgeText",
      "buttonText",
      "buttonLink",
      "desktopImage",
      "desktopPublicId",
      "mobileImage",
      "mobilePublicId",
      "sortOrder",
      "isActive",
      "startsAt",
      "expiresAt",
    ];
    const updates = {};
    allowed.forEach((k) => {
      if (req.body?.[k] !== undefined) updates[k] = req.body[k];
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
    ["title", "subtitle", "isVisible", "sortOrder"].forEach((k) => {
      if (req.body?.[k] !== undefined) updates[k] = req.body[k];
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
      "contactEmail",
      "contactAddress",
      "supportHours",
      "socialLinks",
      "footerAbout",
      "copyrightText",
      "policies",
    ];
    const updates = {};
    allowed.forEach((k) => {
      if (req.body?.[k] !== undefined) updates[k] = req.body[k];
    });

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
  uploadMedia,
  listMedia,
  deleteMedia,
  listBanners,
  createBanner,
  updateBanner,
  deleteBanner,
  listSections,
  updateSection,
  getSettings,
  updateSettings,
  listCampaigns,
  createCampaign,
  deleteCampaign,
};
