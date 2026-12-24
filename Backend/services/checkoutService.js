const { Product, Outlet, Inventory, Coupon, Order, WebsiteSettings } = require("../models/mongo");
const {
  DEFAULT_INDORE_SLABS,
  DEFAULT_MAX_AUTO_DELIVERY_KM,
  haversineKm,
  getRoadDistance,
  evaluateDeliverySlab,
} = require("./routingService");

const DEFAULT_PLATFORM_FEE = 4; // Platform Fee: ₹4 fixed per eligible order
const DEFAULT_PACKAGING_FEE = 7; // Packaging Fee: ₹7 fixed per eligible order
const DEFAULT_TAX_FLAT = 6; // Fixed Tax: ₹6 per eligible order
const DEFAULT_FREE_DELIVERY_THRESHOLD = 499;
const DEFAULT_BASE_DELIVERY_FEE = 29;
const DEFAULT_FREE_RADIUS_KM = 3;
const DEFAULT_PER_KM_FEE = 10;
const DEFAULT_MAX_DELIVERY_FEE = 69;

const getDeliveryPricingRules = async () => {
  try {
    const settings = await WebsiteSettings.findOne({ key: "default" })
      .select("deliveryPricing")
      .lean();
    const dp = settings?.deliveryPricing || {};
    return {
      platformFeeInr: dp.platformFeeInr ?? DEFAULT_PLATFORM_FEE,
      taxFlatInr: dp.taxFlatInr ?? DEFAULT_TAX_FLAT,
      packagingFeeInr: dp.packagingFeeInr ?? DEFAULT_PACKAGING_FEE,
      freeDeliveryThreshold: dp.freeDeliveryThreshold ?? DEFAULT_FREE_DELIVERY_THRESHOLD,
      maxAutoDeliveryKm: dp.maxAutoDeliveryKm ?? DEFAULT_MAX_AUTO_DELIVERY_KM,
      baseDeliveryFee: dp.baseDeliveryFee ?? DEFAULT_BASE_DELIVERY_FEE,
      freeRadiusKm: dp.freeRadiusKm ?? DEFAULT_FREE_RADIUS_KM,
      perKmFee: dp.perKmFee ?? DEFAULT_PER_KM_FEE,
      maxDeliveryFee: dp.maxDeliveryFee ?? DEFAULT_MAX_DELIVERY_FEE,
      deliverySlabs:
        Array.isArray(dp.deliverySlabs) && dp.deliverySlabs.length > 0
          ? dp.deliverySlabs
          : DEFAULT_INDORE_SLABS,
    };
  } catch {
    return {
      platformFeeInr: DEFAULT_PLATFORM_FEE,
      taxFlatInr: DEFAULT_TAX_FLAT,
      packagingFeeInr: DEFAULT_PACKAGING_FEE,
      freeDeliveryThreshold: DEFAULT_FREE_DELIVERY_THRESHOLD,
      maxAutoDeliveryKm: DEFAULT_MAX_AUTO_DELIVERY_KM,
      baseDeliveryFee: DEFAULT_BASE_DELIVERY_FEE,
      freeRadiusKm: DEFAULT_FREE_RADIUS_KM,
      perKmFee: DEFAULT_PER_KM_FEE,
      maxDeliveryFee: DEFAULT_MAX_DELIVERY_FEE,
      deliverySlabs: DEFAULT_INDORE_SLABS,
    };
  }
};

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const resolveEligibleOutlet = async (lat, lng) => {
  const allActive = await Outlet.find({ isActive: true }).lean();
  if (!allActive.length) return null;

  // Prefer verified locations for real customer allocation; never silently treat unverified outlets as verified
  const verifiedOutlets = allActive.filter(
    (o) => o.locationVerified === true && o.locationStatus === "VERIFIED"
  );
  const outlets = verifiedOutlets.length > 0 ? verifiedOutlets : allActive;

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
    const firstOpen = outlets.find((o) => o.isOpen && o.isAcceptingOrders) || outlets[0];
    return {
      ...firstOpen,
      distanceKm: null,
      roadDurationMins: null,
      distanceSource: "LOCATION_REQUIRED",
      withinRadius: true,
      autoFallback: true,
    };
  }

  // Pre-rank by straight-line distance, then compute ACTUAL ROAD distance for top 3 open candidates
  const preRanked = outlets
    .map((o) => {
      const [oLng, oLat] = o.location?.coordinates || [0, 0];
      const approxKm = Number(haversineKm(lat, lng, oLat, oLng).toFixed(2));
      return { ...o, approxKm, oLat, oLng };
    })
    .sort((a, b) => a.approxKm - b.approxKm);

  const openCandidates = preRanked.filter((o) => o.isOpen && o.isAcceptingOrders);
  const toMeasure = (openCandidates.length ? openCandidates : preRanked).slice(0, 3);

  const measured = await Promise.all(
    toMeasure.map(async (o) => {
      const road = await getRoadDistance(o.oLat, o.oLng, lat, lng);
      const distanceKm = road.distanceKm ?? o.approxKm;
      const maxKm = o.maxAutoDeliveryKm || o.deliveryRadiusKm || DEFAULT_MAX_AUTO_DELIVERY_KM;
      return {
        ...o,
        distanceKm,
        roadDurationMins: road.durationMins,
        distanceSource: road.source,
        isEstimate: road.isEstimate,
        withinRadius: distanceKm <= maxKm,
        autoFallback: false,
      };
    })
  );

  measured.sort((a, b) => a.distanceKm - b.distanceKm);
  return measured.find((o) => o.isOpen && o.isAcceptingOrders && o.withinRadius) || measured[0] || null;
};

