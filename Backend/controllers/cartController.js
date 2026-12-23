const { Cart, Coupon, Product } = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { resolveEligibleOutlet, calculateCartPricing } = require("../services/checkoutService");

const findOrCreateCart = async (userId) => {
  let cart = await Cart.findOne({ userId });
  if (!cart) {
    cart = await Cart.create({ userId, items: [] });
  }
  return cart;
};

const buildCartResponse = async (cart, { lat, lng, userId }) => {
  const outlet = await resolveEligibleOutlet(parseFloat(lat), parseFloat(lng));
  const [computed, availableCoupons] = await Promise.all([
    calculateCartPricing({
      rawItems: cart.items || [],
      outlet,
      couponCode: cart.couponCode,
      userId,
    }),
    Coupon.find({ isActive: true, expiresAt: { $gt: new Date() } })
      .select("code title description discountType discountValue maxDiscountAmount minCartValue firstOrderOnly expiresAt")
      .sort({ minCartValue: 1 })
      .lean(),
  ]);

  return {
    cartId: String(cart._id),
    items: computed.items,
    unavailableItems: computed.unavailableItems,
    pricing: computed.pricing,
    couponCode: computed.coupon ? computed.coupon.code : null,
    coupon: computed.coupon,
    couponMessage: computed.couponMessage,
    availableCoupons,
    routedOutlet: outlet
      ? {
          id: outlet._id,
          name: outlet.name,
          area: outlet.area,
          code: outlet.code,
          distanceKm: outlet.distanceKm,
          withinRadius: outlet.withinRadius,
          avgPrepTimeMins: outlet.avgPrepTimeMins || 22,
        }
      : null,
  };
};

const getCart = async (req, res, next) => {
  try {
    const cart = await findOrCreateCart(req.user.id);
    const data = await buildCartResponse(cart, {
      lat: req.query.lat,
      lng: req.query.lng,
      userId: req.user.id,
    });
    return sendSuccess(res, { cart: data });
  } catch (err) {
    next(err);
  }
};

const addCartItem = async (req, res, next) => {
  try {
    const {
      productId,
      quantity = 1,
      variantLabel = null,
      addOns = [],
      specialInstructions = "",
    } = req.body || {};

    const product = await Product.findById(productId).lean();
    if (!product || !product.isAvailable) {
      return sendError(res, "This dish is currently unavailable.", 400);
    }

    const qty = Math.max(1, Math.min(20, parseInt(quantity, 10) || 1));
    const cart = await findOrCreateCart(req.user.id);

    const matchIndex = cart.items.findIndex(
      (i) =>
        String(i.productId) === String(productId) &&
        (i.variantLabel || null) === (variantLabel || null) &&
        (i.specialInstructions || "") === String(specialInstructions || "").trim() &&
        JSON.stringify((i.addOns || []).map((a) => a.name).sort()) ===
          JSON.stringify((addOns || []).map((a) => a.name).sort())
    );

    if (matchIndex >= 0) {
      cart.items[matchIndex].quantity = Math.min(20, cart.items[matchIndex].quantity + qty);
    } else {
      cart.items.push({
        productId: product._id,
        quantity: qty,
        variantLabel: variantLabel || null,
        unitPrice: product.discountPrice ?? product.price, // recomputed authoritatively on read/checkout
        addOns: Array.isArray(addOns) ? addOns : [],
        specialInstructions: String(specialInstructions || "").trim().slice(0, 250),
      });
    }

    await cart.save();
    const data = await buildCartResponse(cart, {
      lat: req.query.lat,
      lng: req.query.lng,
      userId: req.user.id,
    });
    return sendSuccess(res, { cart: data }, "Added to cart!");
  } catch (err) {
    next(err);
  }
};

