const { WebsiteSettings, Outlet } = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const {
  DEFAULT_INDORE_SLABS,
  DEFAULT_MAX_AUTO_DELIVERY_KM,
  getRoadDistance,
  evaluateDeliverySlab,
} = require("../services/routingService");
const { getDeliveryPricingRules, resolveEligibleOutlet } = require("../services/checkoutService");

const sanitizeSlabs = (slabs = []) => {
  if (!Array.isArray(slabs)) return null;
  const cleaned = [];
  for (const s of slabs) {
    const minKm = Number(s.minKm);
    const maxKm = Number(s.maxKm);
    const feeInr = Number(s.feeInr);
    if (!Number.isFinite(minKm) || !Number.isFinite(maxKm) || !Number.isFinite(feeInr)) {
      return null;
    }
    if (minKm < 0 || maxKm <= minKm || feeInr < 0) return null;
    cleaned.push({
      label: String(s.label || `${minKm}–${maxKm} KM`).trim().slice(0, 60),
      minKm,
      maxKm,
      feeInr,
      isActive: s.isActive !== false,
    });
  }
  return cleaned.sort((a, b) => a.minKm - b.minKm);
};

/* ---- PUBLIC: Transparent Slab Rules & Live Road Estimate ---- */
const getPublicDeliveryPricing = async (_req, res, next) => {
  try {
    const rules = await getDeliveryPricingRules();
    return sendSuccess(res, {
      pricing: {
        taxFlatInr: rules.taxFlatInr,
        packagingFeeInr: rules.packagingFeeInr,
        freeDeliveryThreshold: rules.freeDeliveryThreshold,
        maxAutoDeliveryKm: rules.maxAutoDeliveryKm,
        deliverySlabs: rules.deliverySlabs,
      },
    });
  } catch (err) {
    next(err);
  }
};

const estimateRoadDeliveryFee = async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const subtotal = Number(req.query.subtotal || 0);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return sendError(res, "Valid lat and lng query parameters are required.", 400);
    }

    const rules = await getDeliveryPricingRules();
    const outlet = await resolveEligibleOutlet(lat, lng);
    if (!outlet) return sendError(res, "No active outlet found.", 404);

    const hasCustom =
      outlet.useCustomDeliverySlabs &&
      Array.isArray(outlet.deliverySlabs) &&
      outlet.deliverySlabs.length > 0;
    const slabs = hasCustom ? outlet.deliverySlabs : rules.deliverySlabs;
    const maxKm = hasCustom
      ? outlet.maxAutoDeliveryKm || rules.maxAutoDeliveryKm
      : rules.maxAutoDeliveryKm;

    const evalRes = evaluateDeliverySlab({
      distanceKm: outlet.distanceKm,
      slabs,
      maxAutoDeliveryKm: maxKm,
      subtotal,
      freeDeliveryThreshold: rules.freeDeliveryThreshold,
    });

    return sendSuccess(res, {
      outlet: {
        id: outlet._id,
        name: outlet.name,
        area: outlet.area,
        code: outlet.code,
        distanceKm: outlet.distanceKm,
        durationMins: outlet.roadDurationMins,
        distanceSource: outlet.distanceSource,
        isEstimate: Boolean(outlet.isEstimate),
        usingCustomOutletPricing: Boolean(hasCustom),
      },
      delivery: evalRes,
      taxFlatInr: rules.taxFlatInr,
      packagingFeeInr: rules.packagingFeeInr,
    });
  } catch (err) {
    next(err);
  }
};

/* ---- ADMIN / SUPER ADMIN: Manage Global & Per-Outlet Slabs ---- */
const adminGetDeliveryPricing = async (_req, res, next) => {
  try {
    const [rules, outlets] = await Promise.all([
      getDeliveryPricingRules(),
      Outlet.find({})
        .select("name code area city isOpen isActive deliveryRadiusKm useCustomDeliverySlabs maxAutoDeliveryKm deliverySlabs")
        .sort({ name: 1 })
        .lean(),
    ]);
    return sendSuccess(res, {
      global: rules,
      outlets,
    });
  } catch (err) {
    next(err);
  }
};

const adminUpdateGlobalDeliveryPricing = async (req, res, next) => {
  try {
    const {
      taxFlatInr,
      packagingFeeInr,
      freeDeliveryThreshold,
      maxAutoDeliveryKm,
      deliverySlabs,
    } = req.body || {};

    const updates = {};
    if (taxFlatInr !== undefined) updates["deliveryPricing.taxFlatInr"] = Math.max(0, Number(taxFlatInr));
    if (packagingFeeInr !== undefined) updates["deliveryPricing.packagingFeeInr"] = Math.max(0, Number(packagingFeeInr));
    if (freeDeliveryThreshold !== undefined) updates["deliveryPricing.freeDeliveryThreshold"] = Math.max(0, Number(freeDeliveryThreshold));
    if (maxAutoDeliveryKm !== undefined) updates["deliveryPricing.maxAutoDeliveryKm"] = Math.max(1, Number(maxAutoDeliveryKm));

    if (deliverySlabs !== undefined) {
      const cleaned = sanitizeSlabs(deliverySlabs);
      if (!cleaned || cleaned.length === 0) {
        return sendError(res, "Please provide valid distance slabs (minKm < maxKm, feeInr >= 0).", 400);
      }
      updates["deliveryPricing.deliverySlabs"] = cleaned;
    }

    const updated = await WebsiteSettings.findOneAndUpdate(
      { key: "default" },
      { $set: updates },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    ).lean();

    return sendSuccess(res, { global: updated.deliveryPricing }, "Global delivery pricing updated.");
  } catch (err) {
    next(err);
  }
};

const adminUpdateOutletDeliveryPricing = async (req, res, next) => {
  try {
    const { useCustomDeliverySlabs, maxAutoDeliveryKm, deliverySlabs } = req.body || {};
    const updates = {};
    if (useCustomDeliverySlabs !== undefined) {
      updates.useCustomDeliverySlabs = Boolean(useCustomDeliverySlabs);
    }
    if (maxAutoDeliveryKm !== undefined) {
      updates.maxAutoDeliveryKm = Math.max(1, Number(maxAutoDeliveryKm) || DEFAULT_MAX_AUTO_DELIVERY_KM);
    }
    if (deliverySlabs !== undefined) {
      const cleaned = sanitizeSlabs(deliverySlabs);
      if (!cleaned) {
        return sendError(res, "Invalid outlet distance slabs.", 400);
      }
      updates.deliverySlabs = cleaned;
    }

    const outlet = await Outlet.findByIdAndUpdate(
      req.params.outletId,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    ).select("name code area useCustomDeliverySlabs maxAutoDeliveryKm deliverySlabs");

    if (!outlet) return sendError(res, "Outlet not found.", 404);
    return sendSuccess(res, { outlet }, `Delivery pricing updated for ${outlet.area}.`);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getPublicDeliveryPricing,
  estimateRoadDeliveryFee,
  adminGetDeliveryPricing,
  adminUpdateGlobalDeliveryPricing,
  adminUpdateOutletDeliveryPricing,
  DEFAULT_INDORE_SLABS,
  getRoadDistance,
};
