const express = require("express");
const { authMiddleware } = require("../middleware/authMiddleware");
const {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
  mergeGuestCart,
  applyCoupon,
  removeCoupon,
} = require("../controllers/cartController");

const router = express.Router();

router.use(authMiddleware);

router.get("/", getCart);
router.post("/items", addCartItem);
router.patch("/items/:itemId", updateCartItem);
router.delete("/items/:itemId", removeCartItem);
router.delete("/", clearCart);
router.post("/merge", mergeGuestCart);
router.post("/coupon", applyCoupon);
router.delete("/coupon", removeCoupon);

module.exports = router;
