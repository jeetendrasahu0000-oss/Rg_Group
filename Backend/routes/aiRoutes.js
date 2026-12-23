const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { recommendFood } = require("../controllers/aiController");

const router = express.Router();

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many AI assistant requests. Please wait a moment.",
  },
});

router.post("/recommend", aiLimiter, recommendFood);

module.exports = router;
