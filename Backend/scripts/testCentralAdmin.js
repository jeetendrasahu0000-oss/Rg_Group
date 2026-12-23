require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const assert = require("assert");
const axios = require("axios");
const mongoose = require("mongoose");
const { connectMongo } = require("../config/mongo");
const { User, Outlet, DeliveryIntegrationConfig, AdminActivity } = require("../models/mongo");
const { generateToken } = require("../utils/jwt");

const API = "http://127.0.0.1:5055";

async function run() {
  await connectMongo();
  let tempSuper = null;
  let tempAdmin = null;
  let tempCust = null;

  try {
    const suffix = String(Date.now()).slice(-6);
    tempSuper = await User.create({
      name: "Temp Central Super",
      mobile: `9444${suffix}`,
      role: "super_admin",
      isActive: true,
    });
    tempAdmin = await User.create({
      name: "Temp Central Admin",
      mobile: `9555${suffix}`,
      role: "admin",
      isActive: true,
    });
    tempCust = await User.create({
      name: "Temp Central Cust",
      mobile: `9666${suffix}`,
      role: "customer",
      isActive: true,
    });

    const superHdr = { Authorization: `Bearer ${generateToken(tempSuper)}` };
    const adminHdr = { Authorization: `Bearer ${generateToken(tempAdmin)}` };
    const custHdr = { Authorization: `Bearer ${generateToken(tempCust)}` };

    console.log("=== 1. VERIFY 5-OUTLET CENTRAL ANALYTICS ===");
    const allRes = await axios.get(`${API}/api/central-admin/analytics?outletId=all&range=30d`, { headers: superHdr });
    assert.strictEqual(allRes.status, 200);
    assert.strictEqual(allRes.data.outlets.length, 5, "Expected 5 outlets");
    assert.strictEqual(allRes.data.charts.outletComparison.length, 5, "Expected 5 outlets in comparison");
    console.log(`PASS: All-outlets analytics OK (outlets: ${allRes.data.outlets.length}, revenue: ₹${allRes.data.kpis.totalRevenue})`);

    const oneOutlet = allRes.data.outlets[0];
    const scopedRes = await axios.get(`${API}/api/central-admin/analytics?outletId=${oneOutlet._id}&range=7d`, { headers: adminHdr });
    assert.strictEqual(scopedRes.status, 200);
    assert.strictEqual(scopedRes.data.scopedOutletId, String(oneOutlet._id));
    console.log(`PASS: Outlet-scoped analytics OK (${oneOutlet.area})`);

    console.log("=== 2. VERIFY GLOBAL SEARCH, CUSTOMERS, INVENTORY, PAYMENTS, LIVE RIDERS ===");
    const [searchRes, custRes, invRes, payRes, riderRes, revRes] = await Promise.all([
      axios.get(`${API}/api/central-admin/search?q=biryani`, { headers: adminHdr }),
      axios.get(`${API}/api/central-admin/customers`, { headers: adminHdr }),
      axios.get(`${API}/api/central-admin/inventory?outletId=${oneOutlet._id}`, { headers: adminHdr }),
      axios.get(`${API}/api/central-admin/payments`, { headers: adminHdr }),
      axios.get(`${API}/api/central-admin/live-riders`, { headers: adminHdr }),
      axios.get(`${API}/api/central-admin/reviews`, { headers: adminHdr }),
    ]);
    assert.strictEqual(searchRes.status, 200);
    assert(searchRes.data.products.length > 0, "Expected product search hits for biryani");
    assert.strictEqual(custRes.status, 200);
    assert.strictEqual(invRes.status, 200);
    assert.strictEqual(payRes.status, 200);
    assert.strictEqual(riderRes.status, 200);
    assert.strictEqual(revRes.status, 200);
    console.log(`PASS: Search (${searchRes.data.products.length} hits), Customers (${custRes.data.customers.length}), Inventory (${invRes.data.inventory.length}), Payments (${payRes.data.payments.length}), Riders (${riderRes.data.riders.length})`);

    console.log("=== 3. VERIFY STRICT RBAC ON SENSITIVE ENDPOINTS ===");
    const custDenied = await axios
      .get(`${API}/api/central-admin/analytics`, { headers: custHdr })
      .catch((e) => e.response);
    assert.strictEqual(custDenied.status, 403, "Customer must get 403 on analytics");

    const adminIntDenied = await axios
      .get(`${API}/api/central-admin/delivery-integration`, { headers: adminHdr })
      .catch((e) => e.response);
    assert.strictEqual(adminIntDenied.status, 403, "Normal admin must get 403 on delivery-integration secrets");

    const superIntOk = await axios.get(`${API}/api/central-admin/delivery-integration`, { headers: superHdr });
    assert.strictEqual(superIntOk.status, 200);
    assert(!("apiKeyEnc" in superIntOk.data.config), "Encrypted key must never leak");
    assert(!("apiSecretEnc" in superIntOk.data.config), "Encrypted secret must never leak");
    console.log("PASS: RBAC enforced (customer->403, admin->delivery-integration 403, super_admin->200 masked)");

    console.log("=== 4. VERIFY WEBHOOK SIGNATURE PROTECTION ===");
    const whRes = await axios
      .post(`${API}/api/central-admin/webhooks/delivery-provider`, { event: "test" })
      .catch((e) => e.response);
    assert([401, 503].includes(whRes.status), `Expected 401/503 on unsigned webhook, got ${whRes.status}`);
    console.log(`PASS: Unsigned webhook blocked (HTTP ${whRes.status})`);

    console.log("\nALL CENTRAL ADMIN 5-OUTLET TESTS PASSED!");
  } finally {
    if (tempSuper?._id) {
      await AdminActivity.deleteMany({ actorId: tempSuper._id });
      await User.deleteOne({ _id: tempSuper._id });
    }
    if (tempAdmin?._id) {
      await AdminActivity.deleteMany({ actorId: tempAdmin._id });
      await User.deleteOne({ _id: tempAdmin._id });
    }
    if (tempCust?._id) await User.deleteOne({ _id: tempCust._id });
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error("TEST FAILED:", err.response?.data || err.message || err);
  process.exit(1);
});
