const mongoose = require("mongoose");

const { Schema } = mongoose;

/* 32. DeliveryIntegrationConfig (Encrypted 3rd-party delivery provider settings) */
const deliveryIntegrationConfigSchema = new Schema(
  {
    key: { type: String, default: "default", unique: true },
    providerName: { type: String, default: "", trim: true },
    apiBaseUrl: { type: String, default: "", trim: true },
    merchantId: { type: String, default: "", trim: true },
    mode: { type: String, enum: ["sandbox", "production"], default: "sandbox" },
    isEnabled: { type: Boolean, default: false },
    // AES-256-GCM encrypted fields (never returned in plaintext to frontend)
    apiKeyEnc: { type: String, default: "" },
    apiSecretEnc: { type: String, default: "" },
    accessTokenEnc: { type: String, default: "" },
    webhookSecretEnc: { type: String, default: "" },
    extraConfigJson: { type: String, default: "" },
    connectionStatus: {
      type: String,
      enum: ["NOT_CONFIGURED", "PENDING_TEST", "CONNECTED", "FAILED"],
      default: "NOT_CONFIGURED",
    },
    lastTestedAt: { type: Date, default: null },
    lastError: { type: String, default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

module.exports = {
  DeliveryIntegrationConfig:
    mongoose.models.DeliveryIntegrationConfig ||
    mongoose.model("DeliveryIntegrationConfig", deliveryIntegrationConfigSchema),
};
