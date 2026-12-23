const express = require("express");
const { authMiddleware } = require("../middleware/authMiddleware");
const {
  getCustomerPublicKey,
  getPreferences,
  updatePreferences,
  subscribeCustomerDevice,
  listMyDevices,
  unsubscribeCustomerDevice,
  getMyNotificationHistory,
  markNotificationRead,
  markAllNotificationsRead,
  sendMyTestPush,
} = require("../controllers/customerPushController");

const router = express.Router();

// Strictly authenticated & owner-isolated (every query scopes by req.user.id)
router.use(authMiddleware);

router.get("/public-key", getCustomerPublicKey);
router.get("/preferences", getPreferences);
router.patch("/preferences", updatePreferences);
router.post("/subscribe", subscribeCustomerDevice);
router.get("/devices", listMyDevices);
router.delete("/unsubscribe", unsubscribeCustomerDevice);
router.get("/history", getMyNotificationHistory);
router.patch("/history/:id/read", markNotificationRead);
router.patch("/history/read-all", markAllNotificationsRead);
router.post("/test", sendMyTestPush);

module.exports = router;
