const mongoose = require("mongoose");
const { env } = require("./env");

const READY_STATE_LABELS = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

const sanitizeMongoMessage = (msg = "") =>
  String(msg).replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, "mongodb$1://***:***@");

let connectionState = {
  configured: Boolean(env.mongoUri),
  connected: false,
  dbName: null,
  lastError: null,
  lastConnectedAt: null,
};

const connectMongo = async () => {
  if (!env.mongoUri) {
    connectionState = {
      configured: false,
      connected: false,
      dbName: null,
      lastError: null,
      lastConnectedAt: null,
    };
    console.warn(
      "[MongoDB] MONGODB_URI is not configured in Backend/.env."
    );
    return null;
  }

  try {
    mongoose.set("strictQuery", true);

    const conn = await mongoose.connect(env.mongoUri, {
      autoIndex: !env.isProd,
      serverSelectionTimeoutMS: 10000,
    });

    connectionState = {
      configured: true,
      connected: true,
      dbName: conn.connection.name || "rg_biryani_king",
      lastError: null,
      lastConnectedAt: new Date().toISOString(),
    };

    const isAtlas = /^mongodb\+srv:\/\//i.test(env.mongoUri);
    console.log(
      `[MongoDB] ${isAtlas ? "MongoDB Atlas" : "Local MongoDB"} connected (database: ${connectionState.dbName}).`
    );

    mongoose.connection.on("disconnected", () => {
      connectionState.connected = false;
      console.warn("[MongoDB] Disconnected from MongoDB.");
    });

    mongoose.connection.on("reconnected", () => {
      connectionState.connected = true;
      connectionState.lastConnectedAt = new Date().toISOString();
      console.log("[MongoDB] Reconnected to MongoDB.");
    });

    mongoose.connection.on("error", (err) => {
      connectionState.connected = false;
      connectionState.lastError = sanitizeMongoMessage(err.message);
      console.error("[MongoDB] Runtime error:", connectionState.lastError);
    });

    return conn;
  } catch (error) {
    const safeError = sanitizeMongoMessage(error.message);
    connectionState = {
      configured: true,
      connected: false,
      dbName: null,
      lastError: safeError,
      lastConnectedAt: null,
    };
    console.error("[MongoDB] Connection failed:", safeError);
    return null;
  }
};

const pingMongo = async () => {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return { ok: false, latencyMs: null };
  }
  const start = Date.now();
  try {
    await mongoose.connection.db.admin().ping();
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err) {
    return { ok: false, latencyMs: null, error: sanitizeMongoMessage(err.message) };
  }
};

const getMongoStatus = () => ({
  configured: connectionState.configured,
  connected: connectionState.connected && mongoose.connection.readyState === 1,
  state: READY_STATE_LABELS[mongoose.connection.readyState] || "unknown",
  readyState: mongoose.connection.readyState,
  dbName: connectionState.dbName,
  lastConnectedAt: connectionState.lastConnectedAt,
  lastError: connectionState.lastError,
});

module.exports = { connectMongo, pingMongo, getMongoStatus, sanitizeMongoMessage };
