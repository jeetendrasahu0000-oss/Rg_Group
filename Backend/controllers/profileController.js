const axios = require("axios");
const { Address, Wishlist, Order, Reward, User } = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");

/* ---- SAVED ADDRESSES ---- */
const getAddresses = async (req, res, next) => {
  try {
    const addresses = await Address.find({ userId: req.user.id })
      .sort({ isDefault: -1, createdAt: -1 })
      .lean();
    return sendSuccess(res, { addresses });
  } catch (err) {
    next(err);
  }
};

const addAddress = async (req, res, next) => {
  try {
    const {
      label = "Home",
      recipientName,
      phone,
      houseFlat,
      streetArea,
      landmark = "",
      city,
      state = "",
      pincode,
      latitude,
      longitude,
      isDefault = false,
      source = "MANUAL",
    } = req.body || {};

    if (!houseFlat || !streetArea || !city || !pincode) {
      return sendError(res, "House/Flat, Street/Area, City and Pincode are required.", 400);
    }

    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    const hasCoords = Number.isFinite(latNum) && Number.isFinite(lngNum) && (latNum !== 0 || lngNum !== 0);

    // Duplicate prevention on normalized address
    const existingDup = await Address.findOne({
      userId: req.user.id,
      pincode: String(pincode).trim(),
      streetArea: { $regex: `^${String(streetArea).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
      houseFlat: { $regex: `^${String(houseFlat).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
    }).lean();
    if (existingDup) {
      return sendError(res, "This address is already saved in your profile.", 409);
    }

    if (isDefault) {
      await Address.updateMany({ userId: req.user.id }, { $set: { isDefault: false } });
    }

    const validSource = ["GPS", "MANUAL", "MAP"].includes(source) ? source : "MANUAL";
    const address = await Address.create({
      userId: req.user.id,
      label,
      recipientName: recipientName || req.user.name || "",
      phone: phone || req.user.mobile || "",
      houseFlat: String(houseFlat).trim(),
      streetArea: String(streetArea).trim(),
      landmark: String(landmark).trim(),
      city: String(city).trim(),
      state: String(state).trim(),
      pincode: String(pincode).trim(),
      location: {
        type: "Point",
        coordinates: hasCoords ? [lngNum, latNum] : [0, 0],
      },
      isDefault: Boolean(isDefault),
      source: validSource,
    });

    return sendSuccess(res, { address }, "Address saved.", 201);
  } catch (err) {
    next(err);
  }
};

const updateAddress = async (req, res, next) => {
  try {
    const allowed = [
      "label",
      "recipientName",
      "phone",
      "houseFlat",
      "streetArea",
      "landmark",
      "city",
      "state",
      "pincode",
      "isDefault",
    ];
    const updates = {};
    allowed.forEach((k) => {
      if (req.body?.[k] !== undefined) updates[k] = req.body[k];
    });
    if (req.body?.latitude !== undefined && req.body?.longitude !== undefined) {
      updates.location = {
        type: "Point",
        coordinates: [Number(req.body.longitude) || 0, Number(req.body.latitude) || 0],
      };
    }
    if (updates.isDefault) {
      await Address.updateMany({ userId: req.user.id }, { $set: { isDefault: false } });
    }

    const address = await Address.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );
    if (!address) return sendError(res, "Address not found.", 404);
    return sendSuccess(res, { address }, "Address updated.");
  } catch (err) {
    next(err);
  }
};

const deleteAddress = async (req, res, next) => {
  try {
    const deleted = await Address.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id,
    });
    if (!deleted) {
      return sendError(res, "Address not found.", 404);
    }
    return sendSuccess(res, {}, "Address deleted.");
  } catch (err) {
    next(err);
  }
};

const setDefaultAddress = async (req, res, next) => {
  try {
    const exists = await Address.findOne({ _id: req.params.id, userId: req.user.id }).lean();
    if (!exists) return sendError(res, "Address not found.", 404);
    await Address.updateMany({ userId: req.user.id }, { $set: { isDefault: false } });
    const updated = await Address.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: { isDefault: true } },
      { returnDocument: "after" }
    ).lean();
    return sendSuccess(res, { address: updated }, "Default address updated.");
  } catch (err) {
    next(err);
  }
};

const detectLocationAddress = async (req, res, next) => {
  try {
    const lat = Number(req.body?.latitude);
    const lng = Number(req.body?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return sendError(res, "Valid GPS latitude and longitude are required.", 400);
    }
    const key = String(process.env.LOCATIONIQ_API_KEY || "").trim();
    if (!key) {
      return sendError(res, "Reverse geocoding is not configured. Please enter address manually.", 503);
    }
    const geoRes = await axios.get("https://us1.locationiq.com/v1/reverse", {
      params: { key, lat, lon: lng, format: "json", addressdetails: 1 },
      timeout: 10000,
    });
    const addr = geoRes.data?.address || {};
    const streetParts = [addr.house_number, addr.road, addr.neighbourhood, addr.suburb].filter(Boolean);
    const detected = {
      fullAddress: geoRes.data?.display_name || "",
      houseFlat: addr.house_number || "",
      streetArea: streetParts.join(", ") || addr.county || "",
      city: addr.city || addr.town || addr.village || addr.state_district || "",
      state: addr.state || "",
      pincode: String(addr.postcode || "").replace(/\D/g, "").slice(0, 6),
      latitude: lat,
      longitude: lng,
      source: "GPS",
    };
    return sendSuccess(res, { detected }, "Location detected.");
  } catch (err) {
    if (err.response?.status) {
      return sendError(res, "Could not resolve GPS address right now. Please enter manually.", 502);
    }
    next(err);
  }
};

/* ---- WISHLIST ---- */
const getWishlist = async (req, res, next) => {
  try {
    const doc = await Wishlist.findOne({ userId: req.user.id })
      .populate("productIds", "name slug price discountPrice images isPureVeg rating")
      .lean();
    return sendSuccess(res, { items: doc?.productIds || [] });
  } catch (err) {
    next(err);
  }
};

const addToWishlist = async (req, res, next) => {
  try {
    const productId = req.body?.productId;
    if (!productId) return sendError(res, "productId is required.", 400);
    await Wishlist.updateOne(
      { userId: req.user.id },
      { $addToSet: { productIds: productId } },
      { upsert: true }
    );
    const doc = await Wishlist.findOne({ userId: req.user.id })
      .populate("productIds", "name slug price discountPrice images isPureVeg rating")
      .lean();
    return sendSuccess(res, { items: doc?.productIds || [] }, "Added to wishlist.");
  } catch (err) {
    next(err);
  }
};

const removeFromWishlist = async (req, res, next) => {
  try {
    await Wishlist.updateOne(
      { userId: req.user.id },
      { $pull: { productIds: req.params.productId } }
    );
    return sendSuccess(res, {}, "Removed from wishlist.");
  } catch (err) {
    next(err);
  }
};

/* ---- ORDERS & REWARDS ---- */
const getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ userId: req.user.id })
      .populate("outletId", "name area")
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    return sendSuccess(res, { orders });
  } catch (err) {
    next(err);
  }
};

const getMyRewards = async (req, res, next) => {
  try {
    const [user, history] = await Promise.all([
      User.findById(req.user.id)
        .select("rewardPoints walletBalance loyaltyTier")
        .lean(),
      Reward.find({ userId: req.user.id })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
    ]);

    return sendSuccess(res, {
      rewards: {
        points: user?.rewardPoints || 0,
        walletBalance: user?.walletBalance || 0,
        loyaltyTier: user?.loyaltyTier || "Bronze",
        history,
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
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
};
