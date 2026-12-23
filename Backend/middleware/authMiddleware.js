const mongoose = require("mongoose");
const { verifyToken, isAdminRole } = require("../utils/jwt");
const { User } = require("../models/mongo");

const ALL_ROLES = [
  "customer",
  "admin",
  "super_admin",
  "outlet_manager",
  "delivery_partner",
  "support_staff",
];

// Authenticate request using Bearer access token & verify LIVE MongoDB account state/role
const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is required!",
      });
    }

    const token = authHeader.split(" ")[1];
    const decoded = verifyToken(token);

    if (decoded.id && mongoose.Types.ObjectId.isValid(decoded.id)) {
      const user = await User.findById(decoded.id)
        .select("-passwordHash")
        .lean();

      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Account no longer exists.",
        });
      }

      if (!user.isActive || user.isBlocked) {
        return res.status(403).json({
          success: false,
          message: "Your account is inactive or blocked.",
        });
      }

      // Never trust role claims from token alone; use DB role
      req.user = {
        id: String(user._id),
        _id: user._id,
        name: user.name,
        mobile: user.mobile,
        email: user.email,
        profilePhoto: user.profilePhoto,
        profile_photo: user.profilePhoto,
        role: user.role,
        is_admin: isAdminRole(user.role) ? 1 : 0,
        managedOutletId: user.managedOutletId ? String(user.managedOutletId) : null,
        loyaltyTier: user.loyaltyTier,
        rewardPoints: user.rewardPoints,
        walletBalance: user.walletBalance,
        dateOfBirth: user.dateOfBirth,
        loginMethod: user.loginMethod,
        createdAt: user.createdAt,
      };
      return next();
    }

    // Legacy fallback if an older numeric SQLite token is encountered
    req.user = decoded;
    return next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token!",
    });
  }
};

// Strict Role-Based Access Control middleware
const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
  }

  const userRole = req.user.role || (req.user.is_admin === 1 ? "admin" : "customer");

  if (!allowedRoles.includes(userRole)) {
    return res.status(403).json({
      success: false,
      message: `Access denied. Required role: ${allowedRoles.join(" or ")}.`,
    });
  }

  return next();
};

// Admin / Super Admin shortcut (backward compatible)
const adminMiddleware = authorize("admin", "super_admin");

module.exports = {
  ALL_ROLES,
  authMiddleware,
  authorize,
  adminMiddleware,
};
