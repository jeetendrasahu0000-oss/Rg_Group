const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
  getMyInvoices,
  getInvoiceById,
  downloadInvoicePdf,
  emailInvoice,
  adminListInvoices,
  adminGetFinancialReports,
  adminExportBillingCsv,
  adminAddInvoiceRevision,
} = require("../controllers/invoiceController");

const router = express.Router();

router.use(authMiddleware);

// Admin & Super Admin Billing & Reports (declared before /:id)
router.get("/admin/all", authorize("admin", "super_admin"), adminListInvoices);
router.get("/admin/reports", authorize("admin", "super_admin"), adminGetFinancialReports);
router.get("/admin/export", authorize("admin", "super_admin"), adminExportBillingCsv);
router.post("/admin/:id/revision", authorize("admin", "super_admin"), adminAddInvoiceRevision);

// Customer own invoices (admin can access any)
router.get("/my", getMyInvoices);
router.get("/:id", getInvoiceById);
router.get("/:id/pdf", downloadInvoicePdf);
router.post("/:id/email", emailInvoice);

module.exports = router;
