const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
  getStatus,
  checkPincodeServiceability,
  checkOutletsServiceability,
  shipOrderWithShadowfax,
  getShipmentTracking,
  listShipments,
  cancelShadowfaxShipment,
  listWebhookLogs,
  handleShadowfaxWebhook,
  runStagingTestBooking,
} = require("../controllers/shadowfaxController");

const router = express.Router();

// Optional public webhook receiver (HMAC-verified, inactive until SHADOWFAX_WEBHOOK_SECRET is set)
router.post("/webhook", handleShadowfaxWebhook);

router.use(authMiddleware);

// Customer or Admin tracking snapshot (strict ownership enforced in controller)
router.get("/shipments/:orderId/track", getShipmentTracking);

// Admin & Super Admin endpoints
router.get("/status", authorize("admin", "super_admin"), getStatus);
router.get("/serviceability", authorize("admin", "super_admin"), checkPincodeServiceability);
router.get("/outlets-serviceability", authorize("admin", "super_admin"), checkOutletsServiceability);
router.post("/orders/:orderId/ship", authorize("admin", "super_admin"), shipOrderWithShadowfax);
router.get("/shipments", authorize("admin", "super_admin"), listShipments);
router.post("/shipments/:shipmentId/cancel", authorize("admin", "super_admin"), cancelShadowfaxShipment);
router.get("/webhooks", authorize("admin", "super_admin"), listWebhookLogs);
router.post("/test-booking", authorize("super_admin"), runStagingTestBooking);

module.exports = router;
