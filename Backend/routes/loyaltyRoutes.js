const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
  getMyLoyalty,
  adminGetLoyaltyOverview,
  adminUpdateLoyaltyConfig,
  adminUpdateGrantStatus,
} = require("../controllers/loyaltyController");

const router = express.Router();

router.use(authMiddleware);

router.get("/me", getMyLoyalty);
router.get("/admin/overview", authorize("admin", "super_admin"), adminGetLoyaltyOverview);
router.patch("/admin/config", authorize("admin", "super_admin"), adminUpdateLoyaltyConfig);
router.patch("/admin/grants/:id", authorize("admin", "super_admin", "support_staff"), adminUpdateGrantStatus);

module.exports = router;
