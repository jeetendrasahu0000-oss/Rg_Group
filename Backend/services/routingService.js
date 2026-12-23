const axios = require("axios");
const { env } = require("../config/env");

// Default Indore distance-based delivery pricing slabs (stored & editable in MongoDB)
const DEFAULT_INDORE_SLABS = [
  { label: "0–1 KM", minKm: 0, maxKm: 1, feeInr: 19, isActive: true },
  { label: "Above 1–3 KM", minKm: 1, maxKm: 3, feeInr: 29, isActive: true },
  { label: "Above 3–5 KM", minKm: 3, maxKm: 5, feeInr: 39, isActive: true },
  { label: "Above 5–7 KM", minKm: 5, maxKm: 7, feeInr: 49, isActive: true },
  { label: "Above 7–10 KM", minKm: 7, maxKm: 10, feeInr: 69, isActive: true },
];

const DEFAULT_MAX_AUTO_DELIVERY_KM = 10;

// Short-lived in-memory cache (5 mins) to avoid redundant routing API calls
const ROUTE_CACHE = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const haversineKm = (lat1, lon1, lat2, lon2) => {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
};

const cacheKey = (oLat, oLng, dLat, dLng) =>
  `${Number(oLat).toFixed(4)},${Number(oLng).toFixed(4)}->${Number(dLat).toFixed(4)},${Number(dLng).toFixed(4)}`;

/**
 * Calculates ACTUAL ROAD driving distance (km) using:
 *  1. LocationIQ Directions API (when LOCATIONIQ_API_KEY is configured)
 *  2. OSRM public driving router (real OpenStreetMap road network)
 *  3. Haversine straight-line fallback ONLY if both road routing APIs fail,
 *     explicitly tagged source: "HAVERSINE_FALLBACK" and isEstimate: true.
 */
