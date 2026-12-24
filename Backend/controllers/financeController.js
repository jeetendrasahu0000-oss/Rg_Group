const crypto = require("crypto");
const {
  WebsiteSettings,
  BillingConfiguration,
  RazorpayBeneficiary,
  RazorpayPayout,
  ShadowfaxSettlement,
  ShadowfaxShipment,
  RazorpayPaymentLedger,
  RazorpaySettlementLedger,
  RazorpayRefundLedger,
  ShadowfaxWalletTransaction,
  BankStatementEntry,
  FinancialSyncLog,
  FinancialAdjustment,
  PayoutAuditLog,
  Order,
} = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const {
  getRazorpayAuth,
  syncRazorpayFinancials,
  runReconciliationEngine,
  importShadowfaxWalletCsv,
  importBankStatementCsv,
  round2,
} = require("../services/financialSyncService");

const maskAccount = (num = "") => {
  const s = String(num).replace(/\s/g, "");
  if (s.length <= 4) return "XXXX";
  return `XXXX${s.slice(-4)}`;
};

/* ---- 1. SUPER ADMIN: BILLING CONFIGURATION (₹4 Platform, ₹7 Packaging, ₹6 Tax) ---- */
const getBillingConfig = async (_req, res, next) => {
  try {
    const settings = await WebsiteSettings.findOne({ key: "default" }).select("deliveryPricing").lean();
    const dp = settings?.deliveryPricing || {};
    return sendSuccess(res, {
      config: {
        platformFeeInr: dp.platformFeeInr ?? 4,
        packagingFeeInr: dp.packagingFeeInr ?? 7,
        taxFlatInr: dp.taxFlatInr ?? 6,
      },
    });
  } catch (err) {
    next(err);
  }
};

const updateBillingConfig = async (req, res, next) => {
  try {
    const platformFeeInr = Math.max(0, Number(req.body?.platformFeeInr ?? 4));
    const packagingFeeInr = Math.max(0, Number(req.body?.packagingFeeInr ?? 7));
    const taxFlatInr = Math.max(0, Number(req.body?.taxFlatInr ?? 6));

    await WebsiteSettings.findOneAndUpdate(
      { key: "default" },
      {
        $set: {
          "deliveryPricing.platformFeeInr": platformFeeInr,
          "deliveryPricing.packagingFeeInr": packagingFeeInr,
          "deliveryPricing.taxFlatInr": taxFlatInr,
        },
      },
      { upsert: true }
    );

    const record = await BillingConfiguration.create({
      platformFeeInr,
      packagingFeeInr,
      taxFlatInr,
      updatedBy: req.user.id,
      note: String(req.body?.note || "Updated via Central Admin Billing Settings").slice(0, 300),
    });

    await PayoutAuditLog.create({
      actorId: req.user.id,
      action: "UPDATE_BILLING_CONFIG",
      resourceType: "BillingConfiguration",
      resourceId: String(record._id),
      details: { platformFeeInr, packagingFeeInr, taxFlatInr },
    });

    return sendSuccess(
      res,
      { config: { platformFeeInr, packagingFeeInr, taxFlatInr } },
      "Billing fees updated for future orders. Historical orders & invoices remain unchanged."
    );
  } catch (err) {
    next(err);
  }
};

/* ---- 2. RAZORPAYX PAYOUTS (STRICTLY MASKED, IDEMPOTENT, HONEST NOT-ACTIVATED NOTICE) ---- */
const listBeneficiaries = async (_req, res, next) => {
  try {
    const beneficiaries = await RazorpayBeneficiary.find({}).sort({ createdAt: -1 }).lean();
    return sendSuccess(res, { beneficiaries });
  } catch (err) {
    next(err);
  }
};

