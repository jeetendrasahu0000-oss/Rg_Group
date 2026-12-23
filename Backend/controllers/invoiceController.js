const mongoose = require("mongoose");
const { Invoice, Order, Outlet } = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const {
  ensureInvoiceForOrder,
  generateInvoicePdfBuffer,
  sendInvoiceEmail,
} = require("../services/invoiceService");

const isAdminUser = (user) => ["admin", "super_admin"].includes(user?.role);

const findInvoiceWithAccess = async (idOrNumber, user) => {
  const query = mongoose.Types.ObjectId.isValid(idOrNumber)
    ? { $or: [{ _id: idOrNumber }, { orderId: idOrNumber }] }
    : { $or: [{ invoiceNumber: String(idOrNumber).toUpperCase() }, { orderNumber: String(idOrNumber).toUpperCase() }] };

  let invoice = await Invoice.findOne(query);

  // Lazily generate invoice if user requests an eligible order that doesn't have one yet
  if (!invoice) {
    const orderQuery = mongoose.Types.ObjectId.isValid(idOrNumber)
      ? { _id: idOrNumber }
      : { orderNumber: String(idOrNumber).toUpperCase() };
    const order = await Order.findOne(orderQuery).lean();
    if (!order) return { invoice: null, status: 404, message: "Invoice not found." };
    if (!isAdminUser(user) && String(order.userId) !== String(user.id)) {
      return { invoice: null, status: 403, message: "Access denied to this invoice." };
    }
    invoice = await ensureInvoiceForOrder(order);
  }

  if (!isAdminUser(user) && String(invoice.userId) !== String(user.id)) {
    return { invoice: null, status: 403, message: "Access denied to this invoice." };
  }

  return { invoice, status: 200 };
};

/* ---- CUSTOMER: Own Invoices ---- */
const getMyInvoices = async (req, res, next) => {
  try {
    const invoices = await Invoice.find({ userId: req.user.id })
      .sort({ issuedAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, { invoices });
  } catch (err) {
    next(err);
  }
};

const getInvoiceById = async (req, res, next) => {
  try {
    const result = await findInvoiceWithAccess(req.params.id, req.user);
    if (!result.invoice) return sendError(res, result.message, result.status);
    return sendSuccess(res, { invoice: result.invoice });
  } catch (err) {
    next(err);
  }
};

const downloadInvoicePdf = async (req, res, next) => {
  try {
    const result = await findInvoiceWithAccess(req.params.id, req.user);
    if (!result.invoice) return sendError(res, result.message, result.status);

    const pdf = await generateInvoicePdfBuffer(result.invoice);
    const safeFilename = String(result.invoice.invoiceNumber || "invoice")
      .replace(/[^A-Za-z0-9_-]/g, "");

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}.pdf"`);
    res.setHeader("Content-Length", pdf.length);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
    return res.send(pdf);
  } catch (err) {
    console.error("[invoice:pdf] generation error:", err?.message || err);
    return sendError(
      res,
      err?.statusCode === 422 ? err.message : "Failed to generate invoice PDF.",
      err?.statusCode || 500
    );
  }
};

const emailInvoice = async (req, res, next) => {
  try {
    const result = await findInvoiceWithAccess(req.params.id, req.user);
    if (!result.invoice) return sendError(res, result.message, result.status);

    const sent = await sendInvoiceEmail(result.invoice, req.body?.email);
    if (!sent.sent) {
      return sendError(res, sent.reason, 400);
    }
    return sendSuccess(res, { sent: true, to: sent.to }, `Invoice emailed to ${sent.to}.`);
  } catch (err) {
    next(err);
  }
};

