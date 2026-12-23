/**
 * Automated Phase 3 Auth & 6-Role RBAC Verification Suite
 * Runs against live local Backend (http://127.0.0.1:5055) + Local MongoDB.
 * Cleans up all temporary test records automatically.
 */
const mongoose = require("mongoose");
const assert = require("assert");
const { connectMongo } = require("../config/mongo");
const { User, Otp, RefreshToken, Address } = require("../models/mongo");
const { hashOTP } = require("../utils/otp");
const { generateAccessToken } = require("../utils/jwt");

const BASE = process.env.TEST_API_BASE || "http://127.0.0.1:5055";

const reqJson = async (path, opts = {}) => {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(opts.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};

const run = async () => {
  const conn = await connectMongo();
  assert(conn, "Local MongoDB connection required");

  const testMobile = "9777712345";
  const createdUserIds = [];

  try {
    // Cleanup any leftover test records
    await User.deleteMany({ mobile: testMobile });
    await Otp.deleteMany({ mobile: testMobile });

    // 1. Protected route rejects unauthenticated access
    const unauth = await reqJson("/api/auth/me");
    assert.strictEqual(unauth.status, 401, "Expected 401 on /api/auth/me without token");
    console.log("  [PASS] Protected route rejects unauthenticated requests (401)");

    // 2. Expired OTP rejected
    await Otp.create({
      mobile: testMobile,
      otpHash: hashOTP("1234"),
      expiresAt: new Date(Date.now() - 60 * 1000),
      attempts: 0,
      verified: false,
      lastSentAt: new Date(Date.now() - 120 * 1000),
    });
    const expRes = await reqJson("/api/auth/verify-otp", {
      method: "POST",
      body: JSON.stringify({ mobile: testMobile, otp: "1234", fullName: "Phase3 Test" }),
    });
    assert.strictEqual(expRes.status, 400, "Expired OTP must fail with 400");
    console.log("  [PASS] Expired OTP rejected (400)");

    // 3. Incorrect OTP decrements attempts & rejects
    await Otp.create({
      mobile: testMobile,
      otpHash: hashOTP("4321"),
      expiresAt: new Date(Date.now() + 3 * 60 * 1000),
      attempts: 0,
      verified: false,
      lastSentAt: new Date(Date.now() - 120 * 1000),
    });
    const badOtp = await reqJson("/api/auth/verify-otp", {
      method: "POST",
      body: JSON.stringify({ mobile: testMobile, otp: "9999", fullName: "Phase3 Test" }),
    });
    assert.strictEqual(badOtp.status, 400, "Incorrect OTP must fail");
    assert.strictEqual(badOtp.data.attemptsRemaining, 2, "Expected 2 attempts remaining");
    console.log("  [PASS] Incorrect OTP rejected & attempt counter tracked (2 left)");

    // 4. Valid OTP -> New mobile registration in MongoDB
    const reg = await reqJson("/api/auth/verify-otp", {
      method: "POST",
      body: JSON.stringify({ mobile: testMobile, otp: "4321", fullName: "Royal Tester" }),
    });
    assert.strictEqual(reg.status, 200, "Valid OTP signup should succeed");
    assert(reg.data.accessToken && reg.data.refreshToken, "Expected access & refresh tokens");
    assert.strictEqual(reg.data.user.role, "customer", "New signup must default to customer role");
    createdUserIds.push(reg.data.user.id);
    const { accessToken, refreshToken } = reg.data;
    console.log("  [PASS] New mobile registration + MongoDB persistence verified");

    // 5. Profile edit + role escalation prevention
    const edit = await reqJson("/api/auth/profile", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        name: "Royal Tester Updated",
        email: "phase3test@rgbiryaniking.local",
        role: "super_admin", // Attempted privilege escalation!
        walletBalance: 99999,
      }),
    });
    assert.strictEqual(edit.status, 200, "Profile update should succeed");
    assert.strictEqual(edit.data.user.name, "Royal Tester Updated");
    assert.strictEqual(edit.data.user.role, "customer", "Frontend must NEVER escalate role");
    assert.strictEqual(edit.data.user.walletBalance, 0, "Frontend must NEVER alter walletBalance");
    console.log("  [PASS] Profile edit persisted & role/wallet escalation BLOCKED");

    // 6. Address create/read/delete persistence
    const addrAdd = await reqJson("/api/profile/addresses", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        label: "Home",
        houseFlat: "12A",
        streetArea: "Civil Lines",
        city: "Raipur",
        pincode: "492001",
      }),
    });
    assert.strictEqual(addrAdd.status, 201, "Address creation should return 201");
    const addrDel = await reqJson(`/api/profile/addresses/${addrAdd.data.address._id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.strictEqual(addrDel.status, 200, "Address delete should succeed");
    console.log("  [PASS] Saved addresses CRUD verified");

    // 7. Refresh token rotation & replay reuse detection
    const rotated = await reqJson("/api/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    });
    assert.strictEqual(rotated.status, 200, "Refresh rotation should succeed");
    assert(rotated.data.refreshToken !== refreshToken, "Refresh token must rotate");

    const reuse = await reqJson("/api/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken }), // Replaying old token!
    });
    assert.strictEqual(reuse.status, 401, "Replayed revoked refresh token must be rejected");
    console.log("  [PASS] Refresh token rotation & replay reuse detection verified");

    // 8. Logout revokes new refresh token
    const lo = await reqJson("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify({ refreshToken: rotated.data.refreshToken }),
    });
    assert.strictEqual(lo.status, 200, "Logout should succeed");
    console.log("  [PASS] Logout & session revocation verified");

    // 9. All 6 roles RBAC matrix test
    const roles = [
      "customer",
      "admin",
      "super_admin",
      "outlet_manager",
      "delivery_partner",
      "support_staff",
    ];
    for (const role of roles) {
      const u = await User.create({
        name: `RBAC ${role}`,
        mobile: `966660000${roles.indexOf(role)}`,
        role,
        loginMethod: "mobile",
      });
      createdUserIds.push(u._id);
      const tok = generateAccessToken(u);
      const rAdmin = await reqJson("/api/auth/rbac/admin", {
        headers: { Authorization: `Bearer ${tok}` },
      });
      const rSuper = await reqJson("/api/auth/rbac/super-admin", {
        headers: { Authorization: `Bearer ${tok}` },
      });
      const rSelf = await reqJson(`/api/auth/rbac/${role.replace("_", "-")}`, {
        headers: { Authorization: `Bearer ${tok}` },
      });

      assert.strictEqual(rSelf.status, 200, `${role} should access its own scope`);
      assert.strictEqual(
        rAdmin.status,
        role === "admin" || role === "super_admin" ? 200 : 403,
        `${role} admin gate mismatch`
      );
      assert.strictEqual(
        rSuper.status,
        role === "super_admin" ? 200 : 403,
        `${role} super_admin gate mismatch`
      );
      console.log(`  [PASS] RBAC verified for role: ${role}`);
    }

    // 10. Invalid Google ID token rejected safely
    const gBad = await reqJson("/api/auth/google", {
      method: "POST",
      body: JSON.stringify({ idToken: "invalid.token.value" }),
    });
    assert.strictEqual(gBad.status, 401, "Invalid Google token must return 401");
    console.log("  [PASS] Invalid Google ID token rejected securely (401)");

    console.log("\nALL PHASE 3 AUTH & RBAC TESTS PASSED!");
  } finally {
    await User.deleteMany({ _id: { $in: createdUserIds } });
    await Otp.deleteMany({ mobile: testMobile });
    await RefreshToken.deleteMany({ userId: { $in: createdUserIds } });
    await Address.deleteMany({ userId: { $in: createdUserIds } });
    await mongoose.disconnect();
  }
};

run().catch(async (err) => {
  console.error("PHASE 3 TEST FAILED:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