const addBeneficiary = async (req, res, next) => {
  try {
    const { name, type, accountNumber = "", ifsc = "", upiId = "" } = req.body || {};
    if (!name || !["BANK_ACCOUNT", "UPI"].includes(type)) {
      return sendError(res, "Beneficiary name and valid type (BANK_ACCOUNT / UPI) are required.", 400);
    }
    if (type === "BANK_ACCOUNT" && (!accountNumber || !ifsc)) {
      return sendError(res, "Account number and IFSC are required.", 400);
    }
    if (type === "UPI" && !upiId.includes("@")) {
      return sendError(res, "Valid UPI ID is required.", 400);
    }

    const beneficiary = await RazorpayBeneficiary.create({
      name: String(name).trim(),
      type,
      accountMasked: type === "BANK_ACCOUNT" ? maskAccount(accountNumber) : "UPI",
      ifsc: type === "BANK_ACCOUNT" ? String(ifsc).toUpperCase().trim() : "",
      upiMasked: type === "UPI" ? `***@${upiId.split("@")[1]}` : "",
      createdBy: req.user.id,
    });

    await PayoutAuditLog.create({
      actorId: req.user.id,
      action: "ADD_BENEFICIARY",
      resourceType: "RazorpayBeneficiary",
      resourceId: String(beneficiary._id),
      details: { name: beneficiary.name, type },
    });

    return sendSuccess(res, { beneficiary }, "Beneficiary added (sensitive details masked).", 201);
  } catch (err) {
    next(err);
  }
};

const listPayouts = async (_req, res, next) => {
  try {
    const payouts = await RazorpayPayout.find({})
      .populate("beneficiaryId", "name type accountMasked upiMasked")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, {
      payouts,
      providerStatus: process.env.RAZORPAYX_ACCOUNT_NUMBER
        ? "CONFIGURED"
        : "RAZORPAYX_NOT_ACTIVATED",
    });
  } catch (err) {
    next(err);
  }
};

const createPayoutRequest = async (req, res, next) => {
  try {
    const { beneficiaryId, amountInr, mode = "UPI", purpose = "payout", idempotencyKey } = req.body || {};
    if (!beneficiaryId || !Number(amountInr) || Number(amountInr) < 1) {
      return sendError(res, "Valid beneficiary and amount >= ₹1 are required.", 400);
    }
    const key = String(idempotencyKey || `pay-${crypto.randomUUID()}`).trim();
    const existing = await RazorpayPayout.findOne({ idempotencyKey: key }).lean();
    if (existing) {
      return sendSuccess(res, { payout: existing, duplicatePrevented: true }, "Duplicate payout prevented.");
    }

    if (!process.env.RAZORPAYX_ACCOUNT_NUMBER) {
      return sendError(
        res,
        "RazorpayX Payouts account is not activated (RAZORPAYX_ACCOUNT_NUMBER missing in Backend/.env). No money was transferred.",
        503
      );
    }

    const payout = await RazorpayPayout.create({
      referenceId: `RGBK-PAY-${Date.now().toString().slice(-6)}`,
      idempotencyKey: key,
      beneficiaryId,
      amountInr: Number(amountInr),
      mode,
      purpose: String(purpose).slice(0, 120),
      status: "CREATED",
      initiatedBy: req.user.id,
    });

    await PayoutAuditLog.create({
      actorId: req.user.id,
      action: "CREATE_PAYOUT",
      resourceType: "RazorpayPayout",
      resourceId: String(payout._id),
      details: { amountInr: payout.amountInr, mode },
    });

    return sendSuccess(res, { payout }, "Payout request recorded (awaiting provider confirmation).", 201);
  } catch (err) {
    next(err);
  }
};

/* ---- 3. SHADOWFAX SETTLEMENTS (HONEST MANUAL RECONCILIATION — NO FAKE API) ---- */
const listShadowfaxSettlements = async (_req, res, next) => {
  try {
    const settlements = await ShadowfaxSettlement.find({}).sort({ createdAt: -1 }).limit(100).lean();
    return sendSuccess(res, {
      settlements,
      walletApiSupport: "NOT_SUPPORTED_BY_MERCHANT_API",
      note: "Shadowfax 360 merchant API does not expose automated wallet/settlement endpoints for this account. Upload official settlement statements here for manual reconciliation.",
    });
  } catch (err) {
    next(err);
  }
};