const getRoadDistance = async (originLat, originLng, destLat, destLng) => {
  const oLat = Number(originLat);
  const oLng = Number(originLng);
  const dLat = Number(destLat);
  const dLng = Number(destLng);

  if (
    !Number.isFinite(oLat) ||
    !Number.isFinite(oLng) ||
    !Number.isFinite(dLat) ||
    !Number.isFinite(dLng)
  ) {
    return {
      distanceKm: null,
      durationMins: null,
      source: "LOCATION_REQUIRED",
      isEstimate: true,
    };
  }

  // Exact same coordinate
  if (Math.abs(oLat - dLat) < 0.0001 && Math.abs(oLng - dLng) < 0.0001) {
    return { distanceKm: 0, durationMins: 2, source: "LOCATIONIQ_ROAD", isEstimate: false };
  }

  const key = cacheKey(oLat, oLng, dLat, dLng);
  const cached = ROUTE_CACHE.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  let result = null;

  // 1. Primary: LocationIQ Directions API (actual road distance)
  if (env.locationIqApiKey) {
    try {
      const url = `https://us1.locationiq.com/v1/directions/driving/${oLng},${oLat};${dLng},${dLat}?overview=false&key=${encodeURIComponent(
        env.locationIqApiKey
      )}`;
      const { data } = await axios.get(url, { timeout: 6000 });
      const route = data?.routes?.[0];
      if (route && Number.isFinite(route.distance)) {
        result = {
          distanceKm: round2(route.distance / 1000),
          durationMins: Math.max(1, Math.round((route.duration || 0) / 60)),
          source: "LOCATIONIQ_ROAD",
          isEstimate: false,
        };
      }
    } catch {
      // Fall through to OSRM real road router
    }
  }

  // 2. Secondary: OSRM public driving directions (real OpenStreetMap road distance)
  if (!result) {
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${oLng},${oLat};${dLng},${dLat}?overview=false`;
      const { data } = await axios.get(url, { timeout: 6000 });
      const route = data?.routes?.[0];
      if (route && Number.isFinite(route.distance)) {
        result = {
          distanceKm: round2(route.distance / 1000),
          durationMins: Math.max(1, Math.round((route.duration || 0) / 60)),
          source: "OSRM_ROAD",
          isEstimate: false,
        };
      }
    } catch {
      // Fall through to explicit straight-line fallback
    }
  }

  // 3. Last-resort explicit straight-line fallback (never misrepresented as road distance)
  if (!result) {
    const straightKm = round2(haversineKm(oLat, oLng, dLat, dLng));
    result = {
      distanceKm: straightKm,
      durationMins: Math.max(5, Math.round(straightKm * 4)),
      source: "HAVERSINE_FALLBACK",
      isEstimate: true,
    };
  }

  ROUTE_CACHE.set(key, { value: result, expiresAt: Date.now() + CACHE_TTL_MS });
  if (ROUTE_CACHE.size > 500) {
    const oldestKey = ROUTE_CACHE.keys().next().value;
    ROUTE_CACHE.delete(oldestKey);
  }
  return result;
};

/**
 * Evaluates a road distance (km) against configured delivery slabs.
 * Exact boundaries:
 *  - First active slab (minKm === 0): minKm <= d <= maxKm
 *  - Subsequent slabs: minKm < d <= maxKm
 *  - Above maxAutoDeliveryKm (default 10 km) or no matching active slab -> Admin approval required
 */
const evaluateDeliverySlab = ({
  distanceKm,
  slabs = DEFAULT_INDORE_SLABS,
  maxAutoDeliveryKm = DEFAULT_MAX_AUTO_DELIVERY_KM,
  subtotal = 0,
  freeDeliveryThreshold = 499,
}) => {
  const activeSlabs = (Array.isArray(slabs) && slabs.length ? slabs : DEFAULT_INDORE_SLABS)
    .filter((s) => s && s.isActive !== false)
    .slice()
    .sort((a, b) => Number(a.minKm) - Number(b.minKm));

  const maxKmLimit = Number(maxAutoDeliveryKm) > 0 ? Number(maxAutoDeliveryKm) : DEFAULT_MAX_AUTO_DELIVERY_KM;

  if (distanceKm == null || !Number.isFinite(Number(distanceKm))) {
    return {
      deliveryFee: 0,
      slabLabel: "Location pending",
      requiresAdminApproval: false,
      unavailableReason: null,
      isFreeDelivery: subtotal >= freeDeliveryThreshold,
      maxAutoDeliveryKm: maxKmLimit,
    };
  }

  const d = Math.max(0, round2(Number(distanceKm)));

  if (d > maxKmLimit) {
    return {
      deliveryFee: 0,
      slabLabel: `Above ${maxKmLimit} KM`,
      requiresAdminApproval: true,
      unavailableReason: `Your delivery address is ${d} km away (above ${maxKmLimit} km). Admin approval is required before placing this order.`,
      isFreeDelivery: false,
      maxAutoDeliveryKm: maxKmLimit,
    };
  }

  const matched = activeSlabs.find((slab, idx) => {
    const min = Number(slab.minKm);
    const max = Number(slab.maxKm);
    if (idx === 0 || min === 0) return d >= min && d <= max;
    return d > min && d <= max;
  });

  if (!matched) {
    return {
      deliveryFee: 0,
      slabLabel: `${d} KM (Outside active slab)`,
      requiresAdminApproval: true,
      unavailableReason: `No active delivery slab covers ${d} km. Admin approval is required for this zone.`,
      isFreeDelivery: false,
      maxAutoDeliveryKm: maxKmLimit,
    };
  }

  const isFreeDelivery = freeDeliveryThreshold > 0 && subtotal >= freeDeliveryThreshold;
  return {
    deliveryFee: isFreeDelivery ? 0 : round2(Number(matched.feeInr)),
    slabFeeInr: round2(Number(matched.feeInr)),
    slabLabel: matched.label,
    requiresAdminApproval: false,
    unavailableReason: null,
    isFreeDelivery,
    maxAutoDeliveryKm: maxKmLimit,
  };
};

const PIN_CACHE = new Map();
const PIN_CACHE_TTL_MS = 30 * 60 * 1000;

/**
 * Validates an Indian postal PIN code (format + real India Post lookup).
 * Never treats every 6-digit number as valid.
 */
const validateIndianPincode = async (rawPin) => {
  const pin = String(rawPin || "").trim();
  if (!/^[1-9]\d{5}$/.test(pin)) {
    return { valid: false, reason: "INVALID_PINCODE", message: "Please enter a valid 6-digit Indian PIN code." };
  }
  const cached = PIN_CACHE.get(pin);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  try {
    const { data } = await axios.get(`https://api.postalpincode.in/pincode/${pin}`, { timeout: 4500 });
    const first = Array.isArray(data) ? data[0] : null;
    if (first && first.Status === "Success" && Array.isArray(first.PostOffice) && first.PostOffice.length > 0) {
      const po = first.PostOffice[0];
      const val = {
        valid: true,
        pincode: pin,
        district: po.District || "",
        state: po.State || "",
        area: po.Name || "",
      };
      PIN_CACHE.set(pin, { value: val, expiresAt: Date.now() + PIN_CACHE_TTL_MS });
      return val;
    }
    const invalid = { valid: false, reason: "UNKNOWN_PINCODE", message: `PIN code ${pin} was not found in Indian postal records.` };
    PIN_CACHE.set(pin, { value: invalid, expiresAt: Date.now() + PIN_CACHE_TTL_MS });
    return invalid;
  } catch {
    return {
      valid: false,
      reason: "PINCODE_SERVICE_UNAVAILABLE",
      message: "Could not verify PIN code right now. Please try again shortly.",
    };
  }
};

module.exports = {
  DEFAULT_INDORE_SLABS,
  DEFAULT_MAX_AUTO_DELIVERY_KM,
  haversineKm,
  getRoadDistance,
  evaluateDeliverySlab,
  validateIndianPincode,
};