/* ---- ADMIN / SUPER ADMIN: All Invoices, Filters, Reports, CSV & Revisions ---- */
const buildAdminFilter = (query = {}) => {
  const filter = {};
  if (query.q && String(query.q).trim()) {
    const rx = new RegExp(String(query.q).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [
      { invoiceNumber: rx },
      { orderNumber: rx },
      { "customer.name": rx },
      { "customer.mobile": rx },
    ];
  }
  if (query.outletId && query.outletId !== "all" && mongoose.Types.ObjectId.isValid(query.outletId)) {
    filter.outletId = new mongoose.Types.ObjectId(query.outletId);
  }
  if (query.paymentMethod && query.paymentMethod !== "all") {
    filter.paymentMethod = query.paymentMethod;
  }
  if (query.paymentStatus && query.paymentStatus !== "all") {
    filter.paymentStatus = query.paymentStatus;
  }
  if (query.from || query.to) {
    filter.issuedAt = {};
    if (query.from) filter.issuedAt.$gte = new Date(query.from);
    if (query.to) {
      const end = new Date(query.to);
      end.setHours(23, 59, 59, 999);
      filter.issuedAt.$lte = end;
    }
  }
  return filter;
};

const adminListInvoices = async (req, res, next) => {
  try {
    const filter = buildAdminFilter(req.query);
    const invoices = await Invoice.find(filter)
      .sort({ issuedAt: -1 })
      .limit(200)
      .lean();
    return sendSuccess(res, { invoices });
  } catch (err) {
    next(err);
  }
};

const adminGetFinancialReports = async (req, res, next) => {
  try {
    const filter = buildAdminFilter(req.query);
    const invoices = await Invoice.find(filter).lean();

    const summary = {
      invoiceCount: invoices.length,
      grossOrderValue: 0, // subtotal + delivery + packaging + tax (before discounts)
      totalDiscounts: 0,
      productRevenue: 0, // subtotal - discounts
      taxCollected: 0,
      packagingCollected: 0,
      deliveryCollected: 0,
      totalSales: 0, // grandTotal collected
      refundsTotal: 0,
      netBusinessRevenue: 0, // totalSales - refunds - tax
      codCollections: 0,
      onlinePayments: 0,
    };

    const outletMap = new Map();
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startWeek = new Date(startToday.getTime() - 6 * 86400000);
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const periodSales = { daily: 0, weekly: 0, monthly: 0 };

    for (const inv of invoices) {
      const p = inv.pricing || {};
      const sub = Number(p.subtotal || 0);
      const disc = Number(p.itemDiscountTotal || 0) + Number(p.couponDiscount || 0);
      const tax = Number(p.taxAmount || 0);
      const pkg = Number(p.packagingFee || 0);
      const del = Number(p.deliveryFee || 0);
      const grand = Number(p.grandTotal || 0);
      const ref = Number(inv.refundedAmount || 0);

      summary.grossOrderValue += sub + tax + pkg + del;
      summary.totalDiscounts += disc;
      summary.productRevenue += Math.max(0, sub - disc);
      summary.taxCollected += tax;
      summary.packagingCollected += pkg;
      summary.deliveryCollected += del;
      summary.totalSales += grand;
      summary.refundsTotal += ref;

      if (inv.paymentMethod === "COD") summary.codCollections += grand;
      else summary.onlinePayments += grand;

      const d = new Date(inv.issuedAt);
      if (d >= startToday) periodSales.daily += grand;
      if (d >= startWeek) periodSales.weekly += grand;
      if (d >= startMonth) periodSales.monthly += grand;

      const oKey = String(inv.outletId);
      const cur = outletMap.get(oKey) || {
        outletId: oKey,
        name: inv.outlet?.name || "Outlet",
        area: inv.outlet?.area || "",
        invoices: 0,
        revenue: 0,
      };
      cur.invoices += 1;
      cur.revenue += grand - ref;
      outletMap.set(oKey, cur);
    }

    summary.netBusinessRevenue = Math.max(
      0,
      summary.totalSales - summary.refundsTotal - summary.taxCollected
    );

    const outlets = await Outlet.find({}).select("name area code").lean();

    return sendSuccess(res, {
      summary,
      periodSales,
      outletBreakdown: Array.from(outletMap.values()),
      outlets,
    });
  } catch (err) {
    next(err);
  }
};

const adminExportBillingCsv = async (req, res, next) => {
  try {
    const filter = buildAdminFilter(req.query);
    const invoices = await Invoice.find(filter).sort({ issuedAt: -1 }).limit(1000).lean();

    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = [
      "Invoice Number",
      "Order Number",
      "Date",
      "Customer",
      "Mobile",
      "Outlet",
      "Subtotal",
      "Coupon Discount",
      "Tax",
      "Packaging Fee",
      "Delivery Fee",
      "Grand Total",
      "Refunded",
      "Payment Method",
      "Payment Status",
      "Status",
    ].join(",");

    const lines = invoices.map((inv) => {
      const p = inv.pricing || {};
      return [
        inv.invoiceNumber,
        inv.orderNumber,
        new Date(inv.issuedAt).toISOString(),
        inv.customer?.name || "",
        inv.customer?.mobile || "",
        inv.outlet?.area || inv.outlet?.name || "",
        p.subtotal || 0,
        p.couponDiscount || 0,
        p.taxAmount || 0,
        p.packagingFee || 0,
        p.deliveryFee || 0,
        p.grandTotal || 0,
        inv.refundedAmount || 0,
        inv.paymentMethod,
        inv.paymentStatus,
        inv.status,
      ]
        .map(esc)
        .join(",");
    });

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="rg-biryani-king-billing.csv"');
    return res.send([header, ...lines].join("\n"));
  } catch (err) {
    next(err);
  }
};

const adminAddInvoiceRevision = async (req, res, next) => {
  try {
    const { type = "CORRECTION", amountInr = 0, reason = "" } = req.body || {};
    if (!["CORRECTION", "REFUND", "CREDIT_NOTE"].includes(type)) {
      return sendError(res, "Invalid revision type.", 400);
    }
    if (!String(reason).trim()) {
      return sendError(res, "Reason is required for an invoice revision.", 400);
    }

    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return sendError(res, "Invoice not found.", 404);

    const amt = Math.max(0, Number(amountInr) || 0);
    invoice.revisions.push({
      type,
      amountInr: amt,
      reason: String(reason).trim().slice(0, 500),
      updatedBy: req.user.id,
    });

    if (type === "REFUND" && amt > 0) {
      invoice.refundedAmount = Math.min(
        invoice.pricing.grandTotal,
        Number(invoice.refundedAmount || 0) + amt
      );
      if (invoice.refundedAmount >= invoice.pricing.grandTotal) {
        invoice.status = "REFUNDED";
        invoice.paymentStatus = "REFUNDED";
      } else {
        invoice.status = "PARTIALLY_REFUNDED";
      }
    }

    await invoice.save();
    return sendSuccess(res, { invoice }, "Revision recorded without overwriting original invoice.");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getMyInvoices,
  getInvoiceById,
  downloadInvoicePdf,
  emailInvoice,
  adminListInvoices,
  adminGetFinancialReports,
  adminExportBillingCsv,
  adminAddInvoiceRevision,
};
