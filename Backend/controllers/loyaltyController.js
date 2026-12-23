const {
  Order,
  User,
  LoyaltyConfig,
  LoyaltyRewardGrant,
  Notification,
} = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { getIO } = require("../sockets");

const DEFAULT_TIERS = [
  {
    key: "regular",
    name: "Regular Member",
    minOrders: 0,
    maxOrders: 9,
    giftTitle: "Welcome Member",
    giftDescription: "Earn progress toward Silver gifts with every delivered Pure Veg order.",
    benefits: ["Exclusive coupon access", "Real-time order tracking", "Priority veg kitchen routing"],
    isAvailable: true,
  },
  {
    key: "silver",
    name: "Silver",
    minOrders: 10,
    maxOrders: 19,
    giftTitle: "Complimentary Royal Kesar Lassi & Surprise Gift",
    giftDescription: "Unlocked on completing 10 delivered orders.",
    benefits: ["Complimentary Silver gift box", "Early access to festival offers", "Silver badge in profile"],
    isAvailable: true,
  },
  {
    key: "gold",
    name: "Gold",
    minOrders: 20,
    maxOrders: 49,
    giftTitle: "Special Royal Biryani Feast Hamper",
    giftDescription: "Unlocked on completing 20 delivered orders.",
    benefits: ["Free Gold celebration gift", "Special birthday treat", "Priority kitchen preparation"],
    isAvailable: true,
  },
  {
    key: "platinum",
    name: "Platinum",
    minOrders: 50,
    maxOrders: 99,
    giftTitle: "Premium Family Thali & Gift Voucher",
    giftDescription: "Unlocked on completing 50 delivered orders.",
    benefits: ["Curated Platinum royal gift", "Dedicated support priority", "VIP festival privileges"],
    isAvailable: true,
  },
  {
    key: "diamond",
    name: "Diamond",
    minOrders: 100,
    maxOrders: null,
    giftTitle: "Grand Royal Diamond Gift & Chef Experience",
    giftDescription: "Unlocked on completing 100+ delivered orders.",
    benefits: ["Exclusive Diamond gift hamper", "Direct concierge WhatsApp support", "Permanent VIP Royal status"],
    isAvailable: true,
  },
];

const ensureLoyaltyConfig = async () => {
  let config = await LoyaltyConfig.findOne({ key: "default" });
  if (!config) {
    config = await LoyaltyConfig.create({ key: "default", tiers: DEFAULT_TIERS });
  }
  return config;
};

const evaluateTier = (completedOrders, tiers) => {
  const sorted = [...tiers].sort((a, b) => a.minOrders - b.minOrders);
  let current = sorted[0];
  let next = sorted[1] || null;
  for (let i = 0; i < sorted.length; i += 1) {
    if (completedOrders >= sorted[i].minOrders) {
      current = sorted[i];
      next = sorted[i + 1] || null;
    }
  }
  const ordersRemaining = next ? Math.max(0, next.minOrders - completedOrders) : 0;
  const span = next ? Math.max(1, next.minOrders - current.minOrders) : 1;
  const progressPercent = next
    ? Math.min(100, Math.round(((completedOrders - current.minOrders) / span) * 100))
    : 100;
  return { current, next, ordersRemaining, progressPercent };
};

