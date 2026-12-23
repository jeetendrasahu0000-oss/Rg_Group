const dotenv = require("dotenv");

dotenv.config();

const parseOrigins = () => {
  const raw = [
    process.env.FRONTEND_URL,
    ...(process.env.ALLOWED_ORIGINS || "").split(","),
    "https://rg-biryani-king.onrender.com",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
  ]
    .map((origin) => (origin || "").trim())
    .filter(Boolean);

  return [...new Set(raw)];
};

const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  isProd: process.env.NODE_ENV === "production",
  port: Number(process.env.PORT) || 5000,
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
  allowedOrigins: parseOrigins(),

  // Databases
  sqlitePath: process.env.DATABASE_PATH || "./database/rg_biryani.db",
  mongoUri: process.env.MONGODB_URI || "",

  // Auth / JWT
  jwtSecret: process.env.JWT_SECRET || "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "60d",
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET || "",
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "30d",

  // APITxT SMS OTP (support both existing APITXT_AUTH_KEY and APITXT_API_KEY)
  apitxtBaseUrl: process.env.APITXT_BASE_URL || "https://apitxt.com",
  apitxtAuthKey: process.env.APITXT_AUTH_KEY || "",
  apitxtApiKey: process.env.APITXT_API_KEY || process.env.APITXT_AUTH_KEY || "",

  // Google OAuth
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || "",

  // Cloudinary
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || "",
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || "",
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || "",

  // Maps
  locationIqApiKey: process.env.LOCATIONIQ_API_KEY || "",
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || "",

  // Razorpay
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || "",
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || "",
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || "",

  // AI
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash",
};

const getMissingConfigWarnings = () => {
  const warnings = [];
  if (!env.jwtSecret) warnings.push("JWT_SECRET is not set");
  if (!env.mongoUri) {
    warnings.push("MONGODB_URI is not set (expected mongodb://127.0.0.1:27017/rg_biryani_king)");
  }
  return warnings;
};

module.exports = { env, getMissingConfigWarnings };