const validateCoupon = async ({ code, subtotal, outletId, userId }) => {
  if (!code) return { valid: false, coupon: null, discountAmount: 0, message: null };

  const normalized = String(code).trim().toUpperCase();
  const coupon = await Coupon.findOne({ code: normalized }).lean();
  if (!coupon || !coupon.isActive) {
    return { valid: false, coupon: null, discountAmount: 0, message: "Invalid or inactive coupon code." };
  }

  const now = new Date();
  if (coupon.startsAt && new Date(coupon.startsAt) > now) {
    return { valid: false, coupon: null, discountAmount: 0, message: "This coupon is not active yet." };
  }
  if (new Date(coupon.expiresAt) < now) {
    return { valid: false, coupon: null, discountAmount: 0, message: "This coupon has expired." };
  }
  if (subtotal < (coupon.minCartValue || 0)) {
    return {
      valid: false,
      coupon: null,
      discountAmount: 0,
      message: `Add ₹${round2(coupon.minCartValue - subtotal)} more to use ${coupon.code}.`,
    };
  }
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, coupon: null, discountAmount: 0, message: "Coupon usage limit reached." };
  }
  if (
    outletId &&
    Array.isArray(coupon.outletIds) &&
    coupon.outletIds.length > 0 &&
    !coupon.outletIds.some((id) => String(id) === String(outletId))
  ) {
    return {
      valid: false,
      coupon: null,
      discountAmount: 0,
      message: "Coupon is not valid for your nearest outlet.",
    };
  }

  if (userId) {
    if (coupon.firstOrderOnly) {
      const priorOrders = await Order.countDocuments({
        userId,
        status: { $nin: ["CANCELLED", "REJECTED"] },
      });
      if (priorOrders > 0) {
        return {
          valid: false,
          coupon: null,
          discountAmount: 0,
          message: "This coupon is valid only on your first order.",
        };
      }
    }
    if (coupon.perUserLimit != null) {
      const userUses = await Order.countDocuments({
        userId,
        couponCode: normalized,
        status: { $nin: ["CANCELLED", "REJECTED"] },
      });
      if (userUses >= coupon.perUserLimit) {
        return {
          valid: false,
          coupon: null,
          discountAmount: 0,
          message: `You have already used ${coupon.code}.`,
        };
      }
    }
  }

  let discountAmount = 0;
  if (coupon.discountType === "PERCENTAGE") {
    discountAmount = (subtotal * coupon.discountValue) / 100;
    if (coupon.maxDiscountAmount != null) {
      discountAmount = Math.min(discountAmount, coupon.maxDiscountAmount);
    }
  } else {
    discountAmount = coupon.discountValue;
  }
  discountAmount = round2(Math.min(discountAmount, subtotal));

  return {
    valid: true,
    coupon: {
      code: coupon.code,
      title: coupon.title,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      minCartValue: coupon.minCartValue,
      maxDiscountAmount: coupon.maxDiscountAmount,
    },
    discountAmount,
    message: `Coupon ${coupon.code} applied! You saved ₹${discountAmount}.`,
  };
};

