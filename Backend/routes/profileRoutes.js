const express = require("express");
const { authMiddleware } = require("../middleware/authMiddleware");
const {
  getAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
  detectLocationAddress,
  getWishlist,
  addToWishlist,
  removeFromWishlist,
  getMyOrders,
  getMyRewards,
} = require("../controllers/profileController");

const router = express.Router();

// All profile routes require valid JWT authentication
router.use(authMiddleware);

router.get("/addresses", getAddresses);
router.post("/addresses", addAddress);
router.post("/addresses/detect-location", detectLocationAddress);
router.patch("/addresses/:id/default", setDefaultAddress);
router.patch("/addresses/:id", updateAddress);
router.delete("/addresses/:id", deleteAddress);

router.get("/wishlist", getWishlist);
router.post("/wishlist", addToWishlist);
router.delete("/wishlist/:productId", removeFromWishlist);

router.get("/orders", getMyOrders);
router.get("/rewards", getMyRewards);

module.exports = router;
