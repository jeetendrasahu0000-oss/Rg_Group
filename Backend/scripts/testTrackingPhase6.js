/**
 * Automated Phase 6 End-to-End Live Order Tracking & Delivery Partner Test Suite
 * Runs against live local Backend (http://127.0.0.1:5055) + Local MongoDB.
 * Cleans up all temporary test records & restores inventory automatically.
 */
const mongoose = require("mongoose");
const assert = require("assert");
const { connectMongo } = require("../config/mongo");
const {
  User,
  Product,
  Cart,
  Address,
  Order,
  Payment,
  Inventory,
  DeliveryPartner,
  DeliveryAssignment,
  RiderLocation,
  Notification,
} = require("../models/mongo");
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

  const users = [];
  let orderId = null;
  let stockSnapshot = null;

  try {
    const customer = await User.create({ name: "P6 Customer", mobile: "9333300001", role: "customer", loginMethod: "mobile" });
    const otherCustomer = await User.create({ name: "P6 Intruder", mobile: "9333300002", role: "customer", loginMethod: "mobile" });
    const admin = await User.create({ name: "P6 Admin", mobile: "9333300003", role: "admin", loginMethod: "mobile" });
    const riderUser = await User.create({ name: "P6 Rider", mobile: "9333300004", role: "delivery_partner", loginMethod: "mobile" });
    users.push(customer, otherCustomer, admin, riderUser);

    const cAuth = { Authorization: `Bearer ${generateAccessToken(customer)}` };
    const oAuth = { Authorization: `Bearer ${generateAccessToken(otherCustomer)}` };
    const aAuth = { Authorization: `Bearer ${generateAccessToken(admin)}` };
    const rAuth = { Authorization: `Bearer ${generateAccessToken(riderUser)}` };

    // 1. Customer places COD order
    const product = await Product.findOne({ slug: "royal-paneer-dum-biryani" }).lean();
    await reqJson("/api/cart/items", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({ productId: product._id, quantity: 1 }),
    });
    const addrRes = await reqJson("/api/profile/addresses", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({
        label: "Home",
        recipientName: "P6 Customer",
        phone: "9333300001",
        houseFlat: "10",
        streetArea: "Civil Lines",
        city: "Raipur",
        pincode: "492001",
        latitude: 21.2428,
        longitude: 81.6512,
      }),
    });

    const quote = await reqJson("/api/orders/quote", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({ addressId: addrRes.data.address._id }),
    });
    stockSnapshot = await Inventory.findOne({
      outletId: quote.data.quote.routedOutlet.id,
      productId: product._id,
    }).lean();

    const orderRes = await reqJson("/api/orders", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({ addressId: addrRes.data.address._id, paymentMethod: "COD", contactPhone: "9333300001" }),
    });
    assert.strictEqual(orderRes.status, 201);
    orderId = orderRes.data.order._id;
    console.log(`  [PASS] 1. Customer placed order #${orderRes.data.order.orderNumber}`);

    // 2. Admin confirms order -> FOOD_READY
    await reqJson(`/api/orders/admin/${orderId}/status`, {
      method: "PATCH",
      headers: aAuth,
      body: JSON.stringify({ status: "ORDER_ACCEPTED" }),
    });
    await reqJson(`/api/orders/admin/${orderId}/status`, {
      method: "PATCH",
      headers: aAuth,
      body: JSON.stringify({ status: "FOOD_READY" }),
    });
    console.log("  [PASS] 2. Admin confirmed order & marked FOOD_READY");

    // 3. Unauthorized customer blocked (403)
    const unauthTrack = await reqJson(`/api/delivery/orders/${orderId}/tracking`, { headers: oAuth });
    assert.strictEqual(unauthTrack.status, 403, "Intruder MUST be blocked with 403");
    console.log("  [PASS] 3. Unauthorized customer blocked from tracking (403)");

    // 4. Rider goes online & receives assignment
    const onRes = await reqJson("/api/delivery/availability", {
      method: "PATCH",
      headers: rAuth,
      body: JSON.stringify({ isOnline: true }),
    });
    assert.strictEqual(onRes.status, 200);

    const assignRes = await reqJson("/api/delivery/admin/assign", {
      method: "POST",
      headers: aAuth,
      body: JSON.stringify({
        orderId,
        deliveryPartnerId: onRes.data.partner._id,
        distanceKm: 3,
      }),
    });
    assert.strictEqual(assignRes.status, 201);
    const assignmentId = assignRes.data.assignment._id;
    console.log("  [PASS] 4. Rider online & assignment dispatched");

    // 5. Rider accepts assignment
    const accRes = await reqJson(`/api/delivery/assignments/${assignmentId}/respond`, {
      method: "POST",
      headers: rAuth,
      body: JSON.stringify({ action: "ACCEPT" }),
    });
    assert.strictEqual(accRes.status, 200);
    assert.strictEqual(accRes.data.order.status, "RIDER_ASSIGNED");
    console.log("  [PASS] 5. Rider accepted assignment atomically (RIDER_ASSIGNED)");

    // 6. Rider updates pickup -> on the way
    const pickRes = await reqJson(`/api/delivery/orders/${orderId}/status`, {
      method: "PATCH",
      headers: rAuth,
      body: JSON.stringify({ status: "RIDER_PICKED_UP" }),
    });
    assert.strictEqual(pickRes.status, 200);
    const wayRes = await reqJson(`/api/delivery/orders/${orderId}/status`, {
      method: "PATCH",
      headers: rAuth,
      body: JSON.stringify({ status: "ON_THE_WAY" }),
    });
    assert.strictEqual(wayRes.status, 200);
    console.log("  [PASS] 6. Pickup & ON_THE_WAY transitions verified");

    // 7. Rider shares real GPS coordinates -> Customer sees latest location
    const gpsRes = await reqJson(`/api/delivery/orders/${orderId}/location`, {
      method: "POST",
      headers: rAuth,
      body: JSON.stringify({ latitude: 21.2455, longitude: 81.6531, speedKmh: 24 }),
    });
    assert.strictEqual(gpsRes.status, 200);

    const trackView = await reqJson(`/api/delivery/orders/${orderId}/tracking`, { headers: cAuth });
    assert.strictEqual(trackView.status, 200);
    assert.strictEqual(trackView.data.tracking.latestLocation.latitude, 21.2455);
    assert(trackView.data.tracking.rider?.name === "P6 Rider");
    console.log("  [PASS] 7. Customer sees live GPS coordinates & assigned rider info");

    // 8. Rider marks DELIVERED -> earnings updated, COD paid, GPS blocked after delivery
    const delivRes = await reqJson(`/api/delivery/orders/${orderId}/status`, {
      method: "PATCH",
      headers: rAuth,
      body: JSON.stringify({ status: "DELIVERED" }),
    });
    assert.strictEqual(delivRes.status, 200);
    assert.strictEqual(delivRes.data.order.paymentStatus, "PAID");

    const postGps = await reqJson(`/api/delivery/orders/${orderId}/location`, {
      method: "POST",
      headers: rAuth,
      body: JSON.stringify({ latitude: 21.246, longitude: 81.654 }),
    });
    assert.strictEqual(postGps.status, 400, "GPS must stop after DELIVERED");

    const riderMe = await reqJson("/api/delivery/me", { headers: rAuth });
    assert(riderMe.data.stats.totalDeliveries >= 1 && riderMe.data.stats.totalEarnings >= 40);
    console.log(`  [PASS] 8. Order DELIVERED, COD PAID, GPS stopped & earnings updated (₹${riderMe.data.stats.totalEarnings})`);

    // 9. Customer notification history persisted
    const notifs = await reqJson("/api/delivery/notifications", { headers: cAuth });
    assert(notifs.data.notifications.some((n) => n.type === "DELIVERED"));
    console.log(`  [PASS] 9. Customer notification history verified (${notifs.data.notifications.length} alerts)`);

    console.log("\nALL PHASE 6 LIVE TRACKING & DELIVERY PARTNER TESTS PASSED!");
  } finally {
    if (stockSnapshot) {
      await Inventory.updateOne({ _id: stockSnapshot._id }, { $set: { stockQty: stockSnapshot.stockQty } });
    }
    if (orderId) {
      await Order.deleteOne({ _id: orderId });
      await Payment.deleteMany({ orderId });
      await DeliveryAssignment.deleteMany({ orderId });
      await RiderLocation.deleteMany({ orderId });
      await Notification.deleteMany({ orderId });
    }
    const uIds = users.map((u) => u._id);
    await DeliveryPartner.deleteMany({ userId: { $in: uIds } });
    await Cart.deleteMany({ userId: { $in: uIds } });
    await Address.deleteMany({ userId: { $in: uIds } });
    await Notification.deleteMany({ userId: { $in: uIds } });
    await User.deleteMany({ _id: { $in: uIds } });
    await mongoose.disconnect();
  }
};

run().catch(async (err) => {
  console.error("PHASE 6 TEST FAILED:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
