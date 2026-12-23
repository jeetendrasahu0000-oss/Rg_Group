const express = require("express");
const router = express.Router();

const {
  requestOTP,
  verifyLoginOTP,
  googleLogin,
  refreshSession,
  logout,
  logoutAll,
  getSessions,
  getMe,
  updateProfile,
} = require("../controllers/authController");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const { otpLimiter } = require("../middleware/securityMiddleware");

// Mobile OTP Auth
router.post("/request-otp", otpLimiter, requestOTP);
router.post("/verify-otp", verifyLoginOTP);

// Google OAuth
router.post("/google", googleLogin);

// JWT Session Management & Refresh Rotation
router.post("/refresh", refreshSession);
router.post("/logout", logout);
router.post("/logout-all", authMiddleware, logoutAll);
router.get("/sessions", authMiddleware, getSessions);

// Current User Profile
router.get("/me", authMiddleware, getMe);
router.get("/profile", authMiddleware, getMe);
router.patch("/profile", authMiddleware, updateProfile);

// Role-Based Access Control verification endpoints (all 6 roles)
router.get("/rbac/customer", authMiddleware, authorize("customer", "admin", "super_admin"), (_req, res) => {
  res.json({ success: true, scope: "customer" });
});
router.get("/rbac/admin", authMiddleware, authorize("admin", "super_admin"), (_req, res) => {
  res.json({ success: true, scope: "admin" });
});
router.get("/rbac/super-admin", authMiddleware, authorize("super_admin"), (_req, res) => {
  res.json({ success: true, scope: "super_admin" });
});
router.get("/rbac/outlet-manager", authMiddleware, authorize("outlet_manager", "admin", "super_admin"), (_req, res) => {
  res.json({ success: true, scope: "outlet_manager" });
});
router.get("/rbac/delivery-partner", authMiddleware, authorize("delivery_partner", "admin", "super_admin"), (_req, res) => {
  res.json({ success: true, scope: "delivery_partner" });
});
router.get("/rbac/support-staff", authMiddleware, authorize("support_staff", "admin", "super_admin"), (_req, res) => {
  res.json({ success: true, scope: "support_staff" });
});

module.exports = router;
