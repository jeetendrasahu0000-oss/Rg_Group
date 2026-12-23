const mongoose = require("mongoose");

const { Schema } = mongoose;

/* 35. AdminPushSubscription (Multi-device Web Push subscriptions for authorized admins only) */
const adminPushSubscriptionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    role: { type: String, enum: ["admin", "super_admin"], required: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    deviceLabel: { type: String, default: "Admin Browser", trim: true, maxlength: 120 },
    userAgent: { type: String, default: "", maxlength: 300 },
    isActive: { type: Boolean, default: true },
    lastSentAt: { type: Date, default: null },
    lastError: { type: String, default: null },
  },
  { timestamps: true }
);

adminPushSubscriptionSchema.index({ isActive: 1, role: 1 });

module.exports = {
  AdminPushSubscription:
    mongoose.models.AdminPushSubscription ||
    mongoose.model("AdminPushSubscription", adminPushSubscriptionSchema),
};
