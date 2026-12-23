const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
  getMyRewards,
  earnPointsForOrder,
  redeemPoints,
  reverseOrderPoints,
  adminRewardSummary,
} = require("../controllers/rewardController");

const router = express.Router();

router.use(authMiddleware);

router.get("/me", getMyRewards);
router.post("/earn/:orderId", earnPointsForOrder);
router.post("/redeem", redeemPoints);
router.post("/reverse/:orderId", authorize("admin", "super_admin"), reverseOrderPoints);
router.get("/admin/summary", authorize("admin", "super_admin"), adminRewardSummary);

module.exports = router;
