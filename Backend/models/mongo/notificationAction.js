const mongoose = require("mongoose");
const { Schema } = mongoose;

/* Short-lived, single-use, hashed authorization token for lock-screen push notification actions */
const notificationActionTokenSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    orderNumber: { type: String, required: true, uppercase: true },
    adminUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    action: { type: String, enum: ["confirm_order", "cancel_order"], required: true },
    expiresAt: { type: Date, required: true, index: true },
    usedAt: { type: Date, default: null },
    usedResult: { type: String, default: null },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

notificationActionTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86400 });

module.exports = {
  NotificationActionToken:
    mongoose.models.NotificationActionToken ||
    mongoose.model("NotificationActionToken", notificationActionTokenSchema),
};
