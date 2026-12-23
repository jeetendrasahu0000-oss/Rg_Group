require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const assert = require("assert");
const axios = require("axios");
const { io } = require("../../Frontend/node_modules/socket.io-client");
const mongoose = require("mongoose");
const { connectMongo } = require("../config/mongo");
const {
  User,
  Order,
  Outlet,
  Invoice,
  Notification,
  AdminPushSubscription,
  CustomerPushSubscription,
  CustomerNotificationPref,
} = require("../models/mongo");
const { generateToken } = require("../utils/jwt");
const { sendCustomerOrderPush } = require("../services/pushService");

const API = "http://127.0.0.1:5055";
const KEYS = {
  p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
  auth: "tBHItJI5svbpez7KI4CCXg",
};

function waitForEvent(socket, eventName, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, onEvent);
      reject(new Error(`Timed out waiting for socket event: ${eventName}`));
    }, timeoutMs);
    function onEvent(payload) {
      clearTimeout(timer);
      resolve(payload);
    }
    socket.once(eventName, onEvent);
  });
}

async function run() {
  await connectMongo();

  const initialCounts = {
    users: await User.countDocuments(),
    orders: await Order.countDocuments(),
    invoices: await Invoice.countDocuments(),
    adminPushSubs: await AdminPushSubscription.countDocuments(),
    customerPushSubs: await CustomerPushSubscription.countDocuments(),
  };

  let adm = null;
  let cA = null;
  let cB = null;
  let orderA = null;
  let orderB = null;
  let adminDesktop = null;
  let adminMobile = null;
  const adminSubIds = [];
  const custSubIds = [];

  try {
    const suf = String(Date.now()).slice(-6);
    adm = await User.create({ name: "Tmp P5 Admin", mobile: `9611${suf}`, role: "super_admin", isActive: true });
    cA = await User.create({ name: "Tmp P5 Cust A", mobile: `9612${suf}`, role: "customer", isActive: true });
    cB = await User.create({ name: "Tmp P5 Cust B", mobile: `9613${suf}`, role: "customer", isActive: true });

    const admToken = generateToken(adm);
    const hAdm = { Authorization: `Bearer ${admToken}` };
    const hA = { Authorization: `Bearer ${generateToken(cA)}` };
    const hB = { Authorization: `Bearer ${generateToken(cB)}` };

    // ------------------------------------------------------------------
    // 1. ADMIN MULTI-DEVICE REGISTRATION, TEST PUSH & SINGLE UNSUBSCRIBE
    // ------------------------------------------------------------------
    const aEpDesk = `https://example.invalid/p5-admin-desk-${suf}`;
    const aEpMob = `https://example.invalid/p5-admin-mob-${suf}`;
    const aSubDesk = await axios.post(
      `${API}/api/push/subscribe`,
      { deviceLabel: "Desktop Chrome", subscription: { endpoint: aEpDesk, keys: KEYS } },
      { headers: hAdm }
    );
    const aSubMob = await axios.post(
      `${API}/api/push/subscribe`,
      { deviceLabel: "Android Chrome", subscription: { endpoint: aEpMob, keys: KEYS } },
      { headers: hAdm }
    );
    adminSubIds.push(aSubDesk.data.subscription._id, aSubMob.data.subscription._id);

    const aListBefore = await axios.get(`${API}/api/push/devices`, { headers: hAdm });
    assert.strictEqual(aListBefore.data.devices.length, 2, "Expected 2 admin devices registered");

    const aTestPush = await axios.post(`${API}/api/push/test`, {}, { headers: hAdm });
    assert.strictEqual(aTestPush.status, 200);
    assert(!JSON.stringify(aTestPush.data).includes(process.env.VAPID_PRIVATE_KEY));
    console.log("PASS | Admin multi-device subscribe (Desktop + Android) & test push API responded safely:", aTestPush.data.result);

    // Unsubscribe ONLY desktop device -> Android must remain
    await axios.delete(`${API}/api/push/unsubscribe`, {
      headers: hAdm,
      data: { id: aSubDesk.data.subscription._id },
    });
    const aListAfter = await axios.get(`${API}/api/push/devices`, { headers: hAdm });
    assert.strictEqual(aListAfter.data.devices.length, 1, "Unsubscribing one admin device must leave the other active!");
    assert.strictEqual(aListAfter.data.devices[0].deviceLabel, "Android Chrome");
    console.log("PASS | Admin single-device unsubscribe preserves second device");

    // ------------------------------------------------------------------
    // 2. CUSTOMER MULTI-DEVICE, HIJACK GUARD & ROLE SEPARATION
    // ------------------------------------------------------------------
    const cEpDesk = `https://example.invalid/p5-cust-desk-${suf}`;
    const cEpMob = `https://example.invalid/p5-cust-mob-${suf}`;
    const cSubDesk = await axios.post(
      `${API}/api/customer-push/subscribe`,
      { deviceLabel: "Customer Desktop", subscription: { endpoint: cEpDesk, keys: KEYS } },
      { headers: hA }
    );
    const cSubMob = await axios.post(
      `${API}/api/customer-push/subscribe`,
      { deviceLabel: "Customer Android", subscription: { endpoint: cEpMob, keys: KEYS } },
      { headers: hA }
    );
    custSubIds.push(cSubDesk.data.device._id, cSubMob.data.device._id);

    // Customer cannot access Admin push
    for (const [m, url] of [["get", "/api/push/public-key"], ["get", "/api/push/devices"], ["post", "/api/push/test"]]) {
      const r = await axios({ method: m, url: `${API}${url}`, headers: hA }).catch((e) => e.response);
      assert.strictEqual(r.status, 403, `Customer should get 403 on ${url}`);
    }

    // Customer B cannot hijack Customer A's endpoint
    const hijack = await axios
      .post(`${API}/api/customer-push/subscribe`, { deviceLabel: "Hijack", subscription: { endpoint: cEpMob, keys: KEYS } }, { headers: hB })
      .catch((e) => e.response);
    assert.strictEqual(hijack.status, 403, "Endpoint hijack must return 403");

    // Admin device list never contains Customer devices
    const aDevIds = aListAfter.data.devices.map((d) => String(d._id));
    assert(!aDevIds.includes(String(cSubDesk.data.device._id)));
    assert(!aDevIds.includes(String(cSubMob.data.device._id)));

    // Customer single-device unsubscribe preserves second device
    await axios.delete(`${API}/api/customer-push/unsubscribe`, {
      headers: hA,
      data: { id: cSubDesk.data.device._id },
    });
    const cListAfter = await axios.get(`${API}/api/customer-push/devices`, { headers: hA });
    assert.strictEqual(cListAfter.data.devices.length, 1);
    assert.strictEqual(cListAfter.data.devices[0].deviceLabel, "Customer Android");
    console.log("PASS | Customer multi-device, role separation, hijack block (403) & single-device unsubscribe");

    // ------------------------------------------------------------------
    // 3. CUSTOMER ORDER ACCESS ISOLATION & LIFECYCLE DEDUPLICATION
    // ------------------------------------------------------------------
    const outlet = await Outlet.findOne({ isActive: true }).lean();
    orderA = await Order.create({
      orderNumber: `RGBK-P5A-${suf}`,
      userId: cA._id,
      outletId: outlet._id,
      items: [{ productId: new mongoose.Types.ObjectId(), name: "P5 Test Biryani", quantity: 1, unitPrice: 249, lineTotal: 249 }],
      contactPhone: cA.mobile,
      pricing: { subtotal: 249, grandTotal: 249 },
      paymentMethod: "COD",
      status: "ORDER_PLACED",
    });

    // Customer B cannot access Customer A's order tracking
    const crossTrack = await axios
      .get(`${API}/api/orders/${orderA.orderNumber}/tracking`, { headers: hB })
      .catch((e) => e.response);
    assert([403, 404].includes(crossTrack.status), `Expected 403/404 for cross-customer order tracking, got ${crossTrack.status}`);
    console.log(`PASS | Cross-customer order tracking blocked (${crossTrack.status})`);

    // Trigger all 6 statuses + re-trigger to prove deduplication
    const statuses = [
      "ORDER_PLACED",
      "ORDER_ACCEPTED",
      "PREPARING_FOOD",
      "FOOD_READY",
      "ON_THE_WAY",
      "DELIVERED",
    ];
    for (const st of statuses) {
      await sendCustomerOrderPush(orderA, st);
    }
    const histAfterFirst = await axios.get(`${API}/api/customer-push/history`, { headers: hA });
    assert.strictEqual(histAfterFirst.data.notifications.length, 6, "Expected 6 unique status notifications");

    // Duplicate pass — none should create a second notification
    for (const st of statuses) {
      const dup = await sendCustomerOrderPush(orderA, st);
      assert.strictEqual(dup.duplicatePrevented, true, `Duplicate NOT prevented for ${st}`);
    }
    const histAfterDup = await axios.get(`${API}/api/customer-push/history`, { headers: hA });
    assert.strictEqual(histAfterDup.data.notifications.length, 6, "Duplicate events must NOT create duplicate notifications!");

    // Check PII absence (mobile number must NOT appear in notification text)
    for (const n of histAfterDup.data.notifications) {
      assert(!String(n.title).includes(cA.mobile) && !String(n.body).includes(cA.mobile), "PII leak in notification!");
    }

    // Customer B history must remain empty
    const histB = await axios.get(`${API}/api/customer-push/history`, { headers: hB });
    assert.strictEqual(histB.data.notifications.length, 0);
    console.log("PASS | All 6 lifecycle notifications created, 6/6 duplicates prevented, zero PII, history isolated");

    // ------------------------------------------------------------------
    // 4. MULTI-ADMIN SOUND SYNCHRONIZATION (MOBILE <-> DESKTOP SOCKET.IO)
    // ------------------------------------------------------------------
    orderB = await Order.create({
      orderNumber: `RGBK-P5S-${suf}`,
      userId: cA._id,
      outletId: outlet._id,
      items: [{ productId: new mongoose.Types.ObjectId(), name: "P5 Sound Sync Biryani", quantity: 1, unitPrice: 199, lineTotal: 199 }],
      contactPhone: cA.mobile,
      pricing: { subtotal: 199, grandTotal: 199 },
      paymentMethod: "COD",
      status: "ORDER_PLACED",
    });

    adminDesktop = io(API, { auth: { token: admToken }, transports: ["websocket"] });
    adminMobile = io(API, { auth: { token: admToken }, transports: ["websocket"] });
    await Promise.all([waitForEvent(adminDesktop, "connect"), waitForEvent(adminMobile, "connect")]);

    // Mobile accepts -> Desktop must receive order:acknowledged (stops alarm)
    const desktopAckPromise = waitForEvent(adminDesktop, "order:acknowledged");
    await axios.patch(
      `${API}/api/super-admin/orders/${orderB._id}/status`,
      { status: "ORDER_ACCEPTED", note: "Accepted from mobile test" },
      { headers: hAdm }
    );
    const deskAck = await desktopAckPromise;
    assert.strictEqual(deskAck.orderNumber, orderB.orderNumber);
    console.log("PASS | Sound Sync: Mobile accept -> Desktop received order:acknowledged");

    // Desktop moves order forward -> Mobile must receive order:acknowledged
    const mobileAckPromise = waitForEvent(adminMobile, "order:acknowledged");
    await axios.patch(
      `${API}/api/super-admin/orders/${orderB._id}/status`,
      { status: "PREPARING_FOOD", note: "Preparing from desktop test" },
      { headers: hAdm }
    );
    const mobAck = await mobileAckPromise;
    assert.strictEqual(mobAck.orderNumber, orderB.orderNumber);
    console.log("PASS | Sound Sync: Desktop update -> Mobile received order:acknowledged");

    console.log("\nALL PHASE 5 AUTOMATED VERIFICATION CHECKS PASSED!");
  } finally {
    if (adminDesktop) adminDesktop.disconnect();
    if (adminMobile) adminMobile.disconnect();
    if (orderA?._id) {
      await Notification.deleteMany({ orderId: orderA._id });
      await Order.deleteOne({ _id: orderA._id });
    }
    if (orderB?._id) {
      await Notification.deleteMany({ orderId: orderB._id });
      await Order.deleteOne({ _id: orderB._id });
    }
    if (adminSubIds.length) await AdminPushSubscription.deleteMany({ _id: { $in: adminSubIds } });
    if (custSubIds.length) await CustomerPushSubscription.deleteMany({ _id: { $in: custSubIds } });
    if (cA?._id) {
      await CustomerNotificationPref.deleteMany({ userId: cA._id });
      await User.deleteOne({ _id: cA._id });
    }
    if (cB?._id) await User.deleteOne({ _id: cB._id });
    if (adm?._id) await User.deleteOne({ _id: adm._id });

    const finalCounts = {
      users: await User.countDocuments(),
      orders: await Order.countDocuments(),
      invoices: await Invoice.countDocuments(),
      adminPushSubs: await AdminPushSubscription.countDocuments(),
      customerPushSubs: await CustomerPushSubscription.countDocuments(),
    };
    console.log("DATA_PRESERVATION_CHECK:", JSON.stringify({ initialCounts, finalCounts }));
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error("PHASE 5 TEST FAILED:", err.response?.data || err.message || err);
  process.exit(1);
});
