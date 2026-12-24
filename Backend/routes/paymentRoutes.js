const express = require("express");
const { handleRazorpayWebhook } = require("../controllers/razorpayWebhookController");

const router = express.Router();

// Official Razorpay Webhook (HMAC-SHA256 verified against req.rawBody)
router.post("/webhook", handleRazorpayWebhook);

module.exports = router;
