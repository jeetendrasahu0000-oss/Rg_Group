/**
 * Automated Phase 7 Super Admin Dashboard, RBAC, Outlet, Coupon & CSV Test Suite
 * Runs against live local Backend (http://127.0.0.1:5055) + Local MongoDB.
 */
const mongoose = require("mongoose");
const assert = require("assert");
const { connectMongo } = require("../config/mongo");
const { User, Outlet, Coupon, AdminActivity } = require("../models/mongo");
const { generateAccessToken } = require("../utils/jwt");

const BASE = process.env.TEST_API_BASE || "http://127.0.0.1:5055";

const reqJson = async (path, opts = {}) => {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
  });
  const text = await res.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
};

const run = async () => {
  const conn = await connectMongo();
  assert(conn, "Local MongoDB connection required");

  const users = [];
  let testOutletId = null;
  let testCouponId = null;

  try {
    const superAdmin = await User.create({ name: "P7 Super", mobile: "9222200001", role: "super_admin", loginMethod: "mobile" });
    const normalAdmin = await User.create({ name: "P7 Admin", mobile: "9222200002", role: "admin", loginMethod: "mobile" });
    const customer = await User.create({ name: "P7 Cust", mobile: "9222200003", role: "customer", loginMethod: "mobile" });
    users.push(superAdmin, normalAdmin, customer);

    const saAuth = { Authorization: `Bearer ${generateAccessToken(superAdmin)}` };
    const adAuth = { Authorization: `Bearer ${generateAccessToken(normalAdmin)}` };
    const cuAuth = { Authorization: `Bearer ${generateAccessToken(customer)}` };

    // 1. Overview real stats
    const ovRes = await reqJson("/api/super-admin/overview", { headers: saAuth });
    assert.strictEqual(ovRes.status, 200);
    assert(ovRes.data.overview.stats.activeOutlets >= 5, "Expected >= 5 active outlets");
    console.log(`  [PASS] 1. Super Admin overview stats verified (activeOutlets: ${ovRes.data.overview.stats.activeOutlets})`);

    // 2. Unauthorized access prevention
    const cuOv = await reqJson("/api/super-admin/overview", { headers: cuAuth });
    assert.strictEqual(cuOv.status, 403, "Customer must get 403 on /overview");
    const adUsers = await reqJson("/api/super-admin/users", { headers: adAuth });
    assert.strictEqual(adUsers.status, 403, "Normal admin MUST get 403 on /users");
    const adRole = await reqJson(`/api/super-admin/users/${customer._id}/role`, {
      method: "PATCH",
      headers: adAuth,
      body: JSON.stringify({ role: "super_admin" }),
    });
    assert.strictEqual(adRole.status, 403, "Normal admin MUST get 403 on role management");
    const adAudit = await reqJson("/api/super-admin/audit-logs", { headers: adAuth });
    assert.strictEqual(adAudit.status, 403, "Normal admin MUST get 403 on audit logs");
    console.log("  [PASS] 2. Strict RBAC verified (customer & normal admin blocked from Super Admin functions)");

    // 3. Super Admin role management + audit log
    const roleRes = await reqJson(`/api/super-admin/users/${customer._id}/role`, {
      method: "PATCH",
      headers: saAuth,
      body: JSON.stringify({ role: "support_staff" }),
    });
    assert.strictEqual(roleRes.status, 200);
    assert.strictEqual(roleRes.data.user.role, "support_staff");
    const auditRes = await reqJson("/api/super-admin/audit-logs", { headers: saAuth });
    assert(auditRes.data.logs.some((l) => l.action === "UPDATE_USER_ROLE"));
    console.log("  [PASS] 3. Super Admin role update & Audit Log verified");

    // 4. Orders CSV export
    const csvRes = await reqJson("/api/super-admin/orders/export", { headers: saAuth });
    assert.strictEqual(csvRes.status, 200);
    assert(csvRes.data.raw?.includes("Order Number"), "CSV header missing");
    console.log("  [PASS] 4. Orders CSV export verified");

    // 5. Outlet CRUD (Super Admin creates, Admin cannot create)
    const adCreateOutlet = await reqJson("/api/super-admin/outlets", {
      method: "POST",
      headers: adAuth,
      body: JSON.stringify({ name: "Blocked", code: "BLK-99", area: "X", addressLine: "Y", pincode: "492001" }),
    });
    assert.strictEqual(adCreateOutlet.status, 403);

    const outRes = await reqJson("/api/super-admin/outlets", {
      method: "POST",
      headers: saAuth,
      body: JSON.stringify({ name: "RG Test Outlet", code: "RGBK-T9", area: "Test Area", addressLine: "Main Rd", pincode: "492001" }),
    });
    assert.strictEqual(outRes.status, 201);
    testOutletId = outRes.data.outlet._id;
    const outPatch = await reqJson(`/api/super-admin/outlets/${testOutletId}`, {
      method: "PATCH",
      headers: saAuth,
      body: JSON.stringify({ isOpen: false }),
    });
    assert.strictEqual(outPatch.status, 200);
    console.log("  [PASS] 5. Outlet create/update & Super Admin gate verified");

    // 6. Coupon CRUD
    const cCreate = await reqJson("/api/super-admin/coupons", {
      method: "POST",
      headers: saAuth,
      body: JSON.stringify({
        code: "PHASE7TEST",
        title: "Phase 7 Test Offer",
        discountType: "FIXED",
        discountValue: 50,
        expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      }),
    });
    assert.strictEqual(cCreate.status, 201);
    testCouponId = cCreate.data.coupon._id;
    const cDel = await reqJson(`/api/super-admin/coupons/${testCouponId}`, { method: "DELETE", headers: saAuth });
    assert.strictEqual(cDel.status, 200);
    testCouponId = null;
    console.log("  [PASS] 6. Coupon CRUD verified");

    console.log("\nALL PHASE 7 SUPER ADMIN, RBAC & ANALYTICS TESTS PASSED!");
  } finally {
    if (testOutletId) await Outlet.deleteOne({ _id: testOutletId });
    if (testCouponId) await Coupon.deleteOne({ _id: testCouponId });
    const uIds = users.map((u) => u._id);
    await AdminActivity.deleteMany({ actorId: { $in: uIds } });
    await User.deleteMany({ _id: { $in: uIds } });
    await mongoose.disconnect();
  }
};

run().catch(async (err) => {
  console.error("PHASE 7 TEST FAILED:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
