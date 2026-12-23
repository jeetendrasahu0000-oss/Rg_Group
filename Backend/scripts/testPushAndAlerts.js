require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const assert = require("assert");
const axios = require("axios");
const mongoose = require("mongoose");
const { connectMongo } = require("../config/mongo");
const { User, AdminPushSubscription } = require("../models/mongo");
const { generateToken } = require("../utils/jwt");

const API = "http://127.0.0.1:5055";

async function run() {
  await connectMongo();
  let cust = null, rider = null, adm = null;
  let subId = null;

  try {
    const suf = String(Date.now()).slice(-6);
    cust = await User.create({ name: "Tmp Push Cust", mobile: `9811${suf}`, role: "customer", isActive: true });
    rider = await User.create({ name: "Tmp Push Rider", mobile: `9812${suf}`, role: "delivery_partner", isActive: true });
    adm = await User.create({ name: "Tmp Push Admin", mobile: `9813${suf}`, role: "admin", isActive: true });

    const ch = { Authorization: `Bearer ${generateToken(cust)}` };
    const rh = { Authorization: `Bearer ${generateToken(rider)}` };
    const ah = { Authorization: `Bearer ${generateToken(adm)}` };

    // 1. Health reports 35 models
    const h = await axios.get(`${API}/api/health`);
    assert.strictEqual(h.data.databases.mongodb.modelsRegistered, 35);
    console.log("PASS: /api/health reports 35 Mongoose models registered");

    // 2. Customer & Delivery Partner blocked from admin push APIs
    const cRes = await axios.get(`${API}/api/push/public-key`, { headers: ch }).catch((e) => e.response);
    const rRes = await axios.get(`${API}/api/push/public-key`, { headers: rh }).catch((e) => e.response);
    assert.strictEqual(cRes.status, 403, "Customer must get 403 on /api/push");
    assert.strictEqual(rRes.status, 403, "Rider must get 403 on /api/push");
    console.log("PASS: RBAC enforced (customer->403, delivery_partner->403)");

    // 3. Admin fetches public VAPID key (private key NEVER leaked!)
    const pkRes = await axios.get(`${API}/api/push/public-key`, { headers: ah });
    assert.strictEqual(pkRes.status, 200);
    assert.strictEqual(pkRes.data.configured, true);
    assert(pkRes.data.publicKey && pkRes.data.publicKey.length > 40);
    assert(!JSON.stringify(pkRes.data).includes(process.env.VAPID_PRIVATE_KEY), "VAPID PRIVATE KEY LEAKED!");
    console.log("PASS: Public VAPID key served safely (private key NOT leaked)");

    // 4. Multi-device subscribe -> list -> unsubscribe round-trip
    const fakeEndpoint = `https://example.invalid/push/test_${suf}`;
    const subRes = await axios.post(
      `${API}/api/push/subscribe`,
      {
        deviceLabel: "QA Test Device",
        subscription: {
          endpoint: fakeEndpoint,
          keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" },
        },
      },
      { headers: ah }
    );
    assert.strictEqual(subRes.status, 201);
    subId = subRes.data.subscription._id;

    const listRes = await axios.get(`${API}/api/push/devices`, { headers: ah });
    assert(listRes.data.devices.some((d) => String(d._id) === String(subId)));
    console.log("PASS: Push subscription saved & listed in MongoDB");

    // 5. Unsubscribe cleanly
    const delRes = await axios.delete(`${API}/api/push/unsubscribe`, { headers: ah, data: { id: subId } });
    assert.strictEqual(delRes.status, 200);
    const after = await AdminPushSubscription.findById(subId).lean();
    assert.strictEqual(after, null);
    console.log("PASS: Push subscription unsubscribed & deleted cleanly");

    console.log("\nALL PUSH & ALERT SECURITY TESTS PASSED!");
  } finally {
    if (subId) await AdminPushSubscription.deleteOne({ _id: subId });
    if (cust?._id) await User.deleteOne({ _id: cust._id });
    if (rider?._id) await User.deleteOne({ _id: rider._id });
    if (adm?._id) await User.deleteOne({ _id: adm._id });
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error("TEST FAILED:", err.response?.data || err.message || err);
  process.exit(1);
});
