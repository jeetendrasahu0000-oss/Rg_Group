const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
  getCentralAnalytics,
  globalSearch,
  listCustomers,
  listInventory,
  updateInventoryItem,
  reassignOrderOutlet,
  listPayments,
  listReviews,
  updateReviewApproval,
  getLiveRiders,
  getDeliveryIntegration,
  updateDeliveryIntegration,
  testDeliveryIntegration,
  handleDeliveryWebhook,
} = require("../controllers/centralAdminController");

const router = express.Router();

// Public HMAC-verified third-party delivery provider webhook
router.post("/webhooks/delivery-provider", handleDeliveryWebhook);

// All remaining endpoints require authentication
router.use(authMiddleware);

router.get("/analytics", authorize("admin", "super_admin", "outlet_manager"), getCentralAnalytics);
router.get("/search", authorize("admin", "super_admin", "outlet_manager"), globalSearch);
router.get("/customers", authorize("admin", "super_admin", "support_staff"), listCustomers);
router.get("/inventory", authorize("admin", "super_admin", "outlet_manager"), listInventory);
router.patch("/inventory/:id", authorize("admin", "super_admin", "outlet_manager"), updateInventoryItem);
router.patch("/orders/:id/outlet", authorize("admin", "super_admin"), reassignOrderOutlet);
router.get("/payments", authorize("admin", "super_admin"), listPayments);
router.get("/reviews", authorize("admin", "super_admin", "support_staff"), listReviews);
router.patch("/reviews/:id", authorize("admin", "super_admin"), updateReviewApproval);
router.get("/live-riders", authorize("admin", "super_admin", "outlet_manager"), getLiveRiders);

// Sensitive third-party delivery API credentials (STRICTLY super_admin)
router.get("/delivery-integration", authorize("super_admin"), getDeliveryIntegration);
router.patch("/delivery-integration", authorize("super_admin"), updateDeliveryIntegration);
router.post("/delivery-integration/test", authorize("super_admin"), testDeliveryIntegration);

module.exports = router;
