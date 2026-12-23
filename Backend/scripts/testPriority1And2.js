require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const axios = require("axios");
const mongoose = require("mongoose");
const assert = require("assert");
const { connectMongo } = require("../config/mongo");
const {
  User,
  Address,
  Cart,
  Order,
  Payment,
  Product,
  Outlet,
  Inventory,
  Coupon,
  FranchiseEnquiry,
} = require("../models/mongo");
const { generateToken } = require("../utils/jwt");
const { calculateCartPricing } = require("../services/checkoutService");

const API = "http://127.0.0.1:5055";

async function run() {
  await connectMongo();
  await Order.syncIndexes();

  const tag = `p12_${Date.now()}`;
  const createdOrderIds = [];
  let testUser = null;
  let testAddr = null;
  let testCart = null;
  let testCoupon = null;
  let invBefore = null;
  let invTarget = null;
  const createdEnquiryIds = [];

  try {
    console.log("=== 1. VERIFY ORDER UNIQUE SPARSE IDEMPOTENCY INDEX ===");
    const indexes = await Order.collection.indexes();
    const idemIdx = indexes.find((i) => i.name === "idempotencyKey_1");
    assert(idemIdx && idemIdx.unique === true, "idempotencyKey unique index missing");
    console.log("PASS: idempotencyKey_1 unique index active");

    console.log("=== 2. VERIFY FLAT TAX ₹2 & PACKAGING FEE ₹5 ===");
    const outlet = await Outlet.findOne({ isActive: true, isOpen: true }).lean();
    const product = await Product.findOne({ isAvailable: true }).lean();
    assert(outlet && product, "Need at least 1 active outlet & product");

    const pricingRes = await calculateCartPricing({
      rawItems: [{ productId: product._id, quantity: 1 }],
      outlet: { ...outlet, distanceKm: 2 },
    });
    assert.strictEqual(pricingRes.pricing.taxAmount, 2, `Expected tax ₹2, got ${pricingRes.pricing.taxAmount}`);
    assert.strictEqual(pricingRes.pricing.packagingFee, 5, `Expected packaging ₹5, got ${pricingRes.pricing.packagingFee}`);
    const expectedGrand =
      pricingRes.pricing.subtotal +
      pricingRes.pricing.packagingFee +
      pricingRes.pricing.deliveryFee +
      pricingRes.pricing.taxAmount -
      pricingRes.pricing.discountAmount;
    assert.strictEqual(pricingRes.pricing.grandTotal, expectedGrand, "Grand total mismatch");
    console.log(
      `PASS: subtotal=₹${pricingRes.pricing.subtotal}, packaging=₹${pricingRes.pricing.packagingFee}, tax=₹${pricingRes.pricing.taxAmount}, delivery=₹${pricingRes.pricing.deliveryFee}, grandTotal=₹${pricingRes.pricing.grandTotal}`
    );

    // Prepare isolated test user, address & cart
    testUser = await User.create({
      name: "Temp P12 Tester",
      mobile: `9${String(Date.now()).slice(-9)}`,
      email: `${tag}@example.com`,
      role: "customer",
      isActive: true,
    });
    const token = generateToken(testUser);
    const authHeaders = { Authorization: `Bearer ${token}` };

    testAddr = await Address.create({
      userId: testUser._id,
      label: "Home",
      recipientName: "Temp P12 Tester",
      phone: testUser.mobile,
      houseFlat: "101",
      streetArea: "Test Enclave",
      city: "Raipur",
      state: "Chhattisgarh",
      pincode: "492001",
      location: { type: "Point", coordinates: outlet.location.coordinates },
    });

    // Save initial inventory to restore cleanly after test
    invTarget = await Inventory.findOne({ outletId: outlet._id, productId: product._id }).lean();
    invBefore = invTarget ? invTarget.stockQty : null;

    const unitPrice = product.discountPrice ?? product.price;
    testCart = await Cart.create({
      userId: testUser._id,
      items: [{ productId: product._id, quantity: 1, unitPrice }],
    });

    console.log("=== 3. TEST COD CHECKOUT + PERSISTED packagingFee & taxAmount ===");
    const codKey = `cod_${tag}`;
    const codRes = await axios.post(
      `${API}/api/orders`,
      {
        addressId: String(testAddr._id),
        paymentMethod: "COD",
        contactPhone: testUser.mobile,
        idempotencyKey: codKey,
      },
      { headers: authHeaders }
    );
    assert.strictEqual(codRes.status, 201);
    const codOrder = codRes.data.order;
    createdOrderIds.push(codOrder._id);
    assert.strictEqual(codOrder.pricing.taxAmount, 2, "COD order taxAmount != 2");
    assert.strictEqual(codOrder.pricing.packagingFee, 5, "COD order packagingFee != 5");
    assert.strictEqual(
      codOrder.pricing.grandTotal,
      codOrder.pricing.subtotal +
        codOrder.pricing.packagingFee +
        codOrder.pricing.taxAmount +
        codOrder.pricing.deliveryFee -
        codOrder.pricing.discountAmount
    );
    console.log(`PASS: COD Order ${codOrder.orderNumber} saved with tax=₹${codOrder.pricing.taxAmount}, packaging=₹${codOrder.pricing.packagingFee}, total=₹${codOrder.pricing.grandTotal}`);

    console.log("=== 4. TEST ATOMIC DUPLICATE ORDER PREVENTION ===");
    const dupRes = await axios.post(
      `${API}/api/orders`,
      {
        addressId: String(testAddr._id),
        paymentMethod: "COD",
        contactPhone: testUser.mobile,
        idempotencyKey: codKey,
      },
      { headers: authHeaders }
    );
    assert.strictEqual(dupRes.data.duplicatePrevented, true, "Expected duplicatePrevented: true");
    assert.strictEqual(dupRes.data.order.orderNumber, codOrder.orderNumber, "Returned different orderNumber");
    const dupCount = await Order.countDocuments({ userId: testUser._id });
    assert.strictEqual(dupCount, 1, `Expected 1 order, found ${dupCount}`);
    console.log(`PASS: Duplicate COD blocked atomically (${codOrder.orderNumber})`);

    console.log("=== 5. TEST RAZORPAY TEST MODE ORDER CREATION ===");
    await Cart.updateOne(
      { _id: testCart._id },
      { $set: { items: [{ productId: product._id, quantity: 1, unitPrice }] } }
    );
    const rzpKey = `rzp_${tag}`;
    const rzpRes = await axios.post(
      `${API}/api/orders`,
      {
        addressId: String(testAddr._id),
        paymentMethod: "RAZORPAY",
        contactPhone: testUser.mobile,
        idempotencyKey: rzpKey,
      },
      { headers: authHeaders }
    );
    const rzpOrder = rzpRes.data.order;
    createdOrderIds.push(rzpOrder._id);
    assert(rzpRes.data.razorpay?.orderId?.startsWith("order_"), "Missing Razorpay Test Mode orderId");
    assert.strictEqual(rzpOrder.pricing.packagingFee, 5, "Razorpay order packagingFee != 5");
    assert.strictEqual(rzpOrder.pricing.taxAmount, 2, "Razorpay order taxAmount != 2");
    const rzpPayDoc = await Payment.findOne({ orderId: rzpOrder._id }).lean();
    assert.strictEqual(rzpPayDoc.razorpayOrderId, rzpRes.data.razorpay.orderId);
    console.log(`PASS: Razorpay Test Mode order created (${rzpRes.data.razorpay.orderId}) for ${rzpOrder.orderNumber}`);

    console.log("=== 6. TEST FAILED RAZORPAY ROLLBACK (IN-PROCESS) ===");
    testCoupon = await Coupon.create({
      code: `ROLLBACK${String(Date.now()).slice(-4)}`,
      title: "Temp Rollback Test",
      discountType: "FIXED",
      discountValue: 10,
      minCartValue: 1,
      expiresAt: new Date(Date.now() + 86400000),
      usedCount: 0,
      isActive: true,
    });
    const invBeforeRb = invTarget
      ? (await Inventory.findById(invTarget._id).lean()).stockQty
      : null;

    const origPost = axios.post;
    axios.post = async (url, ...rest) => {
      if (String(url).includes("api.razorpay.com/v1/orders")) {
        throw new Error("Simulated Razorpay gateway outage");
      }
      return origPost(url, ...rest);
    };

    const { createOrder } = require("../controllers/orderController");
    let rbStatus = 200;
    let rbError = null;
    await Cart.updateOne(
      { _id: testCart._id },
      { $set: { items: [{ productId: product._id, quantity: 1, unitPrice }], couponCode: testCoupon.code } }
    );
    await createOrder(
      {
        user: { id: String(testUser._id), name: testUser.name, mobile: testUser.mobile },
        body: {
          addressId: String(testAddr._id),
          paymentMethod: "RAZORPAY",
          couponCode: testCoupon.code,
          contactPhone: testUser.mobile,
          idempotencyKey: `rb_${tag}`,
        },
      },
      {
        status(code) {
          rbStatus = code;
          return this;
        },
        json() {
          return this;
        },
      },
      (err) => {
        rbError = err;
      }
    );
    axios.post = origPost;

    assert(rbError && rbError.message.includes("Simulated Razorpay gateway outage"), "Expected rollback error");
    const invAfterRb = invTarget
      ? (await Inventory.findById(invTarget._id).lean()).stockQty
      : null;
    const couponAfterRb = await Coupon.findById(testCoupon._id).lean();
    const leakedOrder = await Order.findOne({ idempotencyKey: `${testUser._id}:rb_${tag}` }).lean();
    assert.strictEqual(invAfterRb, invBeforeRb, `Inventory not restored: ${invBeforeRb} -> ${invAfterRb}`);
    assert.strictEqual(couponAfterRb.usedCount, 0, `Coupon usedCount not restored: ${couponAfterRb.usedCount}`);
    assert.strictEqual(leakedOrder, null, "Incomplete order was not rolled back!");
    console.log("PASS: Failed Razorpay order rolled back inventory, coupon usedCount & incomplete order");

    console.log("=== 7. TEST FRANCHISE ENQUIRY VALIDATION, SANITIZATION & RATE LIMIT ===");
    const badRes = await axios
      .post(`${API}/api/franchise/enquiries`, {
        fullName: "A",
        mobile: "12345",
        city: "Raipur",
        state: "CG",
        availableInvestment: "200000",
      })
      .catch((e) => e.response);
    assert.strictEqual(badRes.status, 400, `Expected 400 for invalid mobile, got ${badRes.status}`);

    const sanRes = await axios.post(`${API}/api/franchise/enquiries`, {
      fullName: "<b>Temp Tester</b>",
      mobile: "9876543210",
      email: "temp_p12@example.com",
      city: "Raipur",
      state: "Chhattisgarh",
      availableInvestment: "200000",
      requirements: "<script>alert(1)</script>Interested",
    });
    assert.strictEqual(sanRes.status, 201);
    createdEnquiryIds.push(sanRes.data.enquiry._id);
    assert(!sanRes.data.enquiry.fullName.includes("<"), "HTML brackets were not sanitized");
    assert(!sanRes.data.enquiry.requirements.includes("<"), "Requirements HTML brackets were not sanitized");
    console.log("PASS: Franchise enquiry validation & HTML sanitization working");

    let hit429 = false;
    for (let i = 0; i < 6; i++) {
      const r = await axios
        .post(`${API}/api/franchise/enquiries`, {
          fullName: "Rate Limit Test",
          mobile: "invalid",
          city: "Raipur",
          state: "CG",
          availableInvestment: "200000",
        })
        .catch((e) => e.response);
      if (r.status === 429) {
        hit429 = true;
        break;
      }
    }
    assert(hit429, "Expected 429 from franchiseLimiter");
    console.log("PASS: Franchise enquiry dedicated rate limiter returned 429");

    console.log("\nALL PRIORITY 1 & 2 TESTS PASSED!");
  } finally {
    // Cleanup ONLY temp records created by this script
    if (testUser?._id) {
      const leftover = await Order.find({ userId: testUser._id }).select("_id").lean();
      const allIds = [...createdOrderIds, ...leftover.map((o) => o._id)];
      if (allIds.length) {
        await Payment.deleteMany({ orderId: { $in: allIds } });
        await Order.deleteMany({ _id: { $in: allIds } });
      }
    }
    if (invTarget && invBefore != null) {
      await Inventory.updateOne({ _id: invTarget._id }, { $set: { stockQty: invBefore } });
    }
    if (testCoupon?._id) await Coupon.deleteOne({ _id: testCoupon._id });
    if (testCart?._id) await Cart.deleteOne({ _id: testCart._id });
    if (testAddr?._id) await Address.deleteOne({ _id: testAddr._id });
    if (testUser?._id) await User.deleteOne({ _id: testUser._id });
    if (createdEnquiryIds.length) {
      await FranchiseEnquiry.deleteMany({ _id: { $in: createdEnquiryIds } });
    }
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error("TEST FAILED:", err.response?.data || err.message || err);
  process.exit(1);
});
