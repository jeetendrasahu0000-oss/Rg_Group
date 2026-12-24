const axios = require("axios");
const crypto = require("crypto");
const {
  Order,
  ShadowfaxShipment,
  RazorpayPaymentLedger,
  RazorpaySettlementLedger,
  RazorpayRefundLedger,
  ShadowfaxWalletTransaction,
  BankStatementEntry,
  FinancialSyncLog,
  PayoutAuditLog,
} = require("../models/mongo");

const RAZORPAY_API = "https://api.razorpay.com/v1";

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const paiseToInr = (p) => round2((Number(p) || 0) / 100);

const maskPhone = (p = "") => {
  const digits = String(p).replace(/\D/g, "");
  if (digits.length < 4) return "";
  return `XXXXXX${digits.slice(-4)}`;
};

const maskAccount = (num = "") => {
  const s = String(num).replace(/\s/g, "");
  if (!s) return "";
  if (s.length <= 4) return "XXXX";
  return `XXXX${s.slice(-4)}`;
};

const getRazorpayAuth = () => {
  const keyId = String(process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = String(process.env.RAZORPAY_KEY_SECRET || "").trim();
  if (!keyId || !keySecret) return null;
  return {
    keyId,
    environment: keyId.startsWith("rzp_live_") ? "live" : "test",
    auth: { username: keyId, password: keySecret },
  };
};

/**
 * Paginated fetch helper for Razorpay REST API list endpoints.
 */
const fetchRazorpayList = async (path, auth, params = {}, maxPages = 5) => {
  const items = [];
  const count = 100;
  for (let page = 0; page < maxPages; page++) {
    const res = await axios.get(`${RAZORPAY_API}${path}`, {
      auth,
      params: { ...params, count, skip: page * count },
      timeout: 15000,
    });
    const batch = Array.isArray(res.data?.items) ? res.data.items : [];
    items.push(...batch);
    if (batch.length < count) break;
  }
  return items;
};

/**
 * Runs the reconciliation engine across Razorpay payments, settlements,
 * bank statements, and Shadowfax wallet transactions.
 */
const runReconciliationEngine = async ({ triggeredBy = null } = {}) => {
  const startedAt = new Date();
  let matchedCount = 0;
  let updatedCount = 0;

  // 1. Reconcile Razorpay Payments <-> MongoDB Orders
  const rzpPayments = await RazorpayPaymentLedger.find({}).lean();
  const orders = await Order.find({})
    .select("_id orderNumber paymentMethod paymentStatus pricing.grandTotal razorpayOrderId razorpayPaymentId")
    .lean();

  const orderByRzpPayId = new Map();
  const orderByRzpOrderId = new Map();
  orders.forEach((o) => {
    if (o.razorpayPaymentId) orderByRzpPayId.set(String(o.razorpayPaymentId), o);
    if (o.razorpayOrderId) orderByRzpOrderId.set(String(o.razorpayOrderId), o);
  });

  for (const p of rzpPayments) {
    const matchedOrder =
      orderByRzpPayId.get(p.razorpayPaymentId) ||
      (p.razorpayOrderId ? orderByRzpOrderId.get(p.razorpayOrderId) : null);

    let recStatus = "PENDING";
    if (p.status === "failed") {
      recStatus = "FAILED";
    } else if (p.status === "captured") {
      if (matchedOrder) {
        const orderAmt = round2(matchedOrder.pricing?.grandTotal || 0);
        if (Math.abs(orderAmt - p.amountInr) <= 1) {
          recStatus = p.settlementId ? "MATCHED" : "MATCHED";
          matchedCount++;
        } else {
          recStatus = "PARTIALLY_MATCHED";
        }
      } else {
        recStatus = "UNMATCHED";
      }
    } else if (p.status === "refunded") {
      recStatus = matchedOrder ? "MATCHED" : "MANUAL_REVIEW_REQUIRED";
    } else if (["created", "authorized"].includes(p.status)) {
      recStatus = "PENDING";
    } else {
      recStatus = "MANUAL_REVIEW_REQUIRED";
    }

    const rgOrderId = matchedOrder?._id || p.rgOrderId || null;
    const rgOrderNumber = matchedOrder?.orderNumber || p.rgOrderNumber || "";

    if (
      recStatus !== p.reconciliationStatus ||
      String(rgOrderId || "") !== String(p.rgOrderId || "") ||
      rgOrderNumber !== p.rgOrderNumber
    ) {
      await RazorpayPaymentLedger.updateOne(
        { _id: p._id },
        { $set: { reconciliationStatus: recStatus, rgOrderId, rgOrderNumber } }
      );
      updatedCount++;
    }
  }

  // 2. Reconcile Razorpay Settlements <-> Bank Statement Entries (by UTR)
  const settlements = await RazorpaySettlementLedger.find({}).lean();
  const bankEntries = await BankStatementEntry.find({ creditInr: { $gt: 0 } }).lean();
  const bankByUtr = new Map();
  bankEntries.forEach((b) => {
    const u = String(b.utr || "").trim().toUpperCase();
    if (u) bankByUtr.set(u, b);
  });

  for (const s of settlements) {
    const utrKey = String(s.utr || "").trim().toUpperCase();
    const matchedBank = utrKey ? bankByUtr.get(utrKey) : null;

    let bankVerificationStatus = "PROVIDER_REPORTED";
    let recStatus = s.status === "failed" ? "FAILED" : s.status === "processed" ? "PENDING" : "PENDING";
    let bankCreditDate = s.bankCreditDate || null;
    let bankCreditRef = s.bankCreditRef || "";

    if (matchedBank) {
      bankVerificationStatus = "BANK_CONFIRMED";
      bankCreditDate = matchedBank.txnDate;
      bankCreditRef = matchedBank.utr;
      recStatus = Math.abs(matchedBank.creditInr - s.netTransferredInr) <= 1 ? "MATCHED" : "PARTIALLY_MATCHED";
      if (recStatus === "MATCHED") matchedCount++;

      await BankStatementEntry.updateOne(
        { _id: matchedBank._id },
        { $set: { matchedSettlementId: s.settlementId, reconciliationStatus: recStatus } }
      );
    }

    if (
      bankVerificationStatus !== s.bankVerificationStatus ||
      recStatus !== s.reconciliationStatus ||
      bankCreditRef !== s.bankCreditRef
    ) {
      await RazorpaySettlementLedger.updateOne(
        { _id: s._id },
        { $set: { bankVerificationStatus, reconciliationStatus: recStatus, bankCreditDate, bankCreditRef } }
      );
      updatedCount++;
    }
  }

  // 3. Reconcile Shadowfax Wallet Transactions <-> Shadowfax Shipments
  const walletTxns = await ShadowfaxWalletTransaction.find({
    awbNumber: { $ne: "" },
  }).lean();
  const shipments = await ShadowfaxShipment.find({}).select("awbNumber orderNumber").lean();
  const shipmentByAwb = new Map();
  shipments.forEach((sh) => {
    if (sh.awbNumber) shipmentByAwb.set(String(sh.awbNumber).trim(), sh);
  });

  for (const wt of walletTxns) {
    const sh = shipmentByAwb.get(String(wt.awbNumber).trim());
    const nextStatus = sh ? "MATCHED" : "UNMATCHED";
    const nextOrder = sh?.orderNumber || wt.orderNumber || "";
    if (nextStatus !== wt.reconciliationStatus || nextOrder !== wt.orderNumber) {
      await ShadowfaxWalletTransaction.updateOne(
        { _id: wt._id },
        { $set: { reconciliationStatus: nextStatus, orderNumber: nextOrder } }
      );
      updatedCount++;
    }
  }

  const log = await FinancialSyncLog.create({
    provider: "RECONCILIATION",
    syncType: triggeredBy ? "MANUAL" : "AUTO",
    status: "SUCCESS",
    recordsFetched: rzpPayments.length + settlements.length + walletTxns.length,
    recordsUpserted: updatedCount,
    message: `Reconciliation complete. Matched: ${matchedCount}, Updated: ${updatedCount}.`,
    startedAt,
    completedAt: new Date(),
    triggeredBy,
  });

  return { matchedCount, updatedCount, logId: log._id };
};

/**
 * Syncs REAL payments, settlements, and refunds from Razorpay REST API.
 * Strictly reads actual provider records — NEVER invents fees, GST, or bank transfers.
 */
const syncRazorpayFinancials = async ({ fromDate = null, toDate = null, triggeredBy = null } = {}) => {
  const startedAt = new Date();
  const cfg = getRazorpayAuth();
  if (!cfg) {
    const log = await FinancialSyncLog.create({
      provider: "RAZORPAY",
      syncType: triggeredBy ? "MANUAL" : "AUTO",
      status: "FAILED",
      message: "RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET not configured in Backend/.env.",
      startedAt,
      completedAt: new Date(),
      triggeredBy,
    });
    return { ok: false, reason: log.message, log };
  }

  const params = {};
  if (fromDate) params.from = Math.floor(new Date(fromDate).getTime() / 1000);
  if (toDate) params.to = Math.floor(new Date(toDate).getTime() / 1000);

  let fetched = 0;
  let upserted = 0;
  const errors = [];

  try {
    // 1. Payments
    const payments = await fetchRazorpayList("/payments", cfg.auth, params);
    fetched += payments.length;
    for (const p of payments) {
      const amountInr = paiseToInr(p.amount);
      const feeInr = p.fee != null ? paiseToInr(p.fee) : 0;
      const taxOnFeeInr = p.tax != null ? paiseToInr(p.tax) : 0;
      const amountRefundedInr = paiseToInr(p.amount_refunded || 0);
      const netAmountInr = round2(amountInr - feeInr - taxOnFeeInr - amountRefundedInr);

      await RazorpayPaymentLedger.findOneAndUpdate(
        { razorpayPaymentId: p.id },
        {
          $set: {
            razorpayOrderId: p.order_id || "",
            amountInr,
            feeInr,
            taxOnFeeInr,
            amountRefundedInr,
            netAmountInr,
            currency: p.currency || "INR",
            method: p.method || "",
            status: p.status || "",
            email: p.email || "",
            contactMasked: maskPhone(p.contact || ""),
            errorCode: p.error_code || "",
            errorDescription: p.error_description || "",
            settlementId: p.settlement_id || "",
            paymentCreatedAt: p.created_at ? new Date(p.created_at * 1000) : new Date(),
            environment: cfg.environment,
            rawPayload: {
              id: p.id,
              order_id: p.order_id,
              amount: p.amount,
              fee: p.fee,
              tax: p.tax,
              amount_refunded: p.amount_refunded,
              status: p.status,
              method: p.method,
              captured: p.captured,
              created_at: p.created_at,
            },
            syncedAt: new Date(),
          },
        },
        { upsert: true }
      );
      upserted++;
    }
  } catch (err) {
    errors.push(`Payments: ${err?.response?.data?.error?.description || err?.message}`);
  }

  try {
    // 2. Settlements (money transferred to bank)
    const settlements = await fetchRazorpayList("/settlements", cfg.auth, params);
    fetched += settlements.length;
    for (const s of settlements) {
      const netTransferredInr = paiseToInr(s.amount);
      const feeInr = paiseToInr(s.fees || 0);
      const taxInr = paiseToInr(s.tax || 0);
      const grossAmountInr = round2(netTransferredInr + feeInr + taxInr);

      await RazorpaySettlementLedger.findOneAndUpdate(
        { settlementId: s.id },
        {
          $set: {
            grossAmountInr,
            feeInr,
            taxInr,
            netTransferredInr,
            utr: s.utr || "",
            status: s.status || "created",
            settledAt: s.created_at ? new Date(s.created_at * 1000) : new Date(),
            environment: cfg.environment,
            rawPayload: {
              id: s.id,
              amount: s.amount,
              fees: s.fees,
              tax: s.tax,
              utr: s.utr,
              status: s.status,
              created_at: s.created_at,
            },
            syncedAt: new Date(),
          },
        },
        { upsert: true }
      );
      upserted++;
    }
  } catch (err) {
    errors.push(`Settlements: ${err?.response?.data?.error?.description || err?.message}`);
  }

  try {
    // 3. Refunds
    const refunds = await fetchRazorpayList("/refunds", cfg.auth, params);
    fetched += refunds.length;
    for (const r of refunds) {
      await RazorpayRefundLedger.findOneAndUpdate(
        { refundId: r.id },
        {
          $set: {
            razorpayPaymentId: r.payment_id || "",
            amountInr: paiseToInr(r.amount),
            status: r.status || "",
            speedProcessed: r.speed_processed || "",
            notes: r.notes || {},
            refundCreatedAt: r.created_at ? new Date(r.created_at * 1000) : new Date(),
            environment: cfg.environment,
            rawPayload: {
              id: r.id,
              payment_id: r.payment_id,
              amount: r.amount,
              status: r.status,
              created_at: r.created_at,
            },
            syncedAt: new Date(),
          },
        },
        { upsert: true }
      );
      upserted++;
    }
  } catch (err) {
    errors.push(`Refunds: ${err?.response?.data?.error?.description || err?.message}`);
  }

  // Run reconciliation immediately after sync
  let recon = null;
  try {
    recon = await runReconciliationEngine({ triggeredBy });
  } catch (err) {
    errors.push(`Reconciliation: ${err?.message}`);
  }

  const status = errors.length === 0 ? "SUCCESS" : upserted > 0 ? "PARTIAL" : "FAILED";
  const log = await FinancialSyncLog.create({
    provider: "RAZORPAY",
    syncType: triggeredBy ? "MANUAL" : "AUTO",
    status,
    recordsFetched: fetched,
    recordsUpserted: upserted,
    message:
      status === "SUCCESS"
        ? `Synced ${fetched} real Razorpay records (${cfg.environment} mode).`
        : `Sync finished with status ${status}: ${errors.join(" | ")}`,
    errorDetails: errors.join(" | "),
    startedAt,
    completedAt: new Date(),
    triggeredBy,
  });

  if (triggeredBy) {
    await PayoutAuditLog.create({
      actorId: triggeredBy,
      action: "RAZORPAY_SYNC",
      resourceType: "FinancialSyncLog",
      resourceId: String(log._id),
      details: { environment: cfg.environment, fetched, upserted, status },
    }).catch(() => {});
  }

  return { ok: status !== "FAILED", environment: cfg.environment, fetched, upserted, errors, recon, log };
};

/**
 * Simple RFC-4180 CSV parser (handles quoted fields and commas).
 */
const parseCsvText = (csvText = "") => {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  const text = String(csvText || "").replace(/^\uFEFF/, "");

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || (ch === "\r" && next === "\n")) {
      if (ch === "\r") i++;
      row.push(cell.trim());
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v !== "")) rows.push(row);

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""));
  return rows.slice(1).map((vals) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? "";
    });
    return obj;
  });
};

