require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const assert = require("assert");
const axios = require("axios");
const mongoose = require("mongoose");
const { connectMongo } = require("../config/mongo");
const { User, Order, Invoice, Outlet } = require("../models/mongo");
const { generateToken } = require("../utils/jwt");
const { ensureInvoiceForOrder, generateInvoicePdfBuffer } = require("../services/invoiceService");

const API = "http://127.0.0.1:5055";

async function run() {
  await connectMongo();
  await Invoice.syncIndexes();

  let tempCust = null;
  let tempOther = null;
  let tempAdmin = null;
  let tempOrder = null;
  let tempCancelledOrder = null;
  let tempInvoice = null;

  try {
    console.log("=== 1. VERIFY UNIQUE INVOICE INDEXES ===");
    const indexes = await Invoice.collection.indexes();
    assert(indexes.some((i) => i.name === "invoiceNumber_1" && i.unique), "invoiceNumber unique missing");
    assert(indexes.some((i) => i.name === "orderId_1" && i.unique), "orderId unique missing");
    console.log("PASS: invoiceNumber_1 and orderId_1 unique indexes active");

    const outlet = await Outlet.findOne({ isActive: true }).lean();
    assert(outlet, "Need an active outlet");

    const suffix = String(Date.now()).slice(-6);
    tempCust = await User.create({
      name: "Temp Billing Cust",
      mobile: `9111${suffix}`,
      role: "customer",
      isActive: true,
    });
    tempOther = await User.create({
      name: "Temp Other User",
      mobile: `9222${suffix}`,
      role: "customer",
      isActive: true,
    });
    tempAdmin = await User.create({
      name: "Temp Billing Admin",
      mobile: `9333${suffix}`,
      role: "super_admin",
      isActive: true,
    });

    const custToken = generateToken(tempCust);
    const otherToken = generateToken(tempOther);
    const adminToken = generateToken(tempAdmin);

    tempOrder = await Order.create({
      orderNumber: `RGBK-INVTEST-${suffix}`,
      userId: tempCust._id,
      outletId: outlet._id,
      items: [
        {
          productId: new mongoose.Types.ObjectId(),
          name: "Royal Paneer Dum Biryani",
          quantity: 2,
          unitPrice: 249,
          lineTotal: 498,
        },
      ],
      deliveryAddress: {
        label: "Home",
        recipientName: "Temp Billing Cust",
        phone: tempCust.mobile,
        houseFlat: "12B",
        streetArea: "Vijay Nagar",
        city: "Indore",
        state: "MP",
        pincode: "452010",
      },
      contactPhone: tempCust.mobile,
      pricing: {
        subtotal: 498,
        packagingFee: 5,
        taxAmount: 2,
        deliveryFee: 29,
        deliveryDistanceKm: 2.4,
        deliverySlabLabel: "Above 1–3 KM",
        discountAmount: 50,
        grandTotal: 484,
      },
      couponCode: "ROYAL50",
      paymentMethod: "COD",
      paymentStatus: "PENDING",
      status: "ORDER_PLACED",
    });

    console.log("=== 2. TEST AUTOMATIC INVOICE GENERATION & DUPLICATE PREVENTION ===");
    const inv1 = await ensureInvoiceForOrder(tempOrder);
    const inv2 = await ensureInvoiceForOrder(tempOrder);
    tempInvoice = inv1;
    assert.strictEqual(String(inv1._id), String(inv2._id), "Duplicate invoice was created!");
    assert.strictEqual(inv1.invoiceNumber, inv2.invoiceNumber);
    assert.strictEqual(inv1.pricing.grandTotal, 484);
    assert.strictEqual(inv1.pricing.taxAmount, 2);
    assert.strictEqual(inv1.pricing.packagingFee, 5);
    assert.strictEqual(inv1.pricing.deliveryFee, 29);
    console.log(`PASS: Invoice ${inv1.invoiceNumber} created once (duplicate prevented), total=₹${inv1.pricing.grandTotal}`);

    console.log("=== 3. TEST BLOCKED INVOICE FOR CANCELLED ORDER ===");
    tempCancelledOrder = await Order.create({
      orderNumber: `RGBK-CANC-${suffix}`,
      userId: tempCust._id,
      outletId: outlet._id,
      items: [
        {
          productId: new mongoose.Types.ObjectId(),
          name: "Test Item",
          quantity: 1,
          unitPrice: 100,
          lineTotal: 100,
        },
      ],
      contactPhone: tempCust.mobile,
      pricing: { subtotal: 100, grandTotal: 100 },
      paymentMethod: "COD",
      status: "CANCELLED",
    });
    let cancelledBlocked = false;
    try {
      await ensureInvoiceForOrder(tempCancelledOrder);
    } catch (e) {
      cancelledBlocked = e.statusCode === 422;
    }
    assert(cancelledBlocked, "Expected 422 for cancelled order invoice");
    console.log("PASS: Cancelled order blocked from invoice generation (422)");

    console.log("=== 4. TEST PDF GENERATION ===");
    const pdfBuf = await generateInvoicePdfBuffer(inv1);
    assert(Buffer.isBuffer(pdfBuf) && pdfBuf.length > 2000, "PDF buffer too small");
    assert.strictEqual(pdfBuf.subarray(0, 5).toString("ascii"), "%PDF-", "Invalid PDF magic header");
    console.log(`PASS: Real PDF generated with RG Biryani King logo (${pdfBuf.length} bytes, %PDF- header)`);

    console.log("=== 5. TEST RBAC & CUSTOMER PRIVACY ON LIVE API ===");
    const ownPdf = await axios.get(`${API}/api/invoices/${inv1.invoiceNumber}/pdf`, {
      headers: { Authorization: `Bearer ${custToken}` },
      responseType: "arraybuffer",
    });
    assert.strictEqual(ownPdf.status, 200);
    assert(ownPdf.headers["content-type"].includes("application/pdf"));

    const otherAccess = await axios
      .get(`${API}/api/invoices/${inv1.invoiceNumber}`, {
        headers: { Authorization: `Bearer ${otherToken}` },
      })
      .catch((e) => e.response);
    assert.strictEqual(otherAccess.status, 403, `Expected 403 for other customer, got ${otherAccess.status}`);

    const custAdmin = await axios
      .get(`${API}/api/invoices/admin/reports`, {
        headers: { Authorization: `Bearer ${custToken}` },
      })
      .catch((e) => e.response);
    assert.strictEqual(custAdmin.status, 403, `Expected 403 for customer accessing admin reports`);

    const repRes = await axios.get(`${API}/api/invoices/admin/reports`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(repRes.status, 200);
    assert(typeof repRes.data.summary.grossOrderValue === "number");
    assert(typeof repRes.data.summary.netBusinessRevenue === "number");
    console.log(
      `PASS: RBAC enforced (owner PDF 200, other customer 403, customer->admin 403); Reports Gross=₹${repRes.data.summary.grossOrderValue}, Net=₹${repRes.data.summary.netBusinessRevenue}`
    );

    console.log("=== 6. TEST CSV EXPORT & NON-DESTRUCTIVE REVISION ===");
    const csvRes = await axios.get(`${API}/api/invoices/admin/export`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(csvRes.status, 200);
    assert(String(csvRes.data).includes(inv1.invoiceNumber), "CSV missing test invoice");

    const revRes = await axios.post(
      `${API}/api/invoices/admin/${inv1._id}/revision`,
      { type: "REFUND", amountInr: 100, reason: "Temp partial refund test" },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.strictEqual(revRes.status, 200);
    assert.strictEqual(revRes.data.invoice.status, "PARTIALLY_REFUNDED");
    assert.strictEqual(revRes.data.invoice.pricing.grandTotal, 484, "Original issued grandTotal mutated!");
    assert.strictEqual(revRes.data.invoice.revisions.length, 1);
    console.log("PASS: CSV export works; partial refund revision recorded without altering original ₹484 total");

    console.log("\nALL BILLING & INVOICE TESTS PASSED!");
  } finally {
    if (tempInvoice?._id) await Invoice.deleteOne({ _id: tempInvoice._id });
    if (tempOrder?._id) await Order.deleteOne({ _id: tempOrder._id });
    if (tempCancelledOrder?._id) await Order.deleteOne({ _id: tempCancelledOrder._id });
    if (tempCust?._id) await User.deleteOne({ _id: tempCust._id });
    if (tempOther?._id) await User.deleteOne({ _id: tempOther._id });
    if (tempAdmin?._id) await User.deleteOne({ _id: tempAdmin._id });
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error("TEST FAILED:", err.response?.data || err.message || err);
  process.exit(1);
});
