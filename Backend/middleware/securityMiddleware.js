const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const cors = require("cors");
const { env } = require("../config/env");

const corsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser requests (curl, server-to-server, mobile apps)
    if (!origin) return callback(null, true);
    if (env.allowedOrigins.includes(origin) || !env.isProd) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests from this IP, please try again shortly.",
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts. Please wait and try again.",
  },
});

const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many OTP requests. Please try again after a few minutes.",
  },
});

const franchiseLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many franchise enquiries from this IP. Please try again later.",
  },
});

const helmetMiddleware = helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
});

// Express 5-safe recursive NoSQL injection guard (strips $-prefixed and dotted keys from body)
const stripUnsafeKeys = (obj) => {
  if (!obj || typeof obj !== "object") return;
  if (Array.isArray(obj)) {
    obj.forEach(stripUnsafeKeys);
    return;
  }
  for (const key of Object.keys(obj)) {
    if (key.startsWith("$") || key.includes(".")) {
      delete obj[key];
    } else {
      stripUnsafeKeys(obj[key]);
    }
  }
};

const mongoSanitizeMiddleware = (req, _res, next) => {
  if (req.body && typeof req.body === "object") {
    stripUnsafeKeys(req.body);
  }
  next();
};

const corsMiddleware = cors(corsOptions);

module.exports = {
  helmetMiddleware,
  corsMiddleware,
  corsOptions,
  mongoSanitizeMiddleware,
  apiLimiter,
  authLimiter,
  otpLimiter,
  franchiseLimiter,
};