const addShadowfaxSettlement = async (req, res, next) => {
  try {
    const {
      statementRef,
      periodFrom,
      periodTo,
      totalShippingChargesInr = 0,
      totalCodCollectedInr = 0,
      notes = "",
    } = req.body || {};
    if (!statementRef) return sendError(res, "Statement reference ID is required.", 400);

    const shipping = Math.max(0, Number(totalShippingChargesInr) || 0);
    const cod = Math.max(0, Number(totalCodCollectedInr) || 0);
    const record = await ShadowfaxSettlement.create({
      statementRef: String(statementRef).trim(),
      periodFrom: periodFrom ? new Date(periodFrom) : null,
      periodTo: periodTo ? new Date(periodTo) : null,
      totalShippingChargesInr: shipping,
      totalCodCollectedInr: cod,
      netSettlementInr: Math.round((cod - shipping) * 100) / 100,
      source: "MANUAL_UPLOAD",
      status: "PENDING",
      notes: String(notes || "").slice(0, 1000),
      uploadedBy: req.user.id,
    });
    return sendSuccess(res, { settlement: record }, "Shadowfax settlement statement recorded.", 201);
  } catch (err) {
    if (err?.code === 11000) return sendError(res, "This statement reference already exists.", 409);
    next(err);
  }
};

/* ---- 4. DATE RANGE HELPER ---- */
const resolveDateRange = (query = {}) => {
  const now = new Date();
  const range = String(query.range || "30d").toLowerCase();
  if (range === "today") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return { start, end: now, range: "today" };
  }
  if (range === "7d") {
    return { start: new Date(now.getTime() - 7 * 86400000), end: now, range: "7d" };
  }
  if (range === "90d") {
    return { start: new Date(now.getTime() - 90 * 86400000), end: now, range: "90d" };
  }
  if (range === "all") {
    return { start: new Date("2020-01-01"), end: now, range: "all" };
  }
  if (range === "custom" && query.from) {
    const start = new Date(query.from);
    const end = query.to ? new Date(`${query.to}T23:59:59.999Z`) : now;
    if (!Number.isNaN(start.getTime())) return { start, end, range: "custom" };
  }
  return { start: new Date(now.getTime() - 30 * 86400000), end: now, range: "30d" };
};

const csvEscape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/* ---- 5. RAZORPAY FINANCIAL DASHBOARD ---- */
const getRazorpaySummary = async (req, res, next) => {
  try {
    const { start, end, range } = resolveDateRange(req.query);
    const cfg = getRazorpayAuth();
    const dateFilter = { $gte: start, $lte: end };

    const [payments, settlements, refunds, lastSync] = await Promise.all([
      RazorpayPaymentLedger.find({ paymentCreatedAt: dateFilter })
        .sort({ paymentCreatedAt: -1 })
        .limit(500)
        .lean(),
      RazorpaySettlementLedger.find({ settledAt: dateFilter })
        .sort({ settledAt: -1 })
        .limit(200)
        .lean(),
      RazorpayRefundLedger.find({ refundCreatedAt: dateFilter })
        .sort({ refundCreatedAt: -1 })
        .limit(200)
        .lean(),
      FinancialSyncLog.findOne({ provider: "RAZORPAY" }).sort({ createdAt: -1 }).lean(),
    ]);

    const captured = payments.filter((p) => ["captured", "refunded"].includes(p.status));
    const failed = payments.filter((p) => p.status === "failed");
    const pending = payments.filter((p) => ["created", "authorized"].includes(p.status));

    const totalCollectedInr = round2(captured.reduce((s, p) => s + (p.amountInr || 0), 0));
    const totalFeesInr = round2(captured.reduce((s, p) => s + (p.feeInr || 0), 0));
    const totalGstOnFeesInr = round2(captured.reduce((s, p) => s + (p.taxOnFeeInr || 0), 0));
    const totalRefundsInr = round2(
      refunds.filter((r) => r.status !== "failed").reduce((s, r) => s + (r.amountInr || 0), 0)
    );
    const totalDeductionsInr = round2(totalFeesInr + totalGstOnFeesInr + totalRefundsInr);

    const processedSettlements = settlements.filter((s) => s.status === "processed");
    const bankConfirmedSettlements = processedSettlements.filter(
      (s) => s.bankVerificationStatus === "BANK_CONFIRMED"
    );

    const totalSettledProviderReportedInr = round2(
      processedSettlements.reduce((s, x) => s + (x.netTransferredInr || 0), 0)
    );
    const totalBankConfirmedInr = round2(
      bankConfirmedSettlements.reduce((s, x) => s + (x.netTransferredInr || 0), 0)
    );
    const netExpectedFromPayments = round2(totalCollectedInr - totalDeductionsInr);
    const pendingUnsettledInr = round2(
      Math.max(0, netExpectedFromPayments - totalSettledProviderReportedInr)
    );

    // Build daily series from real payments
    const dailyMap = new Map();
    captured.forEach((p) => {
      const day = new Date(p.paymentCreatedAt).toISOString().slice(0, 10);
      const cur = dailyMap.get(day) || { date: day, collected: 0, deductions: 0, net: 0, count: 0 };
      cur.collected = round2(cur.collected + p.amountInr);
      cur.deductions = round2(cur.deductions + p.feeInr + p.taxOnFeeInr + p.amountRefundedInr);
      cur.net = round2(cur.net + p.netAmountInr);
      cur.count += 1;
      dailyMap.set(day, cur);
    });
    const dailySeries = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    return sendSuccess(res, {
      range,
      period: { start, end },
      providerConfigured: Boolean(cfg),
      environment: cfg?.environment || "unconfigured",
      lastSync,
      metrics: {
        totalCollectedInr,
        successfulCount: captured.length,
        failedCount: failed.length,
        pendingCount: pending.length,
        totalFeesInr,
        totalGstOnFeesInr,
        totalRefundsInr,
        totalDeductionsInr,
        netExpectedInr: netExpectedFromPayments,
        totalSettledProviderReportedInr,
        totalBankConfirmedInr,
        pendingUnsettledInr,
        settlementCount: processedSettlements.length,
      },
      dailySeries,
      payments,
      settlements,
      refunds,
    });
  } catch (err) {
    next(err);
  }
};