/**
 * Computes authoritative server-side line items & bill breakdown.
 * NEVER trusts frontend prices, discounts, taxes, or totals.
 */
const calculateCartPricing = async ({ rawItems = [], outlet, couponCode = null, userId = null }) => {
  if (!rawItems.length) {
    const rules = await getDeliveryPricingRules();
    return {
      items: [],
      unavailableItems: [],
      pricing: {
        subtotal: 0,
        platformFee: 0,
        packagingFee: 0,
        deliveryFee: 0,
        taxAmount: 0,
        discountAmount: 0,
        grandTotal: 0,
        freeDeliveryThreshold: rules.freeDeliveryThreshold,
        amountForFreeDelivery: rules.freeDeliveryThreshold,
        isFreeDelivery: false,
      },
      coupon: null,
      couponMessage: null,
    };
  }

  const productIds = rawItems.map((i) => i.productId);
  const [products, invRows] = await Promise.all([
    Product.find({ _id: { $in: productIds } }).lean(),
    outlet
      ? Inventory.find({ outletId: outlet._id, productId: { $in: productIds } }).lean()
      : Promise.resolve([]),
  ]);

  const prodMap = new Map(products.map((p) => [String(p._id), p]));
  const invMap = new Map(invRows.map((r) => [String(r.productId), r]));

  const items = [];
  const unavailableItems = [];
  let subtotal = 0;

  for (const raw of rawItems) {
    const product = prodMap.get(String(raw.productId));
    if (!product) {
      unavailableItems.push({ productId: raw.productId, reason: "Dish no longer exists" });
      continue;
    }

    const qty = Math.max(1, Math.min(20, parseInt(raw.quantity, 10) || 1));
    const inv = invMap.get(String(product._id));
    const inStock = inv ? inv.isAvailable && inv.stockQty >= qty : product.isAvailable;

    if (!product.isAvailable || !inStock) {
      unavailableItems.push({
        productId: String(product._id),
        name: product.name,
        reason: !product.isAvailable ? "Dish is currently unavailable" : "Insufficient stock at your nearest outlet",
      });
    }

    // Authoritative unit price from variant or outlet override or product discount/base price
    let unitBase =
      inv?.outletPrice != null ? inv.outletPrice : product.discountPrice ?? product.price;
    let variantLabel = null;
    if (raw.variantLabel && Array.isArray(product.variants)) {
      const matchedVar = product.variants.find((v) => v.label === raw.variantLabel && v.isAvailable !== false);
      if (matchedVar) {
        unitBase = matchedVar.price;
        variantLabel = matchedVar.label;
      }
    }

    // Re-validate add-on prices against product schema
    const verifiedAddOns = [];
    let addOnSum = 0;
    if (Array.isArray(raw.addOns) && Array.isArray(product.addOns)) {
      for (const a of raw.addOns) {
        const match = product.addOns.find((pa) => pa.name === a.name && pa.isAvailable !== false);
        if (match) {
          verifiedAddOns.push({ name: match.name, price: match.price });
          addOnSum += match.price;
        }
      }
    }

    const unitPrice = round2(unitBase + addOnSum);
    const lineTotal = round2(unitPrice * qty);
    subtotal = round2(subtotal + lineTotal);

    items.push({
      _id: raw._id ? String(raw._id) : undefined,
      productId: String(product._id),
      slug: product.slug,
      name: product.name,
      image: product.images?.[0] || "",
      quantity: qty,
      variantLabel,
      addOns: verifiedAddOns,
      specialInstructions: String(raw.specialInstructions || "").slice(0, 250),
      unitPrice,
      lineTotal,
      isAvailable: Boolean(product.isAvailable && inStock),
      stockQty: inv?.stockQty ?? 0,
    });
  }

  // Configurable road-distance slab pricing (per-outlet override supported) + Tax (₹0) + Packaging (₹0)
  const rules = await getDeliveryPricingRules();
  const outletHasCustom =
    outlet?.useCustomDeliverySlabs &&
    Array.isArray(outlet.deliverySlabs) &&
    outlet.deliverySlabs.length > 0;
  const activeSlabs = outletHasCustom ? outlet.deliverySlabs : rules.deliverySlabs;
  const maxAutoKm = outletHasCustom
    ? outlet.maxAutoDeliveryKm || rules.maxAutoDeliveryKm
    : rules.maxAutoDeliveryKm;

  const hasExactDistance =
    outlet && outlet.distanceKm != null && Number.isFinite(Number(outlet.distanceKm));

  const slabEval = hasExactDistance
    ? evaluateDeliverySlab({
        distanceKm: outlet.distanceKm,
        slabs: activeSlabs,
        maxAutoDeliveryKm: maxAutoKm,
        subtotal,
        freeDeliveryThreshold: rules.freeDeliveryThreshold,
      })
    : {
        deliveryFee: subtotal > 0 && subtotal < rules.freeDeliveryThreshold ? 19 : 0,
        slabLabel: "Select location for exact road fee",
        requiresAdminApproval: false,
        unavailableReason: null,
        isFreeDelivery: subtotal >= rules.freeDeliveryThreshold,
        maxAutoDeliveryKm: maxAutoKm,
      };

  const deliveryFee = subtotal > 0 ? slabEval.deliveryFee : 0;
  const platformFee = subtotal > 0 ? rules.platformFeeInr : 0;
  const packagingFee = subtotal > 0 ? rules.packagingFeeInr : 0;
  const taxAmount = subtotal > 0 ? rules.taxFlatInr : 0;

  const couponResult = await validateCoupon({
    code: couponCode,
    subtotal,
    outletId: outlet?._id,
    userId,
  });

  const discountAmount = couponResult.valid ? couponResult.discountAmount : 0;
  const grandTotal = round2(
    Math.max(0, subtotal + platformFee + packagingFee + deliveryFee + taxAmount - discountAmount)
  );

  return {
    items,
    unavailableItems,
    pricing: {
      subtotal,
      platformFee,
      packagingFee,
      deliveryFee,
      deliveryDistanceKm: hasExactDistance ? outlet.distanceKm : null,
      deliveryDistanceSource: outlet?.distanceSource || "LOCATION_REQUIRED",
      deliverySlabLabel: slabEval.slabLabel,
      deliveryRequiresApproval: Boolean(slabEval.requiresAdminApproval),
      deliveryUnavailableReason: slabEval.unavailableReason || null,
      maxAutoDeliveryKm: slabEval.maxAutoDeliveryKm,
      taxAmount,
      discountAmount,
      grandTotal,
      freeDeliveryThreshold: rules.freeDeliveryThreshold,
      amountForFreeDelivery: Math.max(0, round2(rules.freeDeliveryThreshold - subtotal)),
      isFreeDelivery: Boolean(slabEval.isFreeDelivery),
      isEstimate: Boolean(!hasExactDistance || outlet?.isEstimate || outlet?.autoFallback),
      usingCustomOutletPricing: Boolean(outletHasCustom),
    },
    coupon: couponResult.valid ? couponResult.coupon : null,
    couponMessage: couponResult.message,
    couponValid: couponResult.valid,
  };
};

module.exports = {
  resolveEligibleOutlet,
  validateCoupon,
  calculateCartPricing,
  getDeliveryPricingRules,
  FREE_DELIVERY_THRESHOLD: DEFAULT_FREE_DELIVERY_THRESHOLD,
  PACKAGING_FEE: DEFAULT_PACKAGING_FEE,
};
