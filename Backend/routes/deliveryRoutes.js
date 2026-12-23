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

// Delivery partner endpoints
router.get("/me", authorize("delivery_partner", "admin", "super_admin"), getRiderProfile);
router.patch("/availability", authorize("delivery_partner"), toggleAvailability);
router.get("/assignments", authorize("delivery_partner"), getRiderAssignments);
router.post("/assignments/:id/respond", authorize("delivery_partner"), respondToAssignment);
router.patch("/orders/:orderId/status", authorize("delivery_partner"), updateDeliveryStatus);
router.post("/orders/:orderId/delivery-otp", authorize("customer", "admin", "super_admin", "outlet_manager"), regenerateDeliveryOtp);
router.post("/orders/:orderId/location", authorize("delivery_partner"), postRiderLocation);

// Admin / Outlet manager assignment endpoints
router.get(
  "/admin/partners",
  authorize("admin", "super_admin", "outlet_manager"),
  adminListPartners
);
router.post(
  "/admin/assign",
  authorize("admin", "super_admin", "outlet_manager"),
  adminAssignOrder
);

module.exports = router;
