const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
  getRiderProfile,
  toggleAvailability,
  getRiderAssignments,
  respondToAssignment,
  updateDeliveryStatus,
  regenerateDeliveryOtp,
  postRiderLocation,
  getOrderTracking,
  adminListPartners,
  adminAssignOrder,
  getMyNotifications,
  markNotificationsRead,
} = require("../controllers/deliveryController");

const router = express.Router();

router.use(authMiddleware);

// Notifications (any authenticated user)
router.get("/notifications", getMyNotifications);
router.patch("/notifications/read", markNotificationsRead);

// Authorized live order tracking snapshot
router.get("/orders/:orderId/tracking", getOrderTracking);

// Shadowfax-only delivery policy: own-rider mutation endpoints return 410 Gone
const ownRiderDisabled = (_req, res) =>
  res.status(410).json({
    success: false,
    message: "RG Biryani King uses Shadowfax-only delivery. In-house rider workflows are disabled.",
  });

// Delivery partner endpoints (disabled — Shadowfax handles all deliveries)
router.get("/me", authorize("admin", "super_admin"), getRiderProfile);
router.patch("/availability", ownRiderDisabled);
router.get("/assignments", ownRiderDisabled);
router.post("/assignments/:id/respond", ownRiderDisabled);
router.patch("/orders/:orderId/status", ownRiderDisabled);
router.post("/orders/:orderId/delivery-otp", authorize("customer", "admin", "super_admin", "outlet_manager"), regenerateDeliveryOtp);
router.post("/orders/:orderId/location", ownRiderDisabled);

// Admin / Outlet manager endpoints (legacy partner read preserved; manual own-rider assign disabled)
router.get(
  "/admin/partners",
  authorize("admin", "super_admin", "outlet_manager"),
  adminListPartners
);
router.post(
  "/admin/assign",
  authorize("admin", "super_admin", "outlet_manager"),
  ownRiderDisabled
);

module.exports = router;
