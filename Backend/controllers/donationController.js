const crypto = require("crypto");
const axios = require("axios");
const mongoose = require("mongoose");
const {
  DonationPackage,
  Donation,
  DonationProof,
  DONATION_STATUSES,
} = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { env } = require("../config/env");

const genId = (prefix) => {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(
    d.getDate()
  ).padStart(2, "0")}`;
  return `${prefix}-${ymd}-${crypto.randomInt(1000, 9999)}`;
};

/* ---- PUBLIC: List active donation parcel options ---- */
const listPackages = async (_req, res, next) => {
  try {
    const packages = await DonationPackage.find({ isActive: true })
      .sort({ sortOrder: 1, priceInr: 1 })
      .lean();
    return sendSuccess(res, { packages });
  } catch (err) {
    next(err);
  }
};

/* ---- CUSTOMER: Create Donation + Razorpay Order ---- */
const createDonation = async (req, res, next) => {
  try {
    const { packageId, quantity = 1, isAnonymous = false, donorMessage = "" } = req.body || {};
    if (!packageId || !mongoose.Types.ObjectId.isValid(packageId)) {
      return sendError(res, "Please select a valid donation parcel.", 400);
    }
    const pkg = await DonationPackage.findById(packageId).lean();
    if (!pkg || !pkg.isActive) {
      return sendError(res, "Selected donation parcel is not available.", 404);
    }
    const qty = Math.max(1, Math.min(100, parseInt(quantity, 10) || 1));
    const totalAmountInr = Math.round(pkg.priceInr * qty * 100) / 100;

    if (!env.razorpayKeyId || !env.razorpayKeySecret) {
      return sendError(res, "Online payment gateway is not configured.", 503);
    }

    const rzpAuth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64");
    const rzpRes = await axios.post(
      "https://api.razorpay.com/v1/orders",
      {
        amount: Math.round(totalAmountInr * 100),
        currency: "INR",
        receipt: `DON-${Date.now()}`,
      },
      { headers: { Authorization: `Basic ${rzpAuth}` }, timeout: 12000 }
    );

    const donation = await Donation.create({
      donationId: genId("RGBK-DON"),
      receiptNumber: genId("RGBK-REC"),
      userId: req.user.id,
      packageId: pkg._id,
      packageName: pkg.name,
      packageContents: pkg.contents,
      quantity: qty,
      unitPriceInr: pkg.priceInr,
      totalAmountInr,
      isAnonymous: Boolean(isAnonymous),
      donorName: isAnonymous ? "Anonymous Donor" : req.user.name || "Donor",
      donorMessage: String(donorMessage || "").trim().slice(0, 400),
      paymentMethod: "RAZORPAY",
      paymentStatus: "PENDING",
      razorpayOrderId: rzpRes.data.id,
      status: "PENDING_PAYMENT",
      statusHistory: [
        { status: "PENDING_PAYMENT", note: "Donation initiated", updatedBy: req.user.id },
      ],
    });

    return sendSuccess(
      res,
      {
        donation,
        razorpay: {
          orderId: rzpRes.data.id,
          amount: rzpRes.data.amount,
          currency: rzpRes.data.currency,
          keyId: env.razorpayKeyId,
        },
      },
      "Donation order created.",
      201
    );
  } catch (err) {
    return sendError(
      res,
      err?.response?.data?.error?.description || err?.message || "Could not create donation.",
      502
    );
  }
};

/* ---- CUSTOMER: Verify Razorpay Donation Payment ---- */
const verifyDonationPayment = async (req, res, next) => {
  try {
    const { donationId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    if (!donationId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return sendError(res, "Incomplete payment verification payload.", 400);
    }
    const donation = await Donation.findOne({ _id: donationId, userId: req.user.id });
    if (!donation) return sendError(res, "Donation not found.", 404);

    const expected = crypto
      .createHmac("sha256", env.razorpayKeySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");
    if (expected !== razorpay_signature) {
      donation.paymentStatus = "FAILED";
      await donation.save();
      return sendError(res, "Invalid payment signature.", 400);
    }

    donation.paymentStatus = "PAID";
    donation.status = "PAID";
    donation.razorpayPaymentId = razorpay_payment_id;
    donation.statusHistory.push({
      status: "PAID",
      note: "Payment verified via Razorpay HMAC",
      updatedBy: req.user.id,
    });
    await donation.save();

    return sendSuccess(res, { donation }, "Thank you! Your food donation payment is confirmed.");
  } catch (err) {
    next(err);
  }
};

/* ---- CUSTOMER: Own Donation History + Approved Proof Only ---- */
const getMyDonations = async (req, res, next) => {
  try {
    const donations = await Donation.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    const ids = donations.map((d) => d._id);
    const proofs = await DonationProof.find({ donationId: { $in: ids }, isApproved: true }).lean();
    const proofMap = new Map(proofs.map((p) => [String(p.donationId), p]));
    const items = donations.map((d) => ({ ...d, approvedProof: proofMap.get(String(d._id)) || null }));
    return sendSuccess(res, { donations: items });
  } catch (err) {
    next(err);
  }
};

/* ---- ADMIN: List All Donations, Create Package, Update Status, Manage Proof ---- */
const adminListDonations = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== "all") filter.status = req.query.status;
    if (req.query.paymentStatus && req.query.paymentStatus !== "all") {
      filter.paymentStatus = req.query.paymentStatus;
    }
    const donations = await Donation.find(filter).sort({ createdAt: -1 }).limit(200).lean();
    const ids = donations.map((d) => d._id);
    const proofs = await DonationProof.find({ donationId: { $in: ids } }).lean();
    const proofMap = new Map(proofs.map((p) => [String(p.donationId), p]));
    return sendSuccess(res, {
      donations: donations.map((d) => ({ ...d, proof: proofMap.get(String(d._id)) || null })),
    });
  } catch (err) {
    next(err);
  }
};

const adminCreatePackage = async (req, res, next) => {
  try {
    const { name, contents, priceInr, imageUrl = "" } = req.body || {};
    if (!name || !contents || !Number(priceInr)) {
      return sendError(res, "Package name, contents, and price are required.", 400);
    }
    const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const pkg = await DonationPackage.create({
      name: String(name).trim(),
      slug: `${slug}-${crypto.randomInt(10, 99)}`,
      contents: String(contents).trim(),
      priceInr: Number(priceInr),
      imageUrl: String(imageUrl || "").trim(),
      isActive: true,
    });
    return sendSuccess(res, { package: pkg }, "Donation parcel created.", 201);
  } catch (err) {
    next(err);
  }
};

const adminUpdateDonationStatus = async (req, res, next) => {
  try {
    const { status, note = "" } = req.body || {};
    if (!DONATION_STATUSES.includes(status)) {
      return sendError(res, "Invalid donation status.", 400);
    }
    const donation = await Donation.findById(req.params.id);
    if (!donation) return sendError(res, "Donation not found.", 404);
    donation.status = status;
    if (status === "DELIVERED") donation.deliveredAt = new Date();
    if (note) donation.adminNote = String(note).slice(0, 600);
    donation.statusHistory.push({ status, note: String(note || ""), updatedBy: req.user.id });
    await donation.save();
    return sendSuccess(res, { donation }, `Donation updated to ${status}.`);
  } catch (err) {
    next(err);
  }
};

const adminSaveDonationProof = async (req, res, next) => {
  try {
    const { videoUrl, publicId = "", consentConfirmed = false, isApproved = false, notes = "" } = req.body || {};
    if (!videoUrl) return sendError(res, "Video URL is required.", 400);
    if (!consentConfirmed) {
      return sendError(
        res,
        "Privacy consent must be confirmed before attaching delivery proof video.",
        400
      );
    }
    const donation = await Donation.findById(req.params.id);
    if (!donation) return sendError(res, "Donation not found.", 404);

    const proof = await DonationProof.findOneAndUpdate(
      { donationId: donation._id },
      {
        $set: {
          videoUrl: String(videoUrl).trim(),
          publicId: String(publicId || "").trim(),
          consentConfirmed: true,
          isApproved: Boolean(isApproved),
          uploadedBy: req.user.id,
          ...(isApproved ? { approvedBy: req.user.id, approvedAt: new Date() } : {}),
          notes: String(notes || "").slice(0, 400),
        },
      },
      { upsert: true, returnDocument: "after" }
    );
    return sendSuccess(res, { proof }, isApproved ? "Proof video saved & approved." : "Proof video saved (pending approval).");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  listPackages,
  createDonation,
  verifyDonationPayment,
  getMyDonations,
  adminListDonations,
  adminCreatePackage,
  adminUpdateDonationStatus,
  adminSaveDonationProof,
};
