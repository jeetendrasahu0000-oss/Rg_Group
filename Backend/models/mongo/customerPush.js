const mongoose = require("mongoose");

const { Schema } = mongoose;

/* 36. CustomerPushSubscription (Strictly isolated per customer userId) */
const customerPushSubscriptionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    deviceLabel: { type: String, default: "Customer Browser", trim: true, maxlength: 120 },
    userAgent: { type: String, default: "", maxlength: 300 },
    isActive: { type: Boolean, default: true },
    lastSentAt: { type: Date, default: null },
    lastError: { type: String, default: null },
  },
  { timestamps: true }
);

/* 37. CustomerNotificationPref (Separate transactional vs promotional consent) */
const customerNotificationPrefSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    orderUpdatesPush: { type: Boolean, default: true },
    soundEnabled: { type: Boolean, default: true }, // Optional short chime ONLY (never repeating)
    marketingOptIn: { type: Boolean, default: false }, // Explicit opt-in required (default FALSE)
    loyaltyUpdatesPush: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = {
  CustomerPushSubscription:
    mongoose.models.CustomerPushSubscription ||
    mongoose.model("CustomerPushSubscription", customerPushSubscriptionSchema),
  CustomerNotificationPref:
    mongoose.models.CustomerNotificationPref ||
    mongoose.model("CustomerNotificationPref", customerNotificationPrefSchema),
};
