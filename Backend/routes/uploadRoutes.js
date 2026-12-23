const express = require("express");
const router = express.Router();

const upload = require("../middleware/uploadMiddleware");

const {
  uploadImage,
} = require("../controllers/uploadController");

const {
  authMiddleware,
  adminMiddleware,
} = require("../middleware/authMiddleware");

// Admin Image Upload API
router.post(
  "/image",
  authMiddleware,
  adminMiddleware,
  upload.single("image"),
  uploadImage
);

module.exports = router;