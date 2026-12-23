const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
  getPublicDeliveryPricing,
  estimateRoadDeliveryFee,
  adminGetDeliveryPricing,
  adminUpdateGlobalDeliveryPricing,
  adminUpdateOutletDeliveryPricing,
} = require("../controllers/deliveryPricingController");

const router = express.Router();

// Public transparent rules & live road-distance estimate
router.get("/public", getPublicDeliveryPricing);
router.get("/estimate", estimateRoadDeliveryFee);

// Protected Admin & Super Admin slab management
router.use(authMiddleware, authorize("admin", "super_admin"));

router.get("/admin", adminGetDeliveryPricing);
router.patch("/admin/global", adminUpdateGlobalDeliveryPricing);
router.patch("/admin/outlets/:outletId", adminUpdateOutletDeliveryPricing);

module.exports = router;
