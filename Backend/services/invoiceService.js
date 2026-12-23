const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");
const nodemailer = require("nodemailer");
const { Invoice, Order, Outlet, User } = require("../models/mongo");

const LOGO_PATH = path.join(__dirname, "..", "..", "Frontend", "src", "assets", "logo.png");
const BLOCKED_STATUSES = ["CANCELLED", "REJECTED"];

const generateInvoiceNumber = () => {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(
    d.getDate()
  ).padStart(2, "0")}`;
  return `RGBK-INV-${ymd}-${crypto.randomInt(1000, 9999)}`;
};

const formatAddress = (addr = {}) =>
  [
    addr.houseFlat,
    addr.streetArea,
    addr.landmark,
    addr.city,
    addr.state,
    addr.pincode,
  ]
    .filter(Boolean)
    .join(", ");

/**
 * Generates or returns the existing immutable Invoice for an eligible Order.
 * NEVER creates duplicate invoices and NEVER creates invoices for cancelled/rejected/failed orders.
 */
const ensureInvoiceForOrder = async (orderOrId) => {
  const order =
    typeof orderOrId === "object" && orderOrId?._id
      ? orderOrId
      : await Order.findById(orderOrId).lean();

  if (!order) {
    const err = new Error("Order not found.");
    err.statusCode = 404;
    throw err;
  }

  if (BLOCKED_STATUSES.includes(order.status) || order.paymentStatus === "FAILED") {
    const err = new Error("Invoices are not generated for failed, cancelled, or rejected orders.");
    err.statusCode = 422;
    throw err;
  }

  const existing = await Invoice.findOne({ orderId: order._id });
  if (existing) return existing;

  const [outlet, user] = await Promise.all([
    Outlet.findById(order.outletId).lean(),
    User.findById(order.userId).select("name mobile email").lean(),
  ]);

  const items = (order.items || []).map((i) => ({
    name: i.name,
    quantity: i.quantity,
    unitPrice: i.unitPrice,
    itemDiscount: Number(i.itemDiscount || 0),
    variantLabel: i.variantLabel || null,
    lineTotal: i.lineTotal,
  }));

  const itemDiscountTotal = items.reduce((s, i) => s + Number(i.itemDiscount || 0), 0);

  try {
    const inv = await Invoice.create({
      invoiceNumber: generateInvoiceNumber(),
      orderId: order._id,
      orderNumber: order.orderNumber,
      userId: order.userId,
      outletId: order.outletId,
      issuedAt: order.createdAt || new Date(),
      customer: {
        name: order.deliveryAddress?.recipientName || user?.name || "Customer",
        mobile: order.contactPhone || order.deliveryAddress?.phone || user?.mobile || "",
        email: user?.email || "",
        deliveryAddress: formatAddress(order.deliveryAddress),
      },
      outlet: {
        name: outlet?.name || "RG Biryani King",
        code: outlet?.code || "",
        area: outlet?.area || "",
        addressLine: outlet?.addressLine || "",
        city: outlet?.city || "",
        phone: outlet?.phone || "",
      },
      items,
      pricing: {
        subtotal: Number(order.pricing?.subtotal || 0),
        itemDiscountTotal,
        couponCode: order.couponCode || null,
        couponDiscount: Number(order.pricing?.discountAmount || 0),
        taxAmount: Number(order.pricing?.taxAmount || 0),
        packagingFee: Number(order.pricing?.packagingFee || 0),
        deliveryFee: Number(order.pricing?.deliveryFee || 0),
        deliveryDistanceKm: order.pricing?.deliveryDistanceKm ?? null,
        deliverySlabLabel: order.pricing?.deliverySlabLabel || null,
        grandTotal: Number(order.pricing?.grandTotal || 0),
      },
      paymentMethod: order.paymentMethod || "COD",
      paymentStatus: order.paymentStatus || "PENDING",
      status: "ISSUED",
    });
    return inv;
  } catch (err) {
    // Handle concurrent unique orderId race cleanly
    if (err?.code === 11000) {
      const winner = await Invoice.findOne({ orderId: order._id });
      if (winner) return winner;
    }
    throw err;
  }
};

/**
 * Generates a professional royal-themed PDF Buffer for an Invoice using PDFKit.
 */
const generateInvoicePdfBuffer = (invoice) =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 42 });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const maroon = "#790d16";
    const dark = "#33221c";
    const muted = "#6b5a54";
    const cream = "#fff7f2";
    const green = "#15803d";

    // Header band
    doc.rect(0, 0, doc.page.width, 98).fill(maroon);

    if (fs.existsSync(LOGO_PATH)) {
      try {
        doc.image(LOGO_PATH, 42, 18, { width: 62, height: 62, fit: [62, 62] });
      } catch {
        // Skip logo safely if image decode fails
      }
    }

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(20)
      .text("RG BIRYANI KING", 116, 26);
    doc
      .fillColor("#f8c28b")
      .font("Helvetica")
      .fontSize(9.5)
      .text("100% Pure Vegetarian Royal Kitchen", 116, 51);
    doc
      .fillColor("#ffffff")
      .fontSize(8.5)
      .text("TAX INVOICE / BILL OF SUPPLY", 116, 66);

    // Right invoice meta in header
    doc
      .fillColor("#f8c28b")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(invoice.invoiceNumber, 360, 28, { width: 192, align: "right" });
    doc
      .fillColor("#ffffff")
      .font("Helvetica")
      .fontSize(8.5)
      .text(`Order: ${invoice.orderNumber}`, 360, 46, { width: 192, align: "right" })
      .text(`Date: ${new Date(invoice.issuedAt).toLocaleString("en-IN")}`, 360, 60, {
        width: 192,
        align: "right",
      });

    let y = 118;

    // Customer & Outlet side-by-side boxes
    doc.roundedRect(42, y, 248, 92, 8).fillAndStroke(cream, "#ead8cf");
    doc.roundedRect(305, y, 248, 92, 8).fillAndStroke(cream, "#ead8cf");

    doc.fillColor(maroon).font("Helvetica-Bold").fontSize(9).text("BILL TO (CUSTOMER)", 54, y + 12);
    doc
      .fillColor(dark)
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(invoice.customer?.name || "Customer", 54, y + 26, { width: 224 });
    doc
      .fillColor(muted)
      .font("Helvetica")
      .fontSize(8.5)
      .text(`Mobile: ${invoice.customer?.mobile || "-"}`, 54, y + 41, { width: 224 })
      .text(invoice.customer?.deliveryAddress || "-", 54, y + 54, { width: 224, height: 32 });

    doc.fillColor(maroon).font("Helvetica-Bold").fontSize(9).text("ISSUED BY (OUTLET)", 317, y + 12);
    doc
      .fillColor(dark)
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(invoice.outlet?.name || "RG Biryani King", 317, y + 26, { width: 224 });
    doc
      .fillColor(muted)
      .font("Helvetica")
      .fontSize(8.5)
      .text(`${invoice.outlet?.area || ""} ${invoice.outlet?.city ? `• ${invoice.outlet.city}` : ""}`, 317, y + 41, { width: 224 })
      .text(invoice.outlet?.addressLine || "-", 317, y + 54, { width: 224, height: 24 })
      .text(`Phone: ${invoice.outlet?.phone || "-"}`, 317, y + 76, { width: 224 });

    y += 112;

    // Items Table Header
    doc.rect(42, y, 511, 24).fill(maroon);
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(8.5);
    doc.text("ITEM", 52, y + 8, { width: 230 });
    doc.text("QTY", 285, y + 8, { width: 40, align: "center" });
    doc.text("RATE", 335, y + 8, { width: 65, align: "right" });
    doc.text("DISC", 408, y + 8, { width: 55, align: "right" });
    doc.text("TOTAL", 470, y + 8, { width: 73, align: "right" });
    y += 24;

    // Item rows
    (invoice.items || []).forEach((item, idx) => {
      const rowH = 26;
      if (idx % 2 === 1) doc.rect(42, y, 511, rowH).fill("#fdf9f6");
      doc.fillColor(dark).font("Helvetica").fontSize(9);
      const label = item.variantLabel ? `${item.name} (${item.variantLabel})` : item.name;
      doc.text(label, 52, y + 8, { width: 230, ellipsis: true });
      doc.text(String(item.quantity), 285, y + 8, { width: 40, align: "center" });
      doc.text(`Rs. ${Number(item.unitPrice).toFixed(2)}`, 335, y + 8, { width: 65, align: "right" });
      doc.text(`Rs. ${Number(item.itemDiscount || 0).toFixed(2)}`, 408, y + 8, { width: 55, align: "right" });
      doc.font("Helvetica-Bold").text(`Rs. ${Number(item.lineTotal).toFixed(2)}`, 470, y + 8, {
        width: 73,
        align: "right",
      });
      y += rowH;
      doc.moveTo(42, y).lineTo(553, y).strokeColor("#efe3dc").lineWidth(0.5).stroke();
    });

    y += 18;

    // Payment Status (left) + Bill Summary (right)
    doc.roundedRect(42, y, 220, 88, 8).fillAndStroke(cream, "#ead8cf");
    doc.fillColor(maroon).font("Helvetica-Bold").fontSize(9).text("PAYMENT DETAILS", 54, y + 12);
    doc
      .fillColor(dark)
      .font("Helvetica")
      .fontSize(9)
      .text(`Method: ${invoice.paymentMethod}`, 54, y + 30)
      .text(`Status: ${invoice.paymentStatus}`, 54, y + 46)
      .text(`Invoice Status: ${invoice.status}`, 54, y + 62);

    const p = invoice.pricing || {};
    const rows = [
      ["Subtotal", `Rs. ${Number(p.subtotal || 0).toFixed(2)}`],
      ["Packaging Fee", `Rs. ${Number(p.packagingFee || 0).toFixed(2)}`],
      [
        `Delivery Fee${p.deliveryDistanceKm != null ? ` (${p.deliveryDistanceKm} km)` : ""}`,
        `Rs. ${Number(p.deliveryFee || 0).toFixed(2)}`,
      ],
      ["Tax", `Rs. ${Number(p.taxAmount || 0).toFixed(2)}`],
    ];
    if (Number(p.couponDiscount || 0) > 0) {
      rows.push([
        `Coupon Discount${p.couponCode ? ` (${p.couponCode})` : ""}`,
        `- Rs. ${Number(p.couponDiscount).toFixed(2)}`,
      ]);
    }

    let sy = y;
    rows.forEach(([label, val]) => {
      doc.fillColor(muted).font("Helvetica").fontSize(9).text(label, 305, sy + 4, { width: 145 });
      doc
        .fillColor(label.includes("Discount") ? green : dark)
        .font("Helvetica-Bold")
        .fontSize(9)
        .text(val, 455, sy + 4, { width: 98, align: "right" });
      sy += 19;
    });

    sy += 6;
    doc.rect(300, sy, 253, 30).fill(maroon);
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(11).text("GRAND TOTAL", 312, sy + 9);
    doc
      .fillColor("#f8c28b")
      .font("Helvetica-Bold")
      .fontSize(12)
      .text(`Rs. ${Number(p.grandTotal || 0).toFixed(2)}`, 445, sy + 8, {
        width: 98,
        align: "right",
      });

    // Footer
    const fy = doc.page.height - 68;
    doc.moveTo(42, fy).lineTo(553, fy).strokeColor("#ead8cf").lineWidth(0.8).stroke();
    doc
      .fillColor(muted)
      .font("Helvetica")
      .fontSize(8)
      .text(
        "Thank you for dining with RG Biryani King — 100% Pure Vegetarian Royal Kitchen. This is a computer-generated invoice.",
        42,
        fy + 12,
        { width: 511, align: "center" }
      );

    doc.end();
  });

/**
 * Emails an invoice PDF via Nodemailer if EMAIL_USER & EMAIL_PASS are configured.
 */
const sendInvoiceEmail = async (invoice, recipientEmail) => {
  const emailUser = process.env.EMAIL_USER;
  const emailPass = process.env.EMAIL_PASS;
  if (!emailUser || !emailPass) {
    return { sent: false, reason: "EMAIL_USER or EMAIL_PASS not configured in Backend/.env." };
  }
  const to = String(recipientEmail || invoice.customer?.email || "").trim();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { sent: false, reason: "No valid recipient email address." };
  }

  const pdfBuffer = await generateInvoicePdfBuffer(invoice);
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: emailUser, pass: emailPass },
  });

  await transporter.sendMail({
    from: `"RG Biryani King" <${emailUser}>`,
    to,
    subject: `Invoice ${invoice.invoiceNumber} — Order ${invoice.orderNumber}`,
    text: `Namaste ${invoice.customer?.name || "Customer"},\n\nThank you for ordering from RG Biryani King (100% Pure Vegetarian).\nPlease find attached your invoice ${invoice.invoiceNumber} for Order ${invoice.orderNumber} (Grand Total: Rs. ${invoice.pricing?.grandTotal}).\n\nWarm regards,\nRG Biryani King`,
    attachments: [
      {
        filename: `${invoice.invoiceNumber}.pdf`,
        content: pdfBuffer,
        contentType: "application/pdf",
      },
    ],
  });

  invoice.emailedAt = new Date();
  invoice.emailedTo = to;
  await invoice.save();

  return { sent: true, to };
};

module.exports = {
  ensureInvoiceForOrder,
  generateInvoicePdfBuffer,
  sendInvoiceEmail,
};