const pickField = (row, keys) => {
  for (const k of keys) {
    if (row[k] !== undefined && String(row[k]).trim() !== "") return String(row[k]).trim();
  }
  return "";
};

const parseAmount = (val) => {
  const cleaned = String(val || "").replace(/[₹,\s]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.abs(round2(n)) : 0;
};

const importShadowfaxWalletCsv = async (csvText, userId) => {
  const startedAt = new Date();
  const rows = parseCsvText(csvText);
  if (!rows.length) {
    return { ok: false, reason: "CSV file has no data rows." };
  }

  let inserted = 0;
  let skipped = 0;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rawDate = pickField(r, ["date", "txn_date", "transaction_date", "created_at"]);
    const txnDate = rawDate && !Number.isNaN(Date.parse(rawDate)) ? new Date(rawDate) : new Date();
    const rawRef = pickField(r, ["txn_ref", "transaction_id", "reference_id", "ref", "id"]);
    const awb = pickField(r, ["awb", "awb_number", "tracking_id"]);
    const orderNumber = pickField(r, ["order_id", "order_number", "client_order_id"]).toUpperCase();
    const rawType = pickField(r, ["type", "txn_type", "transaction_type", "category"]).toUpperCase();
    const creditVal = parseAmount(pickField(r, ["credit", "credit_amount", "recharge"]));
    const debitVal = parseAmount(pickField(r, ["debit", "debit_amount", "deduction", "charge"]));
    const amountVal = parseAmount(pickField(r, ["amount", "amount_inr"]));
    const gstInr = parseAmount(pickField(r, ["gst", "tax", "gst_inr"]));
    const closingRaw = pickField(r, ["closing_balance", "balance", "closing_balance_inr"]);
    const notes = pickField(r, ["notes", "remarks", "description"]);

    let direction = creditVal > 0 ? "CREDIT" : "DEBIT";
    let amountInr = creditVal > 0 ? creditVal : debitVal > 0 ? debitVal : amountVal;
    if (amountInr <= 0) {
      skipped++;
      continue;
    }

    let txnType = "OTHER_DEDUCTION";
    if (rawType.includes("RECHARGE")) {
      txnType = "RECHARGE";
      direction = "CREDIT";
    } else if (rawType.includes("REFUND")) {
      txnType = "REFUND";
      direction = "CREDIT";
    } else if (rawType.includes("CREDIT")) {
      txnType = "CREDIT";
      direction = "CREDIT";
    } else if (rawType.includes("CANCEL")) {
      txnType = "CANCELLATION_CHARGE";
      direction = "DEBIT";
    } else if (rawType.includes("RTO") || rawType.includes("RETURN")) {
      txnType = "RTO_CHARGE";
      direction = "DEBIT";
    } else if (rawType.includes("GST") || rawType.includes("TAX")) {
      txnType = "GST";
      direction = "DEBIT";
    } else if (rawType.includes("SHIP") || rawType.includes("DELIVERY") || rawType.includes("ORDER")) {
      txnType = "SHIPMENT_CHARGE";
      direction = "DEBIT";
    }

    const txnRef =
      rawRef ||
      `SFX-CSV-${crypto.createHash("sha256").update(`${txnDate.toISOString()}|${awb}|${amountInr}|${notes}|${i}`).digest("hex").slice(0, 12).toUpperCase()}`;

    const existing = await ShadowfaxWalletTransaction.findOne({ txnRef }).lean();
    if (existing) {
      skipped++;
      continue;
    }

    await ShadowfaxWalletTransaction.create({
      txnRef,
      txnDate,
      txnType,
      direction,
      amountInr,
      gstInr,
      closingBalanceInr: closingRaw ? parseAmount(closingRaw) : null,
      awbNumber: awb,
      orderNumber,
      status: "SUCCESS",
      source: "MANUAL_UPLOAD",
      notes: notes.slice(0, 1000),
      uploadedBy: userId,
    });
    inserted++;
  }

  await runReconciliationEngine({ triggeredBy: userId }).catch(() => {});

  const log = await FinancialSyncLog.create({
    provider: "SHADOWFAX",
    syncType: "MANUAL_CSV_IMPORT",
    status: inserted > 0 ? "SUCCESS" : "PARTIAL",
    recordsFetched: rows.length,
    recordsUpserted: inserted,
    message: `Imported ${inserted} Shadowfax wallet transactions (${skipped} duplicates/empty skipped).`,
    startedAt,
    completedAt: new Date(),
    triggeredBy: userId,
  });

  await PayoutAuditLog.create({
    actorId: userId,
    action: "IMPORT_SHADOWFAX_WALLET_CSV",
    resourceType: "FinancialSyncLog",
    resourceId: String(log._id),
    details: { rows: rows.length, inserted, skipped },
  }).catch(() => {});

  return { ok: true, rows: rows.length, inserted, skipped, log };
};

