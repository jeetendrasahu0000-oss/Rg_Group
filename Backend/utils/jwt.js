const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { env } = require("../config/env");

const ACCESS_EXPIRES_IN = process.env.JWT_ACCESS_EXPIRES_IN || "15m";
const REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || "90d";
const REFRESH_TTL_MS = 90 * 24 * 60 * 60 * 1000;

const hashToken = (token) =>
  crypto.createHash("sha256").update(String(token)).digest("hex");

const isAdminRole = (role) => role === "admin" || role === "super_admin";

const generateAccessToken = (user) => {
  const userId = String(user._id || user.id);
  const role = user.role || (user.is_admin === 1 ? "admin" : "customer");

  return jwt.sign(
    {
      id: userId,
      mobile: user.mobile || null,
      role,
      is_admin: isAdminRole(role) ? 1 : 0,
      managedOutletId: user.managedOutletId ? String(user.managedOutletId) : null,
      type: "access",
    },
    env.jwtSecret,
    { expiresIn: ACCESS_EXPIRES_IN }
  );
};

// Legacy alias kept for compatibility
const generateToken = generateAccessToken;

const generateRefreshToken = (user) => {
  const userId = String(user._id || user.id);
  return jwt.sign(
    {
      id: userId,
      jti: crypto.randomUUID(),
      type: "refresh",
    },
    env.jwtRefreshSecret || env.jwtSecret,
    { expiresIn: REFRESH_EXPIRES_IN }
  );
};

const verifyToken = (token) => {
  const decoded = jwt.verify(token, env.jwtSecret);
  if (decoded.type && decoded.type !== "access") {
    throw new Error("Invalid access token type");
  }
  return decoded;
};

const verifyRefreshToken = (token) => {
  const decoded = jwt.verify(token, env.jwtRefreshSecret || env.jwtSecret);
  if (decoded.type !== "refresh") {
    throw new Error("Invalid refresh token type");
  }
  return decoded;
};

const generateProfileToken = (user) => {
  const userId = String(user._id || user.id);
  return jwt.sign(
    {
      id: userId,
      purpose: "complete_profile",
    },
    env.jwtSecret,
    { expiresIn: "10m" }
  );
};

const verifyProfileToken = (token) => {
  const decoded = jwt.verify(token, env.jwtSecret);
  if (decoded.purpose !== "complete_profile") {
    throw new Error("Invalid profile token");
  }
  return decoded;
};

const getRefreshExpiryDate = () => {
  // Match 90-day persistent session policy for Customer, Admin, Super Admin & Staff
  return new Date(Date.now() + REFRESH_TTL_MS);
};

module.exports = {
  ACCESS_EXPIRES_IN,
  REFRESH_EXPIRES_IN,
  REFRESH_TTL_MS,
  hashToken,
  isAdminRole,
  generateAccessToken,
  generateToken,
  generateRefreshToken,
  verifyToken,
  verifyRefreshToken,
  generateProfileToken,
  verifyProfileToken,
  getRefreshExpiryDate,
};