const getMyLoyalty = async (req, res, next) => {
  try {
    const config = await ensureLoyaltyConfig();
    // STRICT: count ONLY successfully completed & DELIVERED orders (exclude cancelled/failed/refunded)
    const completedOrders = await Order.countDocuments({
      userId: req.user.id,
      status: "DELIVERED",
    });

    const user = await User.findById(req.user.id).select("name mobile").lean();
    const { current, next, ordersRemaining, progressPercent } = evaluateTier(
      completedOrders,
      config.tiers
    );

    // Auto-create grants for any achieved tier >= silver (unique index prevents duplicates)
    const eligibleGrantTiers = config.tiers.filter(
      (t) => t.key !== "regular" && completedOrders >= t.minOrders
    );
    for (const tier of eligibleGrantTiers) {
      const exists = await LoyaltyRewardGrant.findOne({
        userId: req.user.id,
        tierKey: tier.key,
      }).lean();
      if (!exists) {
        const grant = await LoyaltyRewardGrant.create({
          userId: req.user.id,
          tierKey: tier.key,
          tierName: tier.name,
          completedOrdersAtGrant: completedOrders,
          giftTitle: tier.giftTitle,
          giftDescription: tier.giftDescription,
          customerMobile: user?.mobile || "",
          status: "EARNED",
          achievedAt: new Date(),
        });
        await Notification.create({
          userId: req.user.id,
          targetRole: "admin",
          type: "LOYALTY_UNLOCKED",
          title: `${user?.name || "Customer"} reached ${tier.name} Level!`,
          body: `${completedOrders} delivered orders. Gift: ${tier.giftTitle}. Mobile: ${user?.mobile || "N/A"}`,
        });
        const io = getIO();
        if (io) {
          io.to("admins").emit("admin:alert", {
            type: "LOYALTY_UNLOCKED",
            title: `${tier.name} Unlocked!`,
            body: `${user?.name || "Customer"} earned ${tier.giftTitle}`,
            createdAt: new Date().toISOString(),
          });
        }
        void grant;
      }
    }

    const grants = await LoyaltyRewardGrant.find({ userId: req.user.id })
      .sort({ achievedAt: -1 })
      .lean();

    return sendSuccess(res, {
      loyalty: {
        completedOrders,
        deliveredOrders: completedOrders,
        currentLevel: current,
        currentTier: current,
        nextLevel: next,
        nextTier: next,
        ordersRemaining,
        remainingOrders: ordersRemaining,
        progressPercent,
        allLevels: config.tiers,
        allTiers: config.tiers,
        grants,
      },
    });
  } catch (err) {
    next(err);
  }
};

const adminGetLoyaltyOverview = async (_req, res, next) => {
  try {
    const config = await ensureLoyaltyConfig();
    const grants = await LoyaltyRewardGrant.find({})
      .populate("userId", "name mobile email")
      .sort({ achievedAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, { config, grants });
  } catch (err) {
    next(err);
  }
};

const adminUpdateLoyaltyConfig = async (req, res, next) => {
  try {
    const tiers = Array.isArray(req.body?.tiers) ? req.body.tiers : null;
    if (!tiers || tiers.length !== 5) {
      return sendError(res, "All 5 membership tier definitions are required.", 400);
    }
    const config = await LoyaltyConfig.findOneAndUpdate(
      { key: "default" },
      { $set: { tiers } },
      { upsert: true, returnDocument: "after" }
    );
    return sendSuccess(res, { config }, "Loyalty rewards configuration saved.");
  } catch (err) {
    next(err);
  }
};

const adminUpdateGrantStatus = async (req, res, next) => {
  try {
    const { status, staffNotes = "" } = req.body || {};
    if (!["EARNED", "CONTACTED", "APPROVED", "DELIVERED", "REDEEMED"].includes(status)) {
      return sendError(res, "Invalid reward grant status.", 400);
    }
    const grant = await LoyaltyRewardGrant.findByIdAndUpdate(
      req.params.id,
      { $set: { status, staffNotes: String(staffNotes).slice(0, 500) } },
      { returnDocument: "after" }
    );
    if (!grant) return sendError(res, "Reward grant not found.", 404);

    await Notification.create({
      userId: grant.userId,
      type: "LOYALTY_STATUS",
      title: `${grant.tierName} Reward Update`,
      body: `Your reward "${grant.giftTitle}" is now marked: ${status}.`,
    });
    return sendSuccess(res, { grant }, "Reward status updated.");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  DEFAULT_TIERS,
  ensureLoyaltyConfig,
  getMyLoyalty,
  adminGetLoyaltyOverview,
  adminUpdateLoyaltyConfig,
  adminUpdateGrantStatus,
};
