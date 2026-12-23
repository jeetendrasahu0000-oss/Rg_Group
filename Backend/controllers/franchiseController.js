const crypto = require("crypto");
const { FranchisePackage, FranchiseEnquiry, Notification } = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { getIO } = require("../sockets");

const toSlug = (text = "") =>
  String(text).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const generateEnquiryNumber = () => {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `RGBK-FR-${ymd}-${crypto.randomInt(100, 999)}`;
};

/* ---- PUBLIC ---- */
const getPublicPackages = async (_req, res, next) => {
  try {
    const packages = await FranchisePackage.find({ isAvailable: true })
      .sort({ sortOrder: 1, priceInr: 1 })
      .lean();
    return sendSuccess(res, { packages });
  } catch (err) {
    next(err);
  }
};

const sanitizeText = (val = "", max = 200) =>
  String(val || "")
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .trim()
    .slice(0, max);

const submitEnquiry = async (req, res, next) => {
  try {
    const {
      fullName,
      mobile,
      whatsapp = "",
      email = "",
      city,
      state,
      preferredLocation = "",
      availableInvestment,
      commercialSpace = "",
      experience = "",
      preferredPackageId = null,
      preferredPackageName = "Custom Package",
      requirements = "",
    } = req.body || {};

    const cleanName = sanitizeText(fullName, 120);
    const cleanMobile = String(mobile || "").replace(/\D/g, "").slice(-10);
    const cleanWhatsapp = String(whatsapp || cleanMobile).replace(/\D/g, "").slice(-10);
    const cleanEmail = sanitizeText(email, 160).toLowerCase();
    const cleanCity = sanitizeText(city, 80);
    const cleanState = sanitizeText(state, 80);
    const cleanInvestment = sanitizeText(availableInvestment, 60);

    if (!cleanName || cleanName.length < 2) {
      return sendError(res, "Please enter a valid full name.", 400);
    }
    if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
      return sendError(res, "Please enter a valid 10-digit Indian mobile number.", 400);
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return sendError(res, "Please enter a valid email address.", 400);
    }
    if (!cleanCity || !cleanState || !cleanInvestment) {
      return sendError(res, "City, state and available investment are required.", 400);
    }

    const enquiry = await FranchiseEnquiry.create({
      enquiryNumber: generateEnquiryNumber(),
      fullName: cleanName,
      mobile: cleanMobile,
      whatsapp: cleanWhatsapp || cleanMobile,
      email: cleanEmail,
      city: cleanCity,
      state: cleanState,
      preferredLocation: sanitizeText(preferredLocation, 160),
      availableInvestment: cleanInvestment,
      commercialSpace: sanitizeText(commercialSpace, 120),
      experience: sanitizeText(experience, 300),
      preferredPackageId: preferredPackageId || null,
      preferredPackageName: sanitizeText(preferredPackageName || "Custom Package", 120),
      requirements: sanitizeText(requirements, 1500),
      status: "NEW",
    });

    await Notification.create({
      targetRole: "admin",
      type: "FRANCHISE_ENQUIRY",
      title: `New Franchise Enquiry #${enquiry.enquiryNumber}`,
      body: `${enquiry.fullName} (${enquiry.city}) — ${enquiry.availableInvestment}`,
    });
    const io = getIO();
    if (io) {
      io.to("admins").emit("admin:alert", {
        type: "FRANCHISE_ENQUIRY",
        title: `Franchise Enquiry #${enquiry.enquiryNumber}`,
        body: `${enquiry.fullName} • ${enquiry.city} • ${enquiry.availableInvestment}`,
        createdAt: new Date().toISOString(),
      });
    }

    return sendSuccess(
      res,
      { enquiry },
      "Thank you! Your franchise enquiry has been submitted.",
      201
    );
  } catch (err) {
    next(err);
  }
};

/* ---- ADMIN / SUPER ADMIN ---- */
const adminListPackages = async (_req, res, next) => {
  try {
    const packages = await FranchisePackage.find({}).sort({ sortOrder: 1, priceInr: 1 }).lean();
    return sendSuccess(res, { packages });
  } catch (err) {
    next(err);
  }
};

const adminCreatePackage = async (req, res, next) => {
  try {
    const { name, priceInr } = req.body || {};
    if (!name || !priceInr) return sendError(res, "Package name and priceInr are required.", 400);
    const slug = `${toSlug(name)}-${Date.now().toString().slice(-3)}`;
    const pkg = await FranchisePackage.create({ ...req.body, slug, priceInr: Number(priceInr) });
    return sendSuccess(res, { package: pkg }, "Franchise package created.", 201);
  } catch (err) {
    next(err);
  }
};

const adminUpdatePackage = async (req, res, next) => {
  try {
    const pkg = await FranchisePackage.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { returnDocument: "after", runValidators: true }
    );
    if (!pkg) return sendError(res, "Package not found.", 404);
    return sendSuccess(res, { package: pkg }, "Franchise package updated.");
  } catch (err) {
    next(err);
  }
};

const adminDeletePackage = async (req, res, next) => {
  try {
    const del = await FranchisePackage.findByIdAndDelete(req.params.id);
    if (!del) return sendError(res, "Package not found.", 404);
    return sendSuccess(res, {}, "Franchise package deleted.");
  } catch (err) {
    next(err);
  }
};

const adminListEnquiries = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== "all") filter.status = req.query.status;
    const enquiries = await FranchiseEnquiry.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    return sendSuccess(res, { enquiries });
  } catch (err) {
    next(err);
  }
};

const adminUpdateEnquiry = async (req, res, next) => {
  try {
    const allowed = ["status", "internalNotes", "meetingDate"];
    const updates = {};
    allowed.forEach((k) => {
      if (req.body?.[k] !== undefined) updates[k] = req.body[k];
    });
    const enquiry = await FranchiseEnquiry.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: "after" }
    );
    if (!enquiry) return sendError(res, "Enquiry not found.", 404);
    return sendSuccess(res, { enquiry }, "Enquiry updated.");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getPublicPackages,
  submitEnquiry,
  adminListPackages,
  adminCreatePackage,
  adminUpdatePackage,
  adminDeletePackage,
  adminListEnquiries,
  adminUpdateEnquiry,
};
