const mongoose = require("mongoose");
const { Schema } = mongoose;

/* Immutable/Versioned Billing Charges Configuration */
const billingConfigurationSchema = new Schema(
  {
    platformFeeInr: { type: Number, default: 4, min: 0 },
    platformFeeEnabled: { type: Boolean, default: true },
    packagingFeeInr: { type: Number, default: 7, min: 0 },
    packagingFeeEnabled: { type: Boolean, default: true },
    taxFlatInr: { type: Number, default: 6, min: 0 },
    taxEnabled: { type: Boolean, default: true },
    effectiveFrom: { type: Date, default: Date.now },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    note: { type: String, default: "" },
  },
  { timestamps: true }
);

/* Masked Beneficiary for Authorized RazorpayX Payouts */
const razorpayBeneficiarySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    type: { type: String, enum: ["BANK_ACCOUNT", "UPI"], required: true },
    accountMasked: { type: String, required: true },
    ifsc: { type: String, default: "" },
    upiMasked: { type: String, default: "" },
    razorpayContactId: { type: String, default: null },
    razorpayFundAccountId: { type: String, default: null },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

/* Razorpay Payout Record (Idempotent, Never Auto-Triggered) */
const razorpayPayoutSchema = new Schema(
  {
    referenceId: { type: String, required: true, unique: true, uppercase: true },
    idempotencyKey: { type: String, required: true, unique: true },
    beneficiaryId: { type: Schema.Types.ObjectId, ref: "RazorpayBeneficiary", required: true },
    amountInr: { type: Number, required: true, min: 1 },
    mode: { type: String, enum: ["IMPS", "NEFT", "RTGS", "UPI"], default: "UPI" },
    purpose: { type: String, default: "payout", maxlength: 120 },
    razorpayPayoutId: { type: String, default: null },
    status: {
      type: String,
      enum: ["CREATED", "QUEUED", "PROCESSING", "PROCESSED", "REVERSED", "REJECTED", "FAILED", "CANCELLED"],
      default: "CREATED",
      index: true,
    },
    failureReason: { type: String, default: null },
    initiatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    processedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

/* Shadowfax Settlement / Statement Reconciliation Record */
const shadowfaxSettlementSchema = new Schema(
  {
    statementRef: { type: String, required: true, unique: true, trim: true },
    periodFrom: { type: Date, default: null },
    periodTo: { type: Date, default: null },
    totalShippingChargesInr: { type: Number, default: 0, min: 0 },
    gstInr: { type: Number, default: 0, min: 0 },
    cancellationChargesInr: { type: Number, default: 0, min: 0 },
    rtoChargesInr: { type: Number, default: 0, min: 0 },
    otherDeductionsInr: { type: Number, default: 0, min: 0 },
    totalCodCollectedInr: { type: Number, default: 0, min: 0 },
    creditsRefundsInr: { type: Number, default: 0, min: 0 },
    netSettlementInr: { type: Number, default: 0 },
    utr: { type: String, default: "", trim: true },
    bankCreditRef: { type: String, default: "", trim: true },
    bankAccountMasked: { type: String, default: "" },
    transferStatus: {
      type: String,
      enum: ["NOT_REPORTED", "PENDING", "TRANSFERRED", "FAILED", "PROVIDER_REPORTED", "BANK_CONFIRMED"],
      default: "NOT_REPORTED",
    },
    source: { type: String, enum: ["MANUAL_UPLOAD", "API"], default: "MANUAL_UPLOAD" },
    status: {
      type: String,
      enum: ["PENDING", "RECONCILED", "DISPUTED", "MANUAL_REVIEW_REQUIRED"],
      default: "PENDING",
    },
    notes: { type: String, default: "", maxlength: 1000 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

/* 1. Synced Razorpay Payment Ledger (Raw provider amounts preserved) */
const razorpayPaymentLedgerSchema = new Schema(
  {
    razorpayPaymentId: { type: String, required: true, unique: true, trim: true },
    razorpayOrderId: { type: String, default: "", index: true },
    rgOrderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    rgOrderNumber: { type: String, default: "", uppercase: true, index: true },
    amountInr: { type: Number, required: true },
    feeInr: { type: Number, default: 0 },
    taxOnFeeInr: { type: Number, default: 0 },
    amountRefundedInr: { type: Number, default: 0 },
    netAmountInr: { type: Number, required: true },
    currency: { type: String, default: "INR" },
    method: { type: String, default: "" },
    status: { type: String, default: "", index: true },
    email: { type: String, default: "" },
    contactMasked: { type: String, default: "" },
    errorCode: { type: String, default: "" },
    errorDescription: { type: String, default: "" },
    settlementId: { type: String, default: "", index: true },
    utr: { type: String, default: "" },
    settledAt: { type: Date, default: null },
    paymentCreatedAt: { type: Date, required: true, index: true },
    reconciliationStatus: {
      type: String,
      enum: [
        "MATCHED",
        "PARTIALLY_MATCHED",
        "UNMATCHED",
        "PENDING",
        "FAILED",
        "DISPUTED",
        "MANUAL_REVIEW_REQUIRED",
      ],
      default: "PENDING",
      index: true,
    },
    environment: { type: String, enum: ["test", "live"], default: "test" },
    rawPayload: { type: Schema.Types.Mixed, default: {} },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

/* 2. Synced Razorpay Settlement Ledger (Money Transferred to Bank) */
const razorpaySettlementLedgerSchema = new Schema(
  {
    settlementId: { type: String, required: true, unique: true, trim: true },
    grossAmountInr: { type: Number, default: 0 },
    feeInr: { type: Number, default: 0 },
    taxInr: { type: Number, default: 0 },
    refundDeductionInr: { type: Number, default: 0 },
    adjustmentInr: { type: Number, default: 0 },
    netTransferredInr: { type: Number, default: 0 },
    utr: { type: String, default: "", index: true },
    bankAccountMasked: { type: String, default: "" },
    status: { type: String, default: "created", index: true },
    bankVerificationStatus: {
      type: String,
      enum: ["PROVIDER_REPORTED", "BANK_CONFIRMED", "UNVERIFIED"],
      default: "PROVIDER_REPORTED",
    },
    bankCreditDate: { type: Date, default: null },
    bankCreditRef: { type: String, default: "" },
    reconciliationStatus: {
      type: String,
      enum: [
        "MATCHED",
        "PARTIALLY_MATCHED",
        "UNMATCHED",
        "PENDING",
        "FAILED",
        "DISPUTED",
        "MANUAL_REVIEW_REQUIRED",
      ],
      default: "PENDING",
      index: true,
    },
    settledAt: { type: Date, required: true, index: true },
    environment: { type: String, enum: ["test", "live"], default: "test" },
    rawPayload: { type: Schema.Types.Mixed, default: {} },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

/* 3. Synced Razorpay Refund Ledger */
const razorpayRefundLedgerSchema = new Schema(
  {
    refundId: { type: String, required: true, unique: true, trim: true },
    razorpayPaymentId: { type: String, required: true, index: true },
    amountInr: { type: Number, required: true },
    status: { type: String, default: "", index: true },
    speedProcessed: { type: String, default: "" },
    notes: { type: Schema.Types.Mixed, default: {} },
    refundCreatedAt: { type: Date, required: true, index: true },
    environment: { type: String, enum: ["test", "live"], default: "test" },
    rawPayload: { type: Schema.Types.Mixed, default: {} },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

/* 4. Shadowfax Wallet Transaction Ledger (API or Clearly Marked Manual Upload) */
const shadowfaxWalletTransactionSchema = new Schema(
  {
    txnRef: { type: String, required: true, unique: true, trim: true },
    txnDate: { type: Date, required: true, index: true },
    txnType: {
      type: String,
      enum: [
        "RECHARGE",
        "SHIPMENT_CHARGE",
        "GST",
        "CANCELLATION_CHARGE",
        "RTO_CHARGE",
        "REFUND",
        "CREDIT",
        "OTHER_DEDUCTION",
        "FAILED_TRANSACTION",
      ],
      default: "OTHER_DEDUCTION",
      index: true,
    },
    direction: { type: String, enum: ["CREDIT", "DEBIT"], required: true },
    amountInr: { type: Number, required: true, min: 0 },
    gstInr: { type: Number, default: 0, min: 0 },
    previousBalanceInr: { type: Number, default: null },
    closingBalanceInr: { type: Number, default: null },
    awbNumber: { type: String, default: "", index: true },
    orderNumber: { type: String, default: "", uppercase: true, index: true },
    status: { type: String, enum: ["SUCCESS", "FAILED", "PENDING", "REVERSED"], default: "SUCCESS" },
    source: { type: String, enum: ["API", "MANUAL_UPLOAD"], default: "MANUAL_UPLOAD", index: true },
    reconciliationStatus: {
      type: String,
      enum: [
        "MATCHED",
        "PARTIALLY_MATCHED",
        "UNMATCHED",
        "PENDING",
        "FAILED",
        "DISPUTED",
        "MANUAL_REVIEW_REQUIRED",
      ],
      default: "UNMATCHED",
    },
    notes: { type: String, default: "", maxlength: 1000 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

/* 5. Bank Statement Entry (For UTR Verification: PROVIDER_REPORTED -> BANK_CONFIRMED) */
const bankStatementEntrySchema = new Schema(
  {
    entryHash: { type: String, required: true, unique: true },
    txnDate: { type: Date, required: true, index: true },
    utr: { type: String, default: "", trim: true, index: true },
    description: { type: String, default: "", maxlength: 500 },
    creditInr: { type: Number, default: 0, min: 0 },
    debitInr: { type: Number, default: 0, min: 0 },
    bankAccountMasked: { type: String, default: "" },
    matchedSettlementId: { type: String, default: "", index: true },
    reconciliationStatus: {
      type: String,
      enum: [
        "MATCHED",
        "PARTIALLY_MATCHED",
        "UNMATCHED",
        "PENDING",
        "FAILED",
        "DISPUTED",
        "MANUAL_REVIEW_REQUIRED",
      ],
      default: "UNMATCHED",
    },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

/* 6. Financial Sync Log */
const financialSyncLogSchema = new Schema(
  {
    provider: {
      type: String,
      enum: ["RAZORPAY", "SHADOWFAX", "BANK_CSV", "RECONCILIATION"],
      required: true,
      index: true,
    },
    syncType: { type: String, default: "MANUAL", index: true },
    status: { type: String, enum: ["SUCCESS", "PARTIAL", "FAILED", "UNSUPPORTED"], default: "SUCCESS" },
    recordsFetched: { type: Number, default: 0 },
    recordsUpserted: { type: Number, default: 0 },
    message: { type: String, default: "" },
    errorDetails: { type: String, default: "" },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    triggeredBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

/* 7. Separate Auditable Manual Financial Adjustment (Never mutates provider records) */
const financialAdjustmentSchema = new Schema(
  {
    provider: { type: String, enum: ["RAZORPAY", "SHADOWFAX", "BANK"], required: true },
    referenceId: { type: String, required: true, trim: true },
    direction: { type: String, enum: ["CREDIT", "DEBIT"], required: true },
    amountInr: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true, maxlength: 300 },
    notes: { type: String, default: "", maxlength: 1000 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

/* Financial / Payout Audit Log */
const payoutAuditLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    action: { type: String, required: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String, default: null },
    details: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

/* 8. Razorpay Webhook Event Log (Deduplicated HMAC-verified events) */
const razorpayWebhookEventSchema = new Schema(
  {
    eventId: { type: String, required: true, unique: true, trim: true },
    eventType: { type: String, default: "", index: true },
    razorpayPaymentId: { type: String, default: "", index: true },
    razorpayOrderId: { type: String, default: "" },
    refundId: { type: String, default: "" },
    settlementId: { type: String, default: "" },
    signatureValid: { type: Boolean, default: false },
    processed: { type: Boolean, default: false },
    environment: { type: String, enum: ["test", "live", "unknown"], default: "unknown" },
    payload: { type: Schema.Types.Mixed, default: {} },
    error: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = {
  BillingConfiguration:
    mongoose.models.BillingConfiguration ||
    mongoose.model("BillingConfiguration", billingConfigurationSchema),
  RazorpayBeneficiary:
    mongoose.models.RazorpayBeneficiary ||
    mongoose.model("RazorpayBeneficiary", razorpayBeneficiarySchema),
  RazorpayPayout:
    mongoose.models.RazorpayPayout || mongoose.model("RazorpayPayout", razorpayPayoutSchema),
  ShadowfaxSettlement:
    mongoose.models.ShadowfaxSettlement ||
    mongoose.model("ShadowfaxSettlement", shadowfaxSettlementSchema),
  RazorpayPaymentLedger:
    mongoose.models.RazorpayPaymentLedger ||
    mongoose.model("RazorpayPaymentLedger", razorpayPaymentLedgerSchema),
  RazorpaySettlementLedger:
    mongoose.models.RazorpaySettlementLedger ||
    mongoose.model("RazorpaySettlementLedger", razorpaySettlementLedgerSchema),
  RazorpayRefundLedger:
    mongoose.models.RazorpayRefundLedger ||
    mongoose.model("RazorpayRefundLedger", razorpayRefundLedgerSchema),
  ShadowfaxWalletTransaction:
    mongoose.models.ShadowfaxWalletTransaction ||
    mongoose.model("ShadowfaxWalletTransaction", shadowfaxWalletTransactionSchema),
  BankStatementEntry:
    mongoose.models.BankStatementEntry ||
    mongoose.model("BankStatementEntry", bankStatementEntrySchema),
  FinancialSyncLog:
    mongoose.models.FinancialSyncLog ||
    mongoose.model("FinancialSyncLog", financialSyncLogSchema),
  FinancialAdjustment:
    mongoose.models.FinancialAdjustment ||
    mongoose.model("FinancialAdjustment", financialAdjustmentSchema),
  RazorpayWebhookEvent:
    mongoose.models.RazorpayWebhookEvent ||
    mongoose.model("RazorpayWebhookEvent", razorpayWebhookEventSchema),
  PayoutAuditLog:
    mongoose.models.PayoutAuditLog || mongoose.model("PayoutAuditLog", payoutAuditLogSchema),
};