const importBankStatementCsv = async (csvText, userId) => {
  const startedAt = new Date();
  const rows = parseCsvText(csvText);
  if (!rows.length) {
    return { ok: false, reason: "Bank statement CSV has no data rows." };
  }

  let inserted = 0;
  let skipped = 0;

  for (const r of rows) {
    const rawDate = pickField(r, ["date", "txn_date", "transaction_date", "value_date"]);
    const txnDate = rawDate && !Number.isNaN(Date.parse(rawDate)) ? new Date(rawDate) : new Date();
    const utr = pickField(r, ["utr", "reference", "ref_no", "utr_number", "cheque_ref", "chq_ref_number"]);
    const description = pickField(r, ["description", "narration", "particulars", "remarks"]);
    const creditInr = parseAmount(pickField(r, ["credit", "credit_amount", "deposit", "cr"]));
    const debitInr = parseAmount(pickField(r, ["debit", "debit_amount", "withdrawal", "dr"]));
    const bankAccountMasked = maskAccount(pickField(r, ["account", "account_number", "bank_account"]));

    if (creditInr <= 0 && debitInr <= 0) {
      skipped++;
      continue;
    }

    const entryHash = crypto
      .createHash("sha256")
      .update(`${txnDate.toISOString().slice(0, 10)}|${utr}|${creditInr}|${debitInr}|${description}`)
      .digest("hex");

    const exists = await BankStatementEntry.findOne({ entryHash }).lean();
    if (exists) {
      skipped++;
      continue;
    }

    await BankStatementEntry.create({
      entryHash,
      txnDate,
      utr,
      description: description.slice(0, 500),
      creditInr,
      debitInr,
      bankAccountMasked,
      uploadedBy: userId,
    });
    inserted++;
  }

  const recon = await runReconciliationEngine({ triggeredBy: userId }).catch(() => null);

  const log = await FinancialSyncLog.create({
    provider: "BANK_CSV",
    syncType: "MANUAL_CSV_IMPORT",
    status: inserted > 0 ? "SUCCESS" : "PARTIAL",
    recordsFetched: rows.length,
    recordsUpserted: inserted,
    message: `Imported ${inserted} bank statement rows (${skipped} duplicates skipped). Reconciled UTR matches: ${recon?.matchedCount || 0}.`,
    startedAt,
    completedAt: new Date(),
    triggeredBy: userId,
  });

  await PayoutAuditLog.create({
    actorId: userId,
    action: "IMPORT_BANK_STATEMENT_CSV",
    resourceType: "FinancialSyncLog",
    resourceId: String(log._id),
    details: { rows: rows.length, inserted, skipped, recon },
  }).catch(() => {});

  return { ok: true, rows: rows.length, inserted, skipped, recon, log };
};

module.exports = {
  getRazorpayAuth,
  syncRazorpayFinancials,
  runReconciliationEngine,
  importShadowfaxWalletCsv,
  importBankStatementCsv,
  round2,
  maskAccount,
};