const triggerRazorpaySync = async (req, res, next) => {
  try {
    const result = await syncRazorpayFinancials({
      fromDate: req.body?.fromDate || null,
      toDate: req.body?.toDate || null,
      triggeredBy: req.user.id,
    });
    if (!result.ok) {
      return sendError(res, result.reason || result.errors?.join(" | ") || "Razorpay sync failed.", 502);
    }
    return sendSuccess(res, result, `Synced ${result.fetched} Razorpay records (${result.environment} mode).`);
  } catch (err) {
    next(err);
  }
};

const exportRazorpayCsv = async (req, res, next) => {
  try {
    const { start, end } = resolveDateRange(req.query);
    const payments = await RazorpayPaymentLedger.find({ paymentCreatedAt: { $gte: start, $lte: end } })
      .sort({ paymentCreatedAt: -1 })
      .lean();
    const header = [
      "Date",
      "Payment ID",
      "Razorpay Order ID",
      "RG Order #",
      "Method",
      "Gross Amount (INR)",
      "Fee (INR)",
      "GST on Fee (INR)",
      "Refunded (INR)",
      "Net Amount (INR)",
      "Status",
      "Settlement ID",
      "Reconciliation",
      "Environment",
    ].join(",");
    const lines = payments.map((p) =>
      [
        new Date(p.paymentCreatedAt).toISOString(),
        p.razorpayPaymentId,
        p.razorpayOrderId,
        p.rgOrderNumber,
        p.method,
        p.amountInr,
        p.feeInr,
        p.taxOnFeeInr,
        p.amountRefundedInr,
        p.netAmountInr,
        p.status,
        p.settlementId,
        p.reconciliationStatus,
        p.environment,
      ]
        .map(csvEscape)
        .join(",")
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="rg-razorpay-transactions.csv"');
    return res.send([header, ...lines].join("\n"));
  } catch (err) {
    next(err);
  }
};

/* ---- 6. SHADOWFAX FINANCIAL DASHBOARD ---- */
const getShadowfaxFinancialSummary = async (req, res, next) => {
  try {
    const { start, end, range } = resolveDateRange(req.query);
    const dateFilter = { $gte: start, $lte: end };

    const [shipments, walletTxns, settlements, lastSync] = await Promise.all([
      ShadowfaxShipment.find({ createdAt: dateFilter }).sort({ createdAt: -1 }).limit(300).lean(),
      ShadowfaxWalletTransaction.find({ txnDate: dateFilter }).sort({ txnDate: -1 }).limit(500).lean(),
      ShadowfaxSettlement.find({}).sort({ createdAt: -1 }).limit(100).lean(),
      FinancialSyncLog.findOne({ provider: "SHADOWFAX" }).sort({ createdAt: -1 }).lean(),
    ]);

    const totalRechargesInr = round2(
      walletTxns
        .filter((t) => t.txnType === "RECHARGE" && t.status === "SUCCESS")
        .reduce((s, t) => s + t.amountInr, 0)
    );
    const totalShippingChargesInr = round2(
      walletTxns
        .filter((t) => t.txnType === "SHIPMENT_CHARGE" && t.status === "SUCCESS")
        .reduce((s, t) => s + t.amountInr, 0)
    );
    const totalGstInr = round2(
      walletTxns.reduce((s, t) => s + (t.gstInr || 0) + (t.txnType === "GST" ? t.amountInr : 0), 0)
    );
    const totalCancellationChargesInr = round2(
      walletTxns.filter((t) => t.txnType === "CANCELLATION_CHARGE").reduce((s, t) => s + t.amountInr, 0)
    );
    const totalRtoChargesInr = round2(
      walletTxns.filter((t) => t.txnType === "RTO_CHARGE").reduce((s, t) => s + t.amountInr, 0)
    );
    const totalOtherDeductionsInr = round2(
      walletTxns.filter((t) => t.txnType === "OTHER_DEDUCTION").reduce((s, t) => s + t.amountInr, 0)
    );
    const totalCreditsRefundsInr = round2(
      walletTxns
        .filter((t) => ["REFUND", "CREDIT"].includes(t.txnType) && t.status === "SUCCESS")
        .reduce((s, t) => s + t.amountInr, 0)
    );
    const totalDeductionsInr = round2(
      walletTxns
        .filter((t) => t.direction === "DEBIT" && t.status === "SUCCESS")
        .reduce((s, t) => s + t.amountInr, 0)
    );
    const latestWithBalance = walletTxns.find((t) => t.closingBalanceInr != null);
    const calculatedNetBalance = round2(totalRechargesInr + totalCreditsRefundsInr - totalDeductionsInr);

    const dailyMap = new Map();
    walletTxns.forEach((t) => {
      const day = new Date(t.txnDate).toISOString().slice(0, 10);
      const cur = dailyMap.get(day) || { date: day, recharges: 0, deductions: 0, credits: 0 };
      if (t.txnType === "RECHARGE") cur.recharges = round2(cur.recharges + t.amountInr);
      else if (t.direction === "CREDIT") cur.credits = round2(cur.credits + t.amountInr);
      else cur.deductions = round2(cur.deductions + t.amountInr);
      dailyMap.set(day, cur);
    });
    const dailySeries = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    return sendSuccess(res, {
      range,
      period: { start, end },
      walletApiSupport: "NOT_SUPPORTED_BY_MERCHANT_API",
      honestNote:
        "Shadowfax 360 merchant API does not expose automated wallet balance or bank settlement endpoints for this account. Upload official Shadowfax CSV statements below to track exact recharges, deductions, GST & refunds.",
      lastSync,
      metrics: {
        totalShipments: shipments.length,
        bookedShipments: shipments.filter((s) => !["FAILED", "CANCELLED"].includes(s.status)).length,
        failedShipments: shipments.filter((s) => s.status === "FAILED").length,
        totalRechargesInr,
        totalShippingChargesInr,
        totalGstInr,
        totalCancellationChargesInr,
        totalRtoChargesInr,
        totalOtherDeductionsInr,
        totalCreditsRefundsInr,
        totalDeductionsInr,
        currentWalletBalanceInr: latestWithBalance ? latestWithBalance.closingBalanceInr : null,
        netCalculatedBalanceInr: calculatedNetBalance,
        avgChargePerShipmentInr:
          shipments.length > 0 && totalShippingChargesInr > 0
            ? round2(totalShippingChargesInr / shipments.length)
            : 0,
        settlementsTransferredInr: round2(
          settlements
            .filter((s) => ["TRANSFERRED", "BANK_CONFIRMED", "PROVIDER_REPORTED"].includes(s.transferStatus))
            .reduce((sum, s) => sum + (s.netSettlementInr || 0), 0)
        ),
      },
      dailySeries,
      walletTxns,
      settlements,
      shipments: shipments.slice(0, 100),
    });
  } catch (err) {
    next(err);
  }
};

const addShadowfaxWalletTxn = async (req, res, next) => {
  try {
    const {
      txnRef,
      txnDate,
      txnType = "RECHARGE",
      amountInr,
      gstInr = 0,
      closingBalanceInr = null,
      awbNumber = "",
      orderNumber = "",
      notes = "",
    } = req.body || {};
    const amt = round2(Number(amountInr) || 0);
    if (amt <= 0) return sendError(res, "Amount must be greater than ₹0.", 400);
    const direction = ["RECHARGE", "REFUND", "CREDIT"].includes(txnType) ? "CREDIT" : "DEBIT";
    const ref = String(txnRef || `SFX-MAN-${Date.now()}`).trim();

    const record = await ShadowfaxWalletTransaction.create({
      txnRef: ref,
      txnDate: txnDate ? new Date(txnDate) : new Date(),
      txnType,
      direction,
      amountInr: amt,
      gstInr: round2(Number(gstInr) || 0),
      closingBalanceInr: closingBalanceInr !== "" && closingBalanceInr != null ? round2(Number(closingBalanceInr)) : null,
      awbNumber: String(awbNumber || "").trim(),
      orderNumber: String(orderNumber || "").trim().toUpperCase(),
      source: "MANUAL_UPLOAD",
      notes: String(notes || "").slice(0, 1000),
      uploadedBy: req.user.id,
    });

    await PayoutAuditLog.create({
      actorId: req.user.id,
      action: "ADD_SHADOWFAX_WALLET_TXN",
      resourceType: "ShadowfaxWalletTransaction",
      resourceId: String(record._id),
      details: { txnRef: ref, txnType, amountInr: amt },
    }).catch(() => {});

    return sendSuccess(res, { txn: record }, "Shadowfax wallet transaction recorded.", 201);
  } catch (err) {
    if (err?.code === 11000) return sendError(res, "Transaction reference already exists.", 409);
    next(err);
  }
};

const handleImportShadowfaxCsv = async (req, res, next) => {
  try {
    const csvText = String(req.body?.csvText || "");
    if (!csvText.trim()) return sendError(res, "CSV content is required.", 400);
    const result = await importShadowfaxWalletCsv(csvText, req.user.id);
    if (!result.ok) return sendError(res, result.reason, 400);
    return sendSuccess(res, result, `Imported ${result.inserted} Shadowfax wallet records.`);
  } catch (err) {
    next(err);
  }
};

const exportShadowfaxCsv = async (req, res, next) => {
  try {
    const { start, end } = resolveDateRange(req.query);
    const txns = await ShadowfaxWalletTransaction.find({ txnDate: { $gte: start, $lte: end } })
      .sort({ txnDate: -1 })
      .lean();
    const header = [
      "Date",
      "Txn Ref",
      "Type",
      "Direction",
      "Amount (INR)",
      "GST (INR)",
      "Closing Balance (INR)",
      "AWB",
      "Order #",
      "Source",
      "Status",
      "Reconciliation",
      "Notes",
    ].join(",");
    const lines = txns.map((t) =>
      [
        new Date(t.txnDate).toISOString(),
        t.txnRef,
        t.txnType,
        t.direction,
        t.amountInr,
        t.gstInr,
        t.closingBalanceInr ?? "",
        t.awbNumber,
        t.orderNumber,
        t.source,
        t.status,
        t.reconciliationStatus,
        t.notes,
      ]
        .map(csvEscape)
        .join(",")
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="rg-shadowfax-wallet.csv"');
    return res.send([header, ...lines].join("\n"));
  } catch (err) {
    next(err);
  }
};

/* ---- 7. COMBINED FINANCIAL OVERVIEW ---- */
const getCombinedFinancialOverview = async (req, res, next) => {
  try {
    const { start, end, range } = resolveDateRange(req.query);
    const dateFilter = { $gte: start, $lte: end };

    const [rzpPayments, rzpSettlements, rzpRefunds, sfxTxns, orders, bankEntries, syncLogs, adjustments] =
      await Promise.all([
        RazorpayPaymentLedger.find({ paymentCreatedAt: dateFilter }).lean(),
        RazorpaySettlementLedger.find({ settledAt: dateFilter }).lean(),
        RazorpayRefundLedger.find({ refundCreatedAt: dateFilter }).lean(),
        ShadowfaxWalletTransaction.find({ txnDate: dateFilter }).lean(),
        Order.find({ createdAt: dateFilter }).select("paymentMethod paymentStatus pricing.grandTotal status").lean(),
        BankStatementEntry.find({ txnDate: dateFilter }).lean(),
        FinancialSyncLog.find({}).sort({ createdAt: -1 }).limit(10).lean(),
        FinancialAdjustment.find({}).sort({ createdAt: -1 }).limit(20).lean(),
      ]);

    const captured = rzpPayments.filter((p) => ["captured", "refunded"].includes(p.status));
    const rzpCollected = round2(captured.reduce((s, p) => s + p.amountInr, 0));
    const rzpFees = round2(captured.reduce((s, p) => s + p.feeInr, 0));
    const rzpGst = round2(captured.reduce((s, p) => s + p.taxOnFeeInr, 0));
    const rzpRefundsTotal = round2(
      rzpRefunds.filter((r) => r.status !== "failed").reduce((s, r) => s + r.amountInr, 0)
    );
    const rzpDeductions = round2(rzpFees + rzpGst + rzpRefundsTotal);
    const rzpSettledProvider = round2(
      rzpSettlements.filter((s) => s.status === "processed").reduce((s, x) => s + x.netTransferredInr, 0)
    );
    const rzpBankConfirmed = round2(
      rzpSettlements
        .filter((s) => s.status === "processed" && s.bankVerificationStatus === "BANK_CONFIRMED")
        .reduce((s, x) => s + x.netTransferredInr, 0)
    );
    const rzpPendingSettlement = round2(Math.max(0, rzpCollected - rzpDeductions - rzpSettledProvider));

    const sfxRecharges = round2(
      sfxTxns.filter((t) => t.txnType === "RECHARGE" && t.status === "SUCCESS").reduce((s, t) => s + t.amountInr, 0)
    );
    const sfxDeductions = round2(
      sfxTxns.filter((t) => t.direction === "DEBIT" && t.status === "SUCCESS").reduce((s, t) => s + t.amountInr, 0)
    );
    const sfxCredits = round2(
      sfxTxns
        .filter((t) => ["REFUND", "CREDIT"].includes(t.txnType) && t.status === "SUCCESS")
        .reduce((s, t) => s + t.amountInr, 0)
    );
    const sfxOutstanding = round2(Math.max(0, sfxDeductions - sfxRecharges - sfxCredits));

    const codCollectedOrders = round2(
      orders
        .filter((o) => o.paymentMethod === "COD" && o.status === "DELIVERED")
        .reduce((s, o) => s + (o.pricing?.grandTotal || 0), 0)
    );
    const customerPaidOrders = round2(
      orders
        .filter((o) => o.status !== "CANCELLED")
        .reduce((s, o) => s + (o.pricing?.grandTotal || 0), 0)
    );

    const netFinancialPosition = round2(
      rzpCollected - rzpDeductions + codCollectedOrders - sfxDeductions + sfxCredits
    );

    return sendSuccess(res, {
      range,
      period: { start, end },
      providerStatus: {
        razorpayConfigured: Boolean(getRazorpayAuth()),
        razorpayEnv: getRazorpayAuth()?.environment || "unconfigured",
        shadowfaxWalletApi: "NOT_SUPPORTED_BY_MERCHANT_API",
      },
      summary: {
        customerPaidTotalInr: customerPaidOrders,
        codCollectedInr: codCollectedOrders,
        razorpayCollectedInr: rzpCollected,
        razorpayFeesInr: rzpFees,
        razorpayGstInr: rzpGst,
        razorpayRefundsInr: rzpRefundsTotal,
        razorpayDeductionsInr: rzpDeductions,
        razorpaySettledProviderReportedInr: rzpSettledProvider,
        razorpayBankConfirmedInr: rzpBankConfirmed,
        razorpayPendingSettlementInr: rzpPendingSettlement,
        shadowfaxExpensesInr: sfxDeductions,
        shadowfaxRechargesInr: sfxRecharges,
        shadowfaxCreditsRefundsInr: sfxCredits,
        shadowfaxOutstandingInr: sfxOutstanding,
        bankEntriesCount: bankEntries.length,
        netCollectionsInr: round2(rzpCollected - rzpDeductions + codCollectedOrders),
        actualBankCreditsInr: rzpBankConfirmed,
        netFinancialPositionInr: netFinancialPosition,
      },
      reconciliationBreakdown: {
        razorpayPayments: {
          MATCHED: rzpPayments.filter((p) => p.reconciliationStatus === "MATCHED").length,
          PARTIALLY_MATCHED: rzpPayments.filter((p) => p.reconciliationStatus === "PARTIALLY_MATCHED").length,
          UNMATCHED: rzpPayments.filter((p) => p.reconciliationStatus === "UNMATCHED").length,
          PENDING: rzpPayments.filter((p) => p.reconciliationStatus === "PENDING").length,
          FAILED: rzpPayments.filter((p) => p.reconciliationStatus === "FAILED").length,
        },
        settlements: {
          BANK_CONFIRMED: rzpSettlements.filter((s) => s.bankVerificationStatus === "BANK_CONFIRMED").length,
          PROVIDER_REPORTED: rzpSettlements.filter((s) => s.bankVerificationStatus === "PROVIDER_REPORTED").length,
        },
      },
      syncLogs,
      adjustments,
    });
  } catch (err) {
    next(err);
  }
};

/* ---- 8. BANK STATEMENT IMPORT, RECONCILIATION, ADJUSTMENTS & LOGS ---- */
const handleImportBankCsv = async (req, res, next) => {
  try {
    const csvText = String(req.body?.csvText || "");
    if (!csvText.trim()) return sendError(res, "Bank statement CSV content is required.", 400);
    const result = await importBankStatementCsv(csvText, req.user.id);
    if (!result.ok) return sendError(res, result.reason, 400);
    return sendSuccess(res, result, `Imported ${result.inserted} bank rows and reconciled UTRs.`);
  } catch (err) {
    next(err);
  }
};

const listBankEntries = async (_req, res, next) => {
  try {
    const entries = await BankStatementEntry.find({}).sort({ txnDate: -1 }).limit(200).lean();
    return sendSuccess(res, { entries });
  } catch (err) {
    next(err);
  }
};

const triggerReconciliation = async (req, res, next) => {
  try {
    const result = await runReconciliationEngine({ triggeredBy: req.user.id });
    return sendSuccess(res, result, `Reconciliation completed. Matched: ${result.matchedCount}.`);
  } catch (err) {
    next(err);
  }
};

const addFinancialAdjustment = async (req, res, next) => {
  try {
    const { provider, referenceId, direction, amountInr, reason, notes = "" } = req.body || {};
    if (!["RAZORPAY", "SHADOWFAX", "BANK"].includes(provider)) {
      return sendError(res, "Valid provider (RAZORPAY/SHADOWFAX/BANK) required.", 400);
    }
    if (!referenceId || !reason || !["CREDIT", "DEBIT"].includes(direction) || !(Number(amountInr) > 0)) {
      return sendError(res, "Reference ID, direction, positive amount, and reason are required.", 400);
    }
    const adj = await FinancialAdjustment.create({
      provider,
      referenceId: String(referenceId).trim(),
      direction,
      amountInr: round2(Number(amountInr)),
      reason: String(reason).trim().slice(0, 300),
      notes: String(notes).trim().slice(0, 1000),
      createdBy: req.user.id,
    });
    await PayoutAuditLog.create({
      actorId: req.user.id,
      action: "CREATE_FINANCIAL_ADJUSTMENT",
      resourceType: "FinancialAdjustment",
      resourceId: String(adj._id),
      details: { provider, referenceId: adj.referenceId, direction, amountInr: adj.amountInr, reason: adj.reason },
    }).catch(() => {});
    return sendSuccess(res, { adjustment: adj }, "Manual adjustment recorded separately (provider data preserved).", 201);
  } catch (err) {
    next(err);
  }
};

const listFinancialSyncLogs = async (_req, res, next) => {
  try {
    const logs = await FinancialSyncLog.find({}).sort({ createdAt: -1 }).limit(50).lean();
    return sendSuccess(res, { logs });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getBillingConfig,
  updateBillingConfig,
  listBeneficiaries,
  addBeneficiary,
  listPayouts,
  createPayoutRequest,
  listShadowfaxSettlements,
  addShadowfaxSettlement,
  getCombinedFinancialOverview,
  getRazorpaySummary,
  triggerRazorpaySync,
  exportRazorpayCsv,
  getShadowfaxFinancialSummary,
  addShadowfaxWalletTxn,
  handleImportShadowfaxCsv,
  exportShadowfaxCsv,
  handleImportBankCsv,
  listBankEntries,
  triggerReconciliation,
  addFinancialAdjustment,
  listFinancialSyncLogs,
};
