const mongoose = require("mongoose");

const { Schema } = mongoose;

/* 20. Otp (MongoDB-backed hashed OTP with TTL & cooldown) */
const otpSchema = new Schema(
  {
    mobile: { type: String, required: true, index: true, trim: true },
    otpHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0, min: 0 },
    verified: { type: Boolean, default: false },
    purpose: {
      type: String,
      enum: ["login", "complete_profile", "link_mobile"],
      default: "login",
    },
    lastSentAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
otpSchema.index({ mobile: 1, verified: 1, createdAt: -1 });

module.exports = {
  Otp: mongoose.models.Otp || mongoose.model("Otp", otpSchema),
};
