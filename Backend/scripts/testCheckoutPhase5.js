/**
 * Automated Phase 5 Cart, Address, Coupon, Pricing, COD Order & Admin Order Test Suite
 * Runs against live local Backend (http://127.0.0.1:5055) + Local MongoDB.
 * Cleans up all temporary test records & restores inventory stock automatically.
 */
const mongoose = require("mongoose");
const assert = require("assert");
const { connectMongo } = require("../config/mongo");
const { User, Product, Cart, Address, Order, Payment, Inventory, Coupon } = require("../models/mongo");
const { generateAccessToken } = require("../utils/jwt");

const BASE = process.env.TEST_API_BASE || "http://127.0.0.1:5055";

const reqJson = async (path, opts = {}) => {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};

const run = async () => {
  const conn = await connectMongo();
  assert(conn, "Local MongoDB connection required");

  let customer = null;
  let admin = null;
  let createdOrderId = null;
  let stockSnapshot = null;
  let couponUsedBefore = 0;

  try {
    customer = await User.create({ name: "Phase5 Buyer", mobile: "9444400001", role: "customer", loginMethod: "mobile" });
    admin = await User.create({ name: "Phase5 Admin", mobile: "9444400002", role: "admin", loginMethod: "mobile" });
    const cTok = generateAccessToken(customer);
    const aTok = generateAccessToken(admin);
    const cAuth = { Authorization: `Bearer ${cTok}` };
    const aAuth = { Authorization: `Bearer ${aTok}` };

    const product = await Product.findOne({ slug: "royal-paneer-dum-biryani" }).lean();
    assert(product, "Seeded product required");
    const expectedUnit = product.discountPrice ?? product.price;

    // 1. Add item with FAKE unitPrice: 1 -> backend MUST ignore fake price!
    const addRes = await reqJson("/api/cart/items", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({ productId: product._id, quantity: 2, unitPrice: 1 }),
    });
    assert.strictEqual(addRes.status, 200);
    assert.strictEqual(addRes.data.cart.items[0].unitPrice, expectedUnit, "Backend must ignore fake frontend unitPrice!");
    console.log(`  [PASS] Cart add verified & fake frontend price rejected (₹${expectedUnit} enforced)`);

    // 2. Guest cart merge
    const mergeRes = await reqJson("/api/cart/merge", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({ items: [{ productId: product._id, quantity: 1 }] }),
    });
    assert.strictEqual(mergeRes.status, 200);
    assert.strictEqual(mergeRes.data.cart.items[0].quantity, 3);
    console.log("  [PASS] Guest cart merge verified (qty merged to 3)");

    // 3. Apply valid coupon ROYAL20
    const couponDoc = await Coupon.findOne({ code: "ROYAL20" }).lean();
    couponUsedBefore = couponDoc?.usedCount || 0;
    const coupRes = await reqJson("/api/cart/coupon", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({ code: "ROYAL20" }),
    });
    assert.strictEqual(coupRes.status, 200);
    assert(coupRes.data.cart.pricing.discountAmount > 0, "Expected positive discount");
    console.log(`  [PASS] Coupon ROYAL20 validated on backend (-₹${coupRes.data.cart.pricing.discountAmount})`);

    // 4. Reject invalid coupon
    const badCoup = await reqJson("/api/cart/coupon", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({ code: "FAKECOUPON99" }),
    });
    assert.strictEqual(badCoup.status, 400);
    console.log("  [PASS] Invalid coupon rejected (400)");

    // 5. Address create + edit
    const addrAdd = await reqJson("/api/profile/addresses", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({
        label: "Home",
        recipientName: "Phase5 Buyer",
        phone: "9444400001",
        houseFlat: "Flat 5B",
        streetArea: "Civil Lines",
        city: "Raipur",
        pincode: "492001",
        latitude: 21.2428,
        longitude: 81.6512,
      }),
    });
    assert.strictEqual(addrAdd.status, 201);
    const addrId = addrAdd.data.address._id;
    const addrEdit = await reqJson(`/api/profile/addresses/${addrId}`, {
      method: "PATCH",
      headers: cAuth,
      body: JSON.stringify({ label: "Work", landmark: "Near Royal Plaza" }),
    });
    assert.strictEqual(addrEdit.status, 200);
    assert.strictEqual(addrEdit.data.address.label, "Work");
    console.log("  [PASS] Address create & edit verified");

    // 6. Checkout quote & auto outlet routing
    const quoteRes = await reqJson("/api/orders/quote", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({ addressId: addrId }),
    });
    assert.strictEqual(quoteRes.status, 200);
    assert.strictEqual(quoteRes.data.quote.routedOutlet.area, "Civil Lines");
    assert.strictEqual(quoteRes.data.quote.pricing.isFreeDelivery, true);
    console.log("  [PASS] Checkout quote, auto-routing (Civil Lines) & free delivery verified");

    // Snapshot inventory before order
    stockSnapshot = await Inventory.findOne({
      outletId: quoteRes.data.quote.routedOutlet.id,
      productId: product._id,
    }).lean();

    // 7. Place real COD order (decrements stock, clears cart!)
    const orderRes = await reqJson("/api/orders", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({
        addressId: addrId,
        paymentMethod: "COD",
        contactPhone: "9444400001",
        idempotencyKey: "phase5-test-idem-key",
      }),
    });
    assert.strictEqual(orderRes.status, 201);
    createdOrderId = orderRes.data.order._id;
    assert(orderRes.data.order.orderNumber.startsWith("RGBK-"));
    console.log(`  [PASS] COD Order created (${orderRes.data.order.orderNumber}) & cart cleared`);

    // Verify cart is cleared
    const afterCart = await Cart.findOne({ userId: customer._id }).lean();
    assert.strictEqual(afterCart.items.length, 0, "Cart must be cleared after COD order");

    // Verify inventory decremented by 3
    if (stockSnapshot) {
      const afterInv = await Inventory.findById(stockSnapshot._id).lean();
      assert.strictEqual(afterInv.stockQty, stockSnapshot.stockQty - 3, "Stock must decrement atomically");
      console.log("  [PASS] Atomic inventory decrement verified");
    }

    // 8. Razorpay unconfigured honesty check (never fakes payment success!)
    await reqJson("/api/cart/items", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({ productId: product._id, quantity: 1 }),
    });
    const rzpAttempt = await reqJson("/api/orders", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({ addressId: addrId, paymentMethod: "RAZORPAY", contactPhone: "9444400001" }),
    });
    assert([503, 201].includes(rzpAttempt.status), "Expected honest 503 when Razorpay keys missing or 201 when configured");
    if (rzpAttempt.status === 503) {
      console.log("  [PASS] Razorpay unconfigured check returned honest 503 (no fake success)");
    }

    // 9. Admin order list & status update
    const adminList = await reqJson("/api/orders/admin/all", { headers: aAuth });
    assert.strictEqual(adminList.status, 200);
    assert(adminList.data.orders.some((o) => String(o._id) === String(createdOrderId)));
    const statusUpd = await reqJson(`/api/orders/admin/${createdOrderId}/status`, {
      method: "PATCH",
      headers: aAuth,
      body: JSON.stringify({ status: "ORDER_ACCEPTED", note: "Kitchen started" }),
    });
    assert.strictEqual(statusUpd.status, 200);
    assert.strictEqual(statusUpd.data.order.status, "ORDER_ACCEPTED");
    console.log("  [PASS] Admin order listing & status update verified");

    console.log("\nALL PHASE 5 CART, CHECKOUT & ORDER TESTS PASSED!");
  } finally {
    if (stockSnapshot) {
      await Inventory.updateOne({ _id: stockSnapshot._id }, { $set: { stockQty: stockSnapshot.stockQty } });
    }
    await Coupon.updateOne({ code: "ROYAL20" }, { $set: { usedCount: couponUsedBefore } });
    if (createdOrderId) {
      await Order.deleteOne({ _id: createdOrderId });
      await Payment.deleteMany({ orderId: createdOrderId });
    }
    if (customer) {
      await Cart.deleteMany({ userId: customer._id });
      await Address.deleteMany({ userId: customer._id });
      await User.deleteOne({ _id: customer._id });
    }
    if (admin) await User.deleteOne({ _id: admin._id });
    await mongoose.disconnect();
  }
};

run().catch(async (err) => {
  console.error("PHASE 5 TEST FAILED:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
