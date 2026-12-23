const { User, Order, Reward } = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");

const TIERS = [
  { name: "Bronze", minPoints: 0 },
  { name: "Silver", minPoints: 500 },
  { name: "Gold", minPoints: 1500 },
  { name: "Royal", minPoints: 3000 },
];

const EARN_PER_INR_DIVISOR = 10; // 1 point per ₹10 spent
const MIN_REDEEM_POINTS = 50;
const MAX_REDEEM_POINTS = 500;

const computeTier = (points) => {
  let current = TIERS[0];
  let next = TIERS[1];
  for (let i = 0; i < TIERS.length; i += 1) {
    if (points >= TIERS[i].minPoints) {
      current = TIERS[i];
      next = TIERS[i + 1] || null;
    }
  }
  return {
    tier: current.name,
    nextTier: next ? next.name : null,
    pointsToNextTier: next ? Math.max(0, next.minPoints - points) : 0,
    progressPercent: next
      ? Math.min(100, Math.round(((points - current.minPoints) / (next.minPoints - current.minPoints)) * 100))
      : 100,
  };
};

const getMyRewards = async (req, res, next) => {
  try {
    const [user, history] = await Promise.all([
      User.findById(req.user.id).select("rewardPoints walletBalance loyaltyTier").lean(),
      Reward.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(30).lean(),
    ]);
    const points = user?.rewardPoints || 0;
    const tierInfo = computeTier(points);

    return sendSuccess(res, {
      rewards: {
        points,
        walletBalance: user?.walletBalance || 0,
        loyaltyTier: tierInfo.tier,
        ...tierInfo,
        rules: {
          earnRate: "1 point per ₹10 spent on delivered orders",
          minRedeemPoints: MIN_REDEEM_POINTS,
          maxRedeemPoints: MAX_REDEEM_POINTS,
          pointValueInr: 1,
        },
        history,
      },
    });
  } catch (err) {
    next(err);
  }
};

const earnPointsForOrder = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.orderId);
    if (!order) return sendError(res, "Order not found.", 404);
    if (
      String(order.userId) !== String(req.user.id) &&
      !["admin", "super_admin"].includes(req.user.role)
    ) {
      return sendError(res, "Access denied.", 403);
    }
    if (order.status !== "DELIVERED") {
      return sendError(res, "Points can only be earned after order delivery.", 400);
    }

    const existing = await Reward.findOne({ orderId: order._id, type: "EARN" }).lean();
    if (existing) {
      return sendError(res, "Reward points already awarded for this order.", 409);
    }

    const points = Math.max(1, Math.floor((order.pricing?.grandTotal || 0) / EARN_PER_INR_DIVISOR));
    const reward = await Reward.create({
      userId: order.userId,
      orderId: order._id,
      type: "EARN",
      points,
      amountInr: 0,
      description: `Earned on delivered order #${order.orderNumber}`,
      expiresAt: new Date(Date.now() + 365 * 86400000),
    });

    const user = await User.findByIdAndUpdate(
      order.userId,
      { $inc: { rewardPoints: points } },
      { returnDocument: "after" }
    );
    const tierInfo = computeTier(user.rewardPoints);
    if (user.loyaltyTier !== tierInfo.tier) {
      user.loyaltyTier = tierInfo.tier;
      await user.save();
    }

    return sendSuccess(
      res,
      { reward, balance: user.rewardPoints, loyaltyTier: user.loyaltyTier },
      `Earned ${points} reward points!`,
      201
    );
  } catch (err) {
    if (err.code === 11000) {
      return sendError(res, "Reward points already awarded for this order.", 409);
    }
    next(err);
  }
};

const redeemPoints = async (req, res, next) => {
  try {
    const pts = parseInt(req.body?.points, 10);
    if (!Number.isFinite(pts) || pts < MIN_REDEEM_POINTS || pts > MAX_REDEEM_POINTS) {
      return sendError(
        res,
        `Redeem between ${MIN_REDEEM_POINTS} and ${MAX_REDEEM_POINTS} points.`,
        400
      );
    }

    // Atomic balance guard
    const updatedUser = await User.findOneAndUpdate(
      { _id: req.user.id, rewardPoints: { $gte: pts } },
      { $inc: { rewardPoints: -pts, walletBalance: pts } },
      { returnDocument: "after" }
    );

    if (!updatedUser) {
      return sendError(res, "Insufficient reward points.", 400);
    }

    const tierInfo = computeTier(updatedUser.rewardPoints);
    if (updatedUser.loyaltyTier !== tierInfo.tier) {
      updatedUser.loyaltyTier = tierInfo.tier;
      await updatedUser.save();
    }

    const reward = await Reward.create({
      userId: req.user.id,
      type: "REDEEM",
      points: -pts,
      amountInr: pts,
      description: `Redeemed ${pts} points to wallet (₹${pts})`,
    });

    return sendSuccess(res, {
      reward,
      balance: updatedUser.rewardPoints,
      walletBalance: updatedUser.walletBalance,
      loyaltyTier: updatedUser.loyaltyTier,
    }, `Redeemed ${pts} points into ₹${pts} wallet balance!`);
  } catch (err) {
    next(err);
  }
};

const reverseOrderPoints = async (req, res, next) => {
  try {
    const earned = await Reward.findOne({ orderId: req.params.orderId, type: "EARN" }).lean();
    if (!earned) {
      return sendError(res, "No earned reward points found for this order.", 404);
    }

    const alreadyReversed = await Reward.findOne({
      orderId: req.params.orderId,
      type: "ADJUSTMENT",
    }).lean();
    if (alreadyReversed) {
      return sendError(res, "Points already reversed for this order.", 409);
    }

    const reversal = await Reward.create({
      userId: earned.userId,
      orderId: earned.orderId,
      type: "ADJUSTMENT",
      points: -earned.points,
      description: "Reversed due to order cancellation/refund",
    });

    const user = await User.findById(earned.userId);
    if (user) {
      user.rewardPoints = Math.max(0, (user.rewardPoints || 0) - earned.points);
      user.loyaltyTier = computeTier(user.rewardPoints).tier;
      await user.save();
    }

    return sendSuccess(res, { reversal, balance: user?.rewardPoints || 0 }, "Reward points reversed.");
  } catch (err) {
    next(err);
  }
};

const adminRewardSummary = async (_req, res, next) => {
  try {
    const [earnedAgg, redeemedAgg] = await Promise.all([
      Reward.aggregate([{ $match: { type: "EARN" } }, { $group: { _id: null, total: { $sum: "$points" } } }]),
      Reward.aggregate([{ $match: { type: "REDEEM" } }, { $group: { _id: null, total: { $sum: "$amountInr" } } }]),
    ]);
    return sendSuccess(res, {
      summary: {
        totalPointsIssued: earnedAgg[0]?.total || 0,
        totalWalletRedeemedInr: redeemedAgg[0]?.total || 0,
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getMyRewards,
  earnPointsForOrder,
  redeemPoints,
  reverseOrderPoints,
  adminRewardSummary,
};
