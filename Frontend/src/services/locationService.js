/* ------------------------------------------------------------------
   Location service
   - Key hai (VITE_LOCATIONIQ_KEY)  -> LocationIQ (reverse + autocomplete)
   - Key nahi hai                   -> public Nominatim (sirf testing ke liye)
   Public Nominatim ki policy: max 1 request/sec, client-side autocomplete
   mana hai, production traffic ke liye nahi hai. Isliye real site par key lagao.
------------------------------------------------------------------- */

const LIQ_KEY = import.meta.env.VITE_LOCATIONIQ_KEY;
const HAS_KEY = Boolean(LIQ_KEY);

export const PROVIDER = HAS_KEY ? "locationiq" : "nominatim";
export const CAN_AUTOCOMPLETE = HAS_KEY;

if (!HAS_KEY && import.meta.env.DEV) {
  console.warn(
    "[location] VITE_LOCATIONIQ_KEY missing: public Nominatim use ho raha hai (sirf testing)."
  );
}

/* ---------- address parsing (India colony focused) ---------- */

// In types ka result khud ek colony / area hota hai
const AREA_TYPES = [
  "suburb",
  "neighbourhood",
  "quarter",
  "residential",
  "locality",
  "hamlet",
  "city_block",
];

const isWard = (s) => /^ward\b|\bward no/i.test(s);

const pickArea = (a = {}, item = {}) => {
  const fromType = AREA_TYPES.includes(item.type)
    ? a.name || item.display_name?.split(",")[0]
    : "";

  return (
    [
      fromType,
      a.neighbourhood, // colony usually yahan hoti hai
      a.suburb,
      a.quarter,
      a.residential,
      a.city_block,
      a.hamlet,
      a.locality,
      a.city_district,
      a.road, // last fallback
    ].find((v) => v && !isWard(v)) || ""
  );
};

const normalize = (item) => {
  const a = item.address || {};
  const area = pickArea(a, item);
  const city =
    a.city ||
    a.town ||
    a.village ||
    a.municipality ||
    a.state_district ||
    a.county ||
    "";
  const state = a.state || "";
  const label =
    [...new Set([area, city].filter(Boolean))].join(", ") ||
    state ||
    "Unknown location";

  return {
    label,
    formattedAddress: label, // purane code ke liye
    area,
    city,
    state,
    pincode: a.postcode || "",
    fullAddress: item.display_name || label,
    latitude: parseFloat(item.lat),
    longitude: parseFloat(item.lon),
  };
};

/* ---------- http ---------- */

const getJSON = async (url, signal) => {
  const res = await fetch(url, { signal, headers: { Accept: "application/json" } });

  if (res.status === 404) return null; // LocationIQ: no result
  if (res.status === 429) throw new Error("Bahut zyada requests, thodi der baad try karo.");
  if (!res.ok) throw new Error("Location ka naam nahi mil paya.");

  return res.json();
};

/* ---------- reverse geocode: coordinates -> colony name ---------- */

const reverseCache = new Map();

export const reverseGeocode = async (latitude, longitude, { signal } = {}) => {
  const key = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
  if (reverseCache.has(key)) return reverseCache.get(key);

  const base = HAS_KEY
    ? "https://us1.locationiq.com/v1/reverse"
    : "https://nominatim.openstreetmap.org/reverse";

  const params = new URLSearchParams({
    lat: latitude,
    lon: longitude,
    format: "json",
    addressdetails: "1",
    zoom: "18",
    "accept-language": "en",
    ...(HAS_KEY ? { key: LIQ_KEY, normalizeaddress: "1" } : {}),
  });

  const data = await getJSON(`${base}?${params}`, signal);
  if (!data) throw new Error("Is jagah ka naam nahi mila.");

  const result = { ...normalize(data), latitude, longitude };
  reverseCache.set(key, result);
  return result;
};

/* ---------- search: colony / area name -> places ---------- */

export const searchPlaces = async (query, { near, signal } = {}) => {
  const base = HAS_KEY
    ? "https://api.locationiq.com/v1/autocomplete"
    : "https://nominatim.openstreetmap.org/search";

  const params = new URLSearchParams({
    q: query,
    format: "json",
    addressdetails: "1",
    limit: "6",
    countrycodes: "in",
    "accept-language": "en",
    ...(HAS_KEY ? { key: LIQ_KEY, dedupe: "1", normalizecity: "1" } : {}),
  });

  // user ke aas-paas ke results pehle aayen
  if (near?.latitude && near?.longitude) {
    const { latitude: la, longitude: lo } = near;
    params.set("viewbox", `${lo - 0.4},${la + 0.4},${lo + 0.4},${la - 0.4}`);
    params.set("bounded", "0");
  }

  const data = await getJSON(`${base}?${params}`, signal);
  if (!Array.isArray(data)) return [];

  const seen = new Set();
  return data
    .map(normalize)
    .filter((p) => {
      const k = p.label + p.fullAddress;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
};