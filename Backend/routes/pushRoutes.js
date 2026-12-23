const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
  getVapidPublicKey,
  subscribeDevice,
  unsubscribeDevice,
  listMyDevices,
  sendTestPush,
} = require("../controllers/pushController");

const router = express.Router();

// Strictly authorized admins & super admins ONLY (customers/riders can never subscribe)
router.use(authMiddleware, authorize("admin", "super_admin"));

router.get("/public-key", getVapidPublicKey);
router.post("/subscribe", subscribeDevice);
router.delete("/unsubscribe", unsubscribeDevice);
router.get("/devices", listMyDevices);
router.post("/test", sendTestPush);

module.exports = router;
