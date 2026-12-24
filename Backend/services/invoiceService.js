const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");
const nodemailer = require("nodemailer");
const { Invoice, Order, Outlet, User } = require("../models/mongo");

const LOGO_CANDIDATES = [
  path.join(__dirname, "..", "assets", "logo.png"),
  path.join(__dirname, "..", "..", "Frontend", "public", "pwa-192x192.png"),
  path.join(__dirname, "..", "..", "Frontend", "src", "assets", "logo.png"),
];
const resolveLogoPath = () => LOGO_CANDIDATES.find((p) => fs.existsSync(p)) || null;
const BLOCKED_STATUSES = ["CANCELLED", "REJECTED"];

const formatInr = (val) => `Rs. ${Number(val || 0).toFixed(2)}`;

const formatIstDateTime = (dateInput) => {
  try {
    return new Date(dateInput || Date.now()).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return new Date(dateInput || Date.now()).toLocaleString("en-IN");
  }
};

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
        platformFee: Number(order.pricing?.platformFee || 0),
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
 * Generates a clean restaurant-style Food Bill PDF Buffer matching the RG Biryani King receipt design.
 */
const generateInvoicePdfBuffer = (invoice) =>
  new Promise((resolve, reject) => {
    // Clean tall receipt-proportioned page centered nicely for both print & mobile PDF view
    const pageW = 380;
    const itemsCount = (invoice.items || []).length;
    const pageH = Math.max(600, 490 + itemsCount * 32);

    const doc = new PDFDocument({
      size: [pageW, pageH],
      margin: 28,
      bufferPages: true,
    });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const maroon = "#790d16";
    const dark = "#1c1917";
    const muted = "#57534e";
    const paper = "#faf9f5";
    const green = "#15803d";

    const left = 28;
    const contentW = pageW - left * 2; // 324
    const right = left + contentW;

    // Warm off-white receipt paper background
    doc.rect(0, 0, pageW, pageH).fill(paper);

    const drawVegSymbol = (x, y, size = 8) => {
      doc.save();
      doc.rect(x, y, size, size).lineWidth(0.9).strokeColor(green).stroke();
      doc.circle(x + size / 2, y + size / 2, size * 0.24).fill(green);
      doc.restore();
    };

    const drawRule = (ry, thickness = 1.2, color = dark, dashed = false) => {
      doc.save();
      if (dashed) doc.dash(3, { space: 2 });
      doc.moveTo(left, ry).lineTo(right, ry).lineWidth(thickness).strokeColor(color).stroke();
      if (dashed) doc.undash();
      doc.restore();
    };

    let y = 26;

    // Centered Logo
    const logoPath = resolveLogoPath();
    if (logoPath) {
      try {
        doc.image(logoPath, (pageW - 48) / 2, y, { width: 48, height: 48, fit: [48, 48] });
        y += 54;
      } catch {
        // skip safely
      }
    }

    // Centered Restaurant Header
    doc
      .fillColor(maroon)
      .font("Helvetica-Bold")
      .fontSize(17)
      .text("RG BIRYANI KING", left, y, { width: contentW, align: "center" });
    y = doc.y + 2;

    doc
      .fillColor(dark)
      .font("Helvetica-Bold")
      .fontSize(14)
      .text("FOOD BILL", left, y, { width: contentW, align: "center" });
    y = doc.y + 4;

    drawVegSymbol(left + 72, y + 1, 7.5);
    doc
      .fillColor(green)
      .font("Helvetica-Bold")
      .fontSize(7.5)
      .text("PURE VEGETARIAN RESTAURANT", left + 84, y, { width: contentW - 100 });
    y += 14;

    const outletAddr = [invoice.outlet?.addressLine, invoice.outlet?.city].filter(Boolean).join(", ");
    if (outletAddr) {
      doc.fillColor(muted).font("Helvetica").fontSize(7.5).text(outletAddr, left, y, {
        width: contentW,
        align: "center",
      });
      y = doc.y + 2;
    }
    if (invoice.outlet?.phone) {
      doc.fillColor(muted).font("Helvetica").fontSize(7.5).text(`Phone: ${invoice.outlet.phone}`, left, y, {
        width: contentW,
        align: "center",
      });
      y = doc.y + 2;
    }
    const gstin = String(invoice.gstin || invoice.outlet?.gstin || process.env.BUSINESS_GSTIN || "").trim();
    if (gstin) {
      doc.fillColor(dark).font("Helvetica-Bold").fontSize(7.5).text(`GSTIN: ${gstin}`, left, y, {
        width: contentW,
        align: "center",
      });
      y = doc.y + 2;
    }

    y += 10;

    // Right-aligned Invoice Meta (matches reference image)
    doc
      .fillColor(dark)
      .font("Helvetica")
      .fontSize(8.5)
      .text(`Invoice #:  ${invoice.invoiceNumber || "-"}`, left, y, { width: contentW, align: "right" });
    y = doc.y + 2;
    doc.text(`Order #:  ${invoice.orderNumber || "-"}`, left, y, { width: contentW, align: "right" });
    y = doc.y + 2;
    doc.text(`Date:  ${formatIstDateTime(invoice.issuedAt)}`, left, y, { width: contentW, align: "right" });
    y = doc.y + 10;

    // Customer Info
    drawRule(y, 0.7, "#a8a29e", true);
    y += 8;
    doc
      .fillColor(dark)
      .font("Helvetica-Bold")
      .fontSize(8)
      .text(
        `Customer: ${invoice.customer?.name || "Customer"}${
          invoice.customer?.mobile ? `  •  ${invoice.customer.mobile}` : ""
        }`,
        left,
        y,
        { width: contentW }
      );
    y = doc.y + 2;
    if (invoice.customer?.deliveryAddress) {
      doc
        .fillColor(muted)
        .font("Helvetica")
        .fontSize(7.5)
        .text(`Address: ${invoice.customer.deliveryAddress}`, left, y, { width: contentW });
      y = doc.y + 2;
    }

    y += 8;

    // Clean Horizontal-Rule Table Header: DESCRIPTION | QTY | RATE | AMOUNT
    const colDescX = left;
    const colDescW = 166;
    const colQtyX = left + 168;
    const colQtyW = 30;
    const colRateX = left + 200;
    const colRateW = 58;
    const colAmtX = left + 260;
    const colAmtW = 64;

    drawRule(y, 1.3, dark);
    y += 7;
    doc.fillColor(dark).font("Helvetica-Bold").fontSize(8.5);
    doc.text("DESCRIPTION", colDescX, y, { width: colDescW });
    doc.text("QTY", colQtyX, y, { width: colQtyW, align: "center" });
    doc.text("RATE", colRateX, y, { width: colRateW, align: "right" });
    doc.text("AMOUNT", colAmtX, y, { width: colAmtW, align: "right" });
    y += 16;
    drawRule(y, 1.3, dark);
    y += 8;

    // Item Rows
    (invoice.items || []).forEach((item) => {
      const label = item.variantLabel ? `${item.name} (${item.variantLabel})` : item.name;
      doc.font("Helvetica").fontSize(8.5);
      const itemH = doc.heightOfString(label, { width: colDescW - 12 });
      const rowH = Math.max(18, itemH + 6);

      drawVegSymbol(colDescX, y + 1.5, 6.5);
      doc.fillColor(dark).font("Helvetica").fontSize(8.5).text(label, colDescX + 10, y, { width: colDescW - 10 });
      doc.text(String(item.quantity), colQtyX, y, { width: colQtyW, align: "center" });
      doc.text(formatInr(item.unitPrice), colRateX, y, { width: colRateW, align: "right" });
      doc.text(formatInr(item.lineTotal), colAmtX, y, { width: colAmtW, align: "right" });

      y += rowH;
    });

    y += 4;
    drawRule(y, 1.3, dark);
    y += 9;

    // Charges & Taxes Breakdown
    const p = invoice.pricing || {};
    const totalDiscount = Number(p.itemDiscountTotal || 0) + Number(p.couponDiscount || 0);
    const totalTax = Number(p.taxAmount || 0);
    const cgst = Math.round((totalTax / 2) * 100) / 100;
    const sgst = Math.round((totalTax - cgst) * 100) / 100;

    const sumRows = [
      ["Subtotal", formatInr(p.subtotal), false],
      ...(totalDiscount > 0
        ? [[`Discount${p.couponCode ? ` (${p.couponCode})` : ""}`, `- ${formatInr(totalDiscount)}`, true]]
        : []),
      [`Delivery Charges${p.deliveryDistanceKm != null ? ` (${p.deliveryDistanceKm} km)` : ""}`, formatInr(p.deliveryFee), false],
      ["Platform Fee", formatInr(p.platformFee), false],
      ["Packaging Charges", formatInr(p.packagingFee), false],
      ["Tax", formatInr(totalTax), false],
    ];

    sumRows.forEach(([label, val, isDisc]) => {
      doc.fillColor(isDisc ? green : muted).font("Helvetica").fontSize(8.5).text(label, left, y, { width: 220 });
      doc.fillColor(isDisc ? green : dark).font("Helvetica").fontSize(8.5).text(val, left + 220, y, { width: contentW - 220, align: "right" });
      y += 16;
    });

    y += 4;
    drawRule(y, 1.4, dark);
    y += 8;

    // Bold TOTAL Row (matches reference image)
    doc.fillColor(maroon).font("Helvetica-Bold").fontSize(11).text("TOTAL", left, y, { width: 140 });
    doc.fillColor(dark).font("Helvetica-Bold").fontSize(11.5).text(formatInr(p.grandTotal), left + 140, y, {
      width: contentW - 140,
      align: "right",
    });
    y += 20;
    drawRule(y, 1.4, dark);
    y += 10;

    // Payment Line
    doc
      .fillColor(muted)
      .font("Helvetica")
      .fontSize(8)
      .text(`Payment: ${invoice.paymentMethod || "-"}`, left, y, { width: 160 });
    doc
      .fillColor(invoice.paymentStatus === "PAID" ? green : dark)
      .font("Helvetica-Bold")
      .fontSize(8)
      .text(`Status: ${invoice.paymentStatus || "-"}`, left + 160, y, { width: contentW - 160, align: "right" });
    y += 18;

    // Receipt Footer
    drawRule(y, 0.7, "#a8a29e", true);
    y += 10;
    drawVegSymbol(left + 42, y + 1, 7.5);
    doc
      .fillColor(maroon)
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text("Thank you for ordering from RG Biryani King!", left + 53, y, { width: contentW - 55 });
    y = doc.y + 4;
    doc
      .fillColor(muted)
      .font("Helvetica")
      .fontSize(7)
      .text("100% Pure Vegetarian Restaurant • Computer-generated bill", left, y, {
        width: contentW,
        align: "center",
      });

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
    return {
      sent: false,
      reason: "Add your email address to receive order updates.",
    };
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