const updateCartItem = async (req, res, next) => {
  try {
    const cart = await findOrCreateCart(req.user.id);
    const item = cart.items.id(req.params.itemId);
    if (!item) return sendError(res, "Cart item not found.", 404);

    if (req.body.quantity !== undefined) {
      const qty = parseInt(req.body.quantity, 10);
      if (qty <= 0) {
        item.deleteOne();
      } else {
        item.quantity = Math.min(20, qty);
      }
    }
    if (req.body.specialInstructions !== undefined) {
      item.specialInstructions = String(req.body.specialInstructions).trim().slice(0, 250);
    }

    await cart.save();
    const data = await buildCartResponse(cart, {
      lat: req.query.lat,
      lng: req.query.lng,
      userId: req.user.id,
    });
    return sendSuccess(res, { cart: data }, "Cart updated.");
  } catch (err) {
    next(err);
  }
};

const removeCartItem = async (req, res, next) => {
  try {
    const cart = await findOrCreateCart(req.user.id);
    const item = cart.items.id(req.params.itemId);
    if (!item) return sendError(res, "Cart item not found.", 404);
    item.deleteOne();
    await cart.save();
    const data = await buildCartResponse(cart, {
      lat: req.query.lat,
      lng: req.query.lng,
      userId: req.user.id,
    });
    return sendSuccess(res, { cart: data }, "Item removed.");
  } catch (err) {
    next(err);
  }
};

const clearCart = async (req, res, next) => {
  try {
    const cart = await findOrCreateCart(req.user.id);
    cart.items = [];
    cart.couponCode = null;
    await cart.save();
    const data = await buildCartResponse(cart, { userId: req.user.id });
    return sendSuccess(res, { cart: data }, "Cart cleared.");
  } catch (err) {
    next(err);
  }
};

const mergeGuestCart = async (req, res, next) => {
  try {
    const guestItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const cart = await findOrCreateCart(req.user.id);

    for (const raw of guestItems) {
      if (!raw?.productId) continue;
      const product = await Product.findById(raw.productId).lean();
      if (!product || !product.isAvailable) continue;

      const qty = Math.max(1, Math.min(20, parseInt(raw.quantity, 10) || 1));
      const existing = cart.items.find(
        (i) =>
          String(i.productId) === String(product._id) &&
          (i.variantLabel || null) === (raw.variantLabel || null)
      );

      if (existing) {
        existing.quantity = Math.min(20, existing.quantity + qty);
      } else {
        cart.items.push({
          productId: product._id,
          quantity: qty,
          variantLabel: raw.variantLabel || null,
          unitPrice: product.discountPrice ?? product.price,
          addOns: Array.isArray(raw.addOns) ? raw.addOns : [],
          specialInstructions: String(raw.specialInstructions || "").slice(0, 250),
        });
      }
    }

    await cart.save();
    const data = await buildCartResponse(cart, {
      lat: req.body?.lat,
      lng: req.body?.lng,
      userId: req.user.id,
    });
    return sendSuccess(res, { cart: data }, "Cart synced!");
  } catch (err) {
    next(err);
  }
};

const applyCoupon = async (req, res, next) => {
  try {
    const code = String(req.body?.code || "").trim().toUpperCase();
    if (!code) return sendError(res, "Please enter a coupon code.", 400);

    const cart = await findOrCreateCart(req.user.id);
    const outlet = await resolveEligibleOutlet(
      parseFloat(req.body?.lat),
      parseFloat(req.body?.lng)
    );
    const check = await calculateCartPricing({
      rawItems: cart.items,
      outlet,
      couponCode: code,
      userId: req.user.id,
    });

    if (!check.couponValid) {
      return sendError(res, check.couponMessage || "Coupon cannot be applied.", 400);
    }

    cart.couponCode = code;
    await cart.save();
    const data = await buildCartResponse(cart, {
      lat: req.body?.lat,
      lng: req.body?.lng,
      userId: req.user.id,
    });
    return sendSuccess(res, { cart: data }, check.couponMessage);
  } catch (err) {
    next(err);
  }
};

const removeCoupon = async (req, res, next) => {
  try {
    const cart = await findOrCreateCart(req.user.id);
    cart.couponCode = null;
    await cart.save();
    const data = await buildCartResponse(cart, { userId: req.user.id });
    return sendSuccess(res, { cart: data }, "Coupon removed.");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
  mergeGuestCart,
  applyCoupon,
  removeCoupon,
};
