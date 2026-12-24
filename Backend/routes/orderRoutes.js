const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
  getCheckoutQuote,
  createOrder,
  verifyRazorpayPayment,
  getOrderByIdOrNumber,
  adminListOrders,
  adminUpdateOrderStatus,
  handleNotificationAction,
} = require("../controllers/orderController");

const router = express.Router();

// Single-use token-authenticated lock-screen push notification action (no permanent JWT needed)
router.post("/notification-action", handleNotificationAction);

router.use(authMiddleware);

router.post("/quote", getCheckoutQuote);
router.post("/", createOrder);
router.post("/verify-payment", verifyRazorpayPayment);

// Admin order routes (must be declared before /:id)
router.get(
  "/admin/all",
  authorize("admin", "super_admin", "outlet_manager", "support_staff"),
  adminListOrders
);
router.patch(
  "/admin/:id/status",
  authorize("admin", "super_admin", "outlet_manager"),
  adminUpdateOrderStatus
);

router.get("/:id", getOrderByIdOrNumber);

module.exports = router;
