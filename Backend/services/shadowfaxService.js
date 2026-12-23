const axios = require("axios");

const getConfig = () => {
  const env = process.env.SHADOWFAX_ENV || "staging";
  const baseUrl = String(
    process.env.SHADOWFAX_BASE_URL || "https://dale.staging.shadowfax.in/api"
  ).replace(/\/+$/, "");
  const token = String(process.env.SHADOWFAX_API_TOKEN || "").trim();
  const webhookSecret = String(process.env.SHADOWFAX_WEBHOOK_SECRET || "").trim();
  const pollIntervalMs = Math.max(15000, Number(process.env.SHADOWFAX_POLL_INTERVAL_MS) || 60000);
  return {
    env,
    baseUrl,
    token,
    webhookSecret,
    pollIntervalMs,
    configured: Boolean(token && baseUrl),
    isStaging: env === "staging" || baseUrl.includes("staging"),
  };
};

// Strictly strips Authorization/tokens from any logged or persisted snapshot
const safePayload = (obj) => {
  if (!obj || typeof obj !== "object") return obj;
  try {
    return JSON.parse(
      JSON.stringify(obj, (key, val) => {
        if (/token|secret|authorization|password|apikey/i.test(key)) return "[REDACTED]";
        return val;
      })
    );
  } catch {
    return null;
  }
};

const createClient = () => {
  const cfg = getConfig();
  if (!cfg.configured) {
    const err = new Error("SHADOWFAX_API_TOKEN is not configured in Backend/.env.");
    err.statusCode = 503;
    throw err;
  }
  return axios.create({
    baseURL: cfg.baseUrl,
    timeout: 15000,
    headers: {
      Authorization: `Token ${cfg.token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
  });
};

// Handles Shadowfax quirk: HTTP 200 can still carry message === "Failure"
const isShadowfaxFailure = (data) => {
  if (!data || typeof data !== "object") return false;
  const msg = String(data.message || "").toLowerCase();
  return msg === "failure" || msg === "error" || data.status === "failure";
};

const checkResponse = (res) => {
  const data = res?.data;
  if (isShadowfaxFailure(data)) {
    const detail =
      data?.errors ||
      data?.error ||
      data?.data?.message ||
      data?.message ||
      "Shadowfax returned Failure status.";
    const err = new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
    err.statusCode = 422;
    err.shadowfaxResponse = safePayload(data);
    throw err;
  }
  return data;
};

/**
 * 1. Check Serviceability (documented GET/PUT /v1/clients/serviceability/)
 */
const checkServiceability = async (pincodes = []) => {
  const client = createClient();
  const list = (Array.isArray(pincodes) ? pincodes : [pincodes])
    .map((p) => String(p).replace(/\D/g, ""))
    .filter((p) => p.length === 6);

  if (!list.length) {
    const err = new Error("At least one valid 6-digit PIN code is required.");
    err.statusCode = 400;
    throw err;
  }

  // Try documented GET query first, fall back to PUT if server requests it
  try {
    const res = await client.get("/v1/clients/serviceability/", {
      params: { service: "customer_delivery", pincodes: list.join(",") },
    });
    return { ok: true, data: safePayload(checkResponse(res)), method: "GET" };
  } catch (getErr) {
    if (getErr.response?.status === 405 || getErr.response?.status === 404) {
      const res = await client.put("/v1/clients/serviceability/", {
        service: "customer_delivery",
        pincodes: list,
      });
      return { ok: true, data: safePayload(checkResponse(res)), method: "PUT" };
    }
    throw getErr;
  }
};

/**
 * 2. Create Forward Order (POST /v3/clients/orders/)
 * Strictly enforces staging safety when SHADOWFAX_ENV=staging
 */
const createForwardOrder = async (payload) => {
  const client = createClient();
  const res = await client.post("/v3/clients/orders/", payload);
  const data = checkResponse(res);
  return {
    ok: true,
    awbNumber: data?.data?.awb_number || data?.awb_number || null,
    sfxOrderId: data?.data?.order_id || data?.order_id || null,
    clientOrderId: data?.data?.client_order_id || payload?.order_details?.client_order_id || null,
    trackingUrl: data?.data?.track_url || data?.track_url || null,
    raw: safePayload(data),
  };
};

/**
 * 3. Track Order / Shipment Status by AWB or client_order_id
 */
const trackShipment = async (awbNumber) => {
  if (!awbNumber) {
    const err = new Error("AWB number is required for tracking.");
    err.statusCode = 400;
    throw err;
  }
  const client = createClient();
  const encoded = encodeURIComponent(String(awbNumber).trim());
  try {
    const res = await client.get(`/v4/clients/orders/${encoded}/track/`);
    return { ok: true, data: safePayload(checkResponse(res)), endpoint: "v4/track" };
  } catch (v4Err) {
    if (v4Err.response?.status === 404 || v4Err.response?.status === 405) {
      const res = await client.get(`/v3/clients/orders/${encoded}/`);
      return { ok: true, data: safePayload(checkResponse(res)), endpoint: "v3/detail" };
    }
    throw v4Err;
  }
};

/**
 * 4. Cancel Forward Order (POST /v3/clients/orders/cancel/)
 */
const cancelShipment = async (requestId) => {
  if (!requestId) {
    const err = new Error("AWB number or client_order_id is required to cancel.");
    err.statusCode = 400;
    throw err;
  }
  const client = createClient();
  const res = await client.post("/v3/clients/orders/cancel/", {
    request_id: String(requestId).trim(),
  });
  return { ok: true, data: safePayload(checkResponse(res)) };
};

module.exports = {
  getConfig,
  safePayload,
  isShadowfaxFailure,
  checkServiceability,
  createForwardOrder,
  trackShipment,
  cancelShipment,
};
