require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const assert = require("assert");
const axios = require("axios");
const mongoose = require("mongoose");
const { connectMongo } = require("../config/mongo");
const {
  User,
  Order,
  Outlet,
  Notification,
  CustomerPushSubscription,
  CustomerNotificationPref,
} = require("../models/mongo");
const { generateToken } = require("../utils/jwt");
const { sendCustomerOrderPush } = require("../services/pushService");

const API = "http://127.0.0.1:5055";

async function run() {
  await connectMongo();
  let cA = null, cB = null, adm = null, tempOrder = null;
  const subIds = [];

  try {
    const suf = String(Date.now()).slice(-6);
    cA = await User.create({ name: "Tmp Dual Cust A", mobile: `9711${suf}`, role: "customer", isActive: true });
    cB = await User.create({ name: "Tmp Dual Cust B", mobile: `9712${suf}`, role: "customer", isActive: true });
    adm = await User.create({ name: "Tmp Dual Admin", mobile: `9713${suf}`, role: "admin", isActive: true });

    const hA = { Authorization: `Bearer ${generateToken(cA)}` };
    const hB = { Authorization: `Bearer ${generateToken(cB)}` };
    const hAdm = { Authorization: `Bearer ${generateToken(adm)}` };

    // 1. Health reports 37 models
    const h = await axios.get(`${API}/api/health`);
    assert.strictEqual(h.data.databases.mongodb.modelsRegistered, 37);
    console.log("PASS: /api/health reports 37 Mongoose models registered");

    // 2. Role isolation: customers cannot access Admin Push
    const cAdminPush = await axios.get(`${API}/api/push/public-key`, { headers: hA }).catch((e) => e.response);
    assert.strictEqual(cAdminPush.status, 403);
    console.log("PASS: Customer blocked from Admin Push API (403)");

    // 3. Default marketing consent MUST be false
    const prefRes = await axios.get(`${API}/api/customer-push/preferences`, { headers: hA });
    assert.strictEqual(prefRes.data.preferences.marketingOptIn, false, "marketingOptIn must default to false!");
    assert.strictEqual(prefRes.data.preferences.orderUpdatesPush, true);
    await axios.patch(`${API}/api/customer-push/preferences`, { marketingOptIn: true, soundEnabled: false }, { headers: hA });
    const prefAfter = await axios.get(`${API}/api/customer-push/preferences`, { headers: hA });
    assert.strictEqual(prefAfter.data.preferences.marketingOptIn, true);
    assert.strictEqual(prefAfter.data.preferences.soundEnabled, false);
    console.log("PASS: Marketing consent defaults false & updates independently");

    // 4. Multi-device subscribe + hijack protection
    const keys = { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" };
    const ep1 = `https://example.invalid/cust/${suf}_1`;
    const ep2 = `https://example.invalid/cust/${suf}_2`;
    const s1 = await axios.post(`${API}/api/customer-push/subscribe`, { deviceLabel: "Phone", subscription: { endpoint: ep1, keys } }, { headers: hA });
    const s2 = await axios.post(`${API}/api/customer-push/subscribe`, { deviceLabel: "Laptop", subscription: { endpoint: ep2, keys } }, { headers: hA });
    subIds.push(s1.data.device._id, s2.data.device._id);
    const listA = await axios.get(`${API}/api/customer-push/devices`, { headers: hA });
    assert.strictEqual(listA.data.devices.length, 2);

    // Hijack attempt by Customer B on Customer A's endpoint -> 403!
    const hijack = await axios.post(`${API}/api/customer-push/subscribe`, { deviceLabel: "Evil", subscription: { endpoint: ep1, keys } }, { headers: hB }).catch((e) => e.response);
    assert.strictEqual(hijack.status, 403, "Expected 403 on endpoint hijack attempt");
    console.log("PASS: Multi-device customer subscriptions saved & endpoint hijack blocked (403)");

    // 5. Deduplicated order status notification trigger + ownership isolation
    const outlet = await Outlet.findOne({ isActive: true }).lean();
    tempOrder = await Order.create({
      orderNumber: `RGBK-PUSH-${suf}`,
      userId: cA._id,
      outletId: outlet._id,
      items: [{ productId: new mongoose.Types.ObjectId(), name: "Test Biryani", quantity: 1, unitPrice: 249, lineTotal: 249 }],
      contactPhone: cA.mobile,
      pricing: { subtotal: 249, grandTotal: 249 },
      paymentMethod: "COD",
      status: "ORDER_ACCEPTED",
    });

    const first = await sendCustomerOrderPush(tempOrder, "ORDER_ACCEPTED");
    const second = await sendCustomerOrderPush(tempOrder, "ORDER_ACCEPTED");
    assert.strictEqual(second.duplicatePrevented, true, "Duplicate notification was not prevented!");

    const histA = await axios.get(`${API}/api/customer-push/history`, { headers: hA });
    const histB = await axios.get(`${API}/api/customer-push/history`, { headers: hB });
    assert.strictEqual(histA.data.notifications.length, 1);
    assert.strictEqual(histB.data.notifications.length, 0, "Customer B must NOT see Customer A notifications!");

    // Mark read & verify unread count drops to 0
    await axios.patch(`${API}/api/customer-push/history/${histA.data.notifications[0]._id}/read`, {}, { headers: hA });
    const histAAfter = await axios.get(`${API}/api/customer-push/history`, { headers: hA });
    assert.strictEqual(histAAfter.data.unreadCount, 0);
    console.log("PASS: Deduplicated order push, history isolation & mark-read verified");

    // 6. Admin Push regression: public key endpoint still works & never leaks private key
    const admPk = await axios.get(`${API}/api/push/public-key`, { headers: hAdm });
    assert.strictEqual(admPk.status, 200);
    assert(!JSON.stringify(admPk.data).includes(process.env.VAPID_PRIVATE_KEY));
    console.log("PASS: Admin Push regression intact (VAPID_PRIVATE_KEY protected)");

    console.log("\nALL PHASE 4 DUAL PUSH TESTS PASSED!");
  } finally {
    if (tempOrder?._id) {
      await Notification.deleteMany({ orderId: tempOrder._id });
      await Order.deleteOne({ _id: tempOrder._id });
    }
    if (subIds.length) await CustomerPushSubscription.deleteMany({ _id: { $in: subIds } });
    if (cA?._id) {
      await CustomerNotificationPref.deleteMany({ userId: cA._id });
      await User.deleteOne({ _id: cA._id });
    }
    if (cB?._id) await User.deleteOne({ _id: cB._id });
    if (adm?._id) await User.deleteOne({ _id: adm._id });
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error("TEST FAILED:", err.response?.data || err.message || err);
  process.exit(1);
});
