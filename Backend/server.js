const http = require("http");
const express = require("express");
const cookieParser = require("cookie-parser");

// =================================
// ENVIRONMENT CONFIG
// =================================
const { env, getMissingConfigWarnings } = require("./config/env");

// =================================
// DATABASE CONNECTIONS & MODELS
// =================================
require("./models/userModel");
require("./models/otpModel");
const mongoModels = require("./models/mongo");
const { connectMongo, pingMongo, getMongoStatus } = require("./config/mongo");

// =================================
// SECURITY & ERROR MIDDLEWARE
// =================================
const {
  helmetMiddleware,
  corsMiddleware,
  mongoSanitizeMiddleware,
  apiLimiter,
  authLimiter,
} = require("./middleware/securityMiddleware");
const { notFoundHandler, errorHandler } = require("./middleware/errorMiddleware");
const { authMiddleware } = require("./middleware/authMiddleware");

// =================================
// ROUTES
// =================================
const authRoutes = require("./routes/authRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const catalogRoutes = require("./routes/catalogRoutes");
const profileRoutes = require("./routes/profileRoutes");
const adminCatalogRoutes = require("./routes/adminCatalogRoutes");
const cartRoutes = require("./routes/cartRoutes");
const orderRoutes = require("./routes/orderRoutes");
const deliveryRoutes = require("./routes/deliveryRoutes");
const superAdminRoutes = require("./routes/superAdminRoutes");
const aiRoutes = require("./routes/aiRoutes");
const rewardRoutes = require("./routes/rewardRoutes");
const supportRoutes = require("./routes/supportRoutes");
const cmsRoutes = require("./routes/cmsRoutes");
const loyaltyRoutes = require("./routes/loyaltyRoutes");
const franchiseRoutes = require("./routes/franchiseRoutes");
const deliveryPricingRoutes = require("./routes/deliveryPricingRoutes");
const invoiceRoutes = require("./routes/invoiceRoutes");
const donationRoutes = require("./routes/donationRoutes");
const financeRoutes = require("./routes/financeRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const centralAdminRoutes = require("./routes/centralAdminRoutes");
const shadowfaxRoutes = require("./routes/shadowfaxRoutes");
const pushRoutes = require("./routes/pushRoutes");
const customerPushRoutes = require("./routes/customerPushRoutes");

// =================================
// SOCKET.IO
// =================================
const { initSocket, getIO } = require("./sockets");

const MONGO_MODEL_COUNT = Object.keys(mongoModels).filter(
  (key) => !["ORDER_STATUSES", "MEDIA_FOLDERS"].includes(key)
).length;

// =================================
// EXPRESS APP & HTTP SERVER
// =================================
const app = express();
const httpServer = http.createServer(app);

app.set("trust proxy", 1);

app.use(helmetMiddleware);
app.use(corsMiddleware);
app.use(
  express.json({
    limit: "2mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(mongoSanitizeMiddleware);
app.use(cookieParser());

// Apply general rate limiter to API routes
app.use("/api", apiLimiter);

// =================================
// MAIN TEST & HEALTH APIS
// =================================
app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "RG Biryani King Backend is Running!",
    brand: "RG Biryani King — 100% Pure Vegetarian",
  });
});

app.get("/api/health", async (_req, res) => {
  const io = getIO();
  const mongoStatus = getMongoStatus();
  const mongoPing = mongoStatus.connected ? await pingMongo() : { ok: false, latencyMs: null };
  const isHealthy = !mongoStatus.configured || (mongoStatus.connected && mongoPing.ok);

  res.status(isHealthy ? 200 : 503).json({
    success: isHealthy,
    status: isHealthy ? "ok" : "degraded",
    uptimeSeconds: Math.round(process.uptime()),
    environment: env.nodeEnv,
    databases: {
      sqlite: { connected: true, mode: "legacy-active" },
      mongodb: {
        ...mongoStatus,
        pingOk: mongoPing.ok,
        pingLatencyMs: mongoPing.latencyMs,
        modelsRegistered: MONGO_MODEL_COUNT,
      },
    },
    realtime: {
      socketIo: Boolean(io),
      connectedClients: io ? io.engine.clientsCount : 0,
    },
    warnings: getMissingConfigWarnings(),
    timestamp: new Date().toISOString(),
  });
});

// =================================
// API ROUTES
// =================================
app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/catalog", catalogRoutes);
app.use("/api/admin", adminCatalogRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/delivery", deliveryRoutes);
app.use("/api/super-admin", superAdminRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/rewards", rewardRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/cms", cmsRoutes);
app.use("/api/loyalty", loyaltyRoutes);
app.use("/api/franchise", franchiseRoutes);
app.use("/api/delivery-pricing", deliveryPricingRoutes);
app.use("/api/invoices", invoiceRoutes);
app.use("/api/donations", donationRoutes);
app.use("/api/finance", financeRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/central-admin", centralAdminRoutes);
app.use("/api/shadowfax", shadowfaxRoutes);
app.use("/api/push", pushRoutes);
app.use("/api/customer-push", customerPushRoutes);

// =================================
// 404 & GLOBAL ERROR HANDLERS
// =================================
app.use(notFoundHandler);
app.use(errorHandler);

// =================================
// SAFE PORT LISTENER (NEVER KILLS EXISTING PORT 5000 PROCESS)
// =================================
const listenWithFallback = (preferredPort, maxAttempts = 5) =>
  new Promise((resolve, reject) => {
    let currentPort = preferredPort;
    let attempts = 0;

    const tryListen = () => {
      attempts += 1;
      httpServer.once("error", (err) => {
        if (err.code === "EADDRINUSE" && attempts < maxAttempts) {
          console.warn(
            `[Server] Port ${currentPort} is already in use (leaving existing process untouched). Trying port ${currentPort + 1}...`
          );
          currentPort += 1;
          setTimeout(tryListen, 100);
        } else {
          reject(err);
        }
      });

      httpServer.listen(currentPort, () => {
        resolve(currentPort);
      });
    };

    tryListen();
  });

// =================================
// START SERVER: DB FIRST -> THEN SOCKET.IO -> THEN LISTEN
// =================================
const startServer = async () => {
  const conn = await connectMongo();
  if (!conn) {
    const status = getMongoStatus();
    throw new Error(
      `MongoDB connection failed before startup: ${status.lastError || "MONGODB_URI missing or unreachable"}`
    );
  }

  const ping = await pingMongo();
  if (!ping.ok) {
    throw new Error(
      `MongoDB ping check failed before startup: ${ping.error || "Unknown error"}`
    );
  }
  console.log(`[MongoDB] Verified with ping (${ping.latencyMs}ms).`);

  // Initialize Socket.IO ONLY after MongoDB connects and passes ping check
  initSocket(httpServer);
  console.log("[Socket.IO] Initialized after MongoDB connection verified.");

  const warnings = getMissingConfigWarnings();
  if (warnings.length > 0) {
    warnings.forEach((w) => console.warn(`[Config Warning] ${w}`));
  }

  const preferredPort = Number(process.env.BACKEND_V2_PORT) || env.port;
  const activePort = await listenWithFallback(preferredPort);

  console.log("========================================");
  console.log("  RG Biryani King Backend Started!");
  console.log(`  Port: ${activePort} | Env: ${env.nodeEnv}`);
  console.log(`  Health: http://localhost:${activePort}/api/health`);
  console.log("========================================");

  return activePort;
};

if (require.main === module) {
  startServer().catch((err) => {
    console.error("[Startup Error]", err.message);
    process.exit(1);
  });
}

module.exports = { app, httpServer, startServer };
