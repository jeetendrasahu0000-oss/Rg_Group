const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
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
} = require("../controllers/financeController");

const router = express.Router();

router.use(authMiddleware, authorize("admin", "super_admin"));

// Billing fee configuration (₹4 Platform, ₹7 Packaging, ₹6 Tax)
router.get("/billing-config", getBillingConfig);
router.patch("/billing-config", authorize("super_admin"), updateBillingConfig);

// RazorpayX Payouts (Super Admin only for mutations)
router.get("/beneficiaries", listBeneficiaries);
router.post("/beneficiaries", authorize("super_admin"), addBeneficiary);
router.get("/payouts", listPayouts);
router.post("/payouts", authorize("super_admin"), createPayoutRequest);

// Shadowfax Settlements (manual reconciliation statements)
router.get("/shadowfax-settlements", listShadowfaxSettlements);
router.post("/shadowfax-settlements", authorize("super_admin"), addShadowfaxSettlement);

// Combined Financial Settlement Dashboard
router.get("/overview", getCombinedFinancialOverview);

// Razorpay Financial Dashboard (Live API Sync + CSV Export)
router.get("/razorpay/summary", getRazorpaySummary);
router.post("/razorpay/sync", authorize("admin", "super_admin"), triggerRazorpaySync);
router.get("/razorpay/export", exportRazorpayCsv);

// Shadowfax Financial Dashboard (Shipments + Wallet Ledger + CSV Import/Export)
router.get("/shadowfax/summary", getShadowfaxFinancialSummary);
router.post("/shadowfax/wallet-txns", authorize("super_admin"), addShadowfaxWalletTxn);
router.post("/shadowfax/import-csv", authorize("super_admin"), handleImportShadowfaxCsv);
router.get("/shadowfax/export", exportShadowfaxCsv);

// Bank Statement UTR Reconciliation
router.get("/bank/entries", listBankEntries);
router.post("/bank/import-csv", authorize("super_admin"), handleImportBankCsv);
router.post("/reconcile", authorize("admin", "super_admin"), triggerReconciliation);

// Auditable Adjustments & Sync Logs
router.post("/adjustments", authorize("super_admin"), addFinancialAdjustment);
router.get("/sync-logs", listFinancialSyncLogs);

module.exports = router;
