/**
 * Automated Phase 8 Verification Suite:
 * AI Assistant (honest mode + real DB menu cards), Loyalty Rewards (earn, duplicate-block,
 * redeem, reverse), Support Tickets (create, unauthorized 403, staff reply, internal note isolation).
 */
const mongoose = require("mongoose");
const assert = require("assert");
const { connectMongo } = require("../config/mongo");
const { User, Order, Outlet, Product, Reward, SupportTicket, Notification } = require("../models/mongo");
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
  let ticketId = null;

  try {
    const customer = await User.create({ name: "P8 Cust", mobile: "9111100001", role: "customer", loginMethod: "mobile" });
    const other = await User.create({ name: "P8 Other", mobile: "9111100002", role: "customer", loginMethod: "mobile" });
    const staff = await User.create({ name: "P8 Support", mobile: "9111100003", role: "support_staff", loginMethod: "mobile" });
    const admin = await User.create({ name: "P8 Admin", mobile: "9111100004", role: "admin", loginMethod: "mobile" });
    users.push(customer, other, staff, admin);

    const cAuth = { Authorization: `Bearer ${generateAccessToken(customer)}` };
    const oAuth = { Authorization: `Bearer ${generateAccessToken(other)}` };
    const sAuth = { Authorization: `Bearer ${generateAccessToken(staff)}` };
    const aAuth = { Authorization: `Bearer ${generateAccessToken(admin)}` };

    // 1. AI Assistant recommendation (real MongoDB menu + honest mode flag)
    const aiRes = await reqJson("/api/ai/recommend", {
      method: "POST",
      body: JSON.stringify({ message: "Suggest mild veg biryani under 300" }),
    });
    assert.strictEqual(aiRes.status, 200);
    assert(aiRes.data.assistant.recommendations.length >= 1, "Expected real menu recommendations");
    assert(aiRes.data.assistant.recommendations.every((p) => p.isPureVeg === true));
    console.log(`  [PASS] 1. AI Assistant verified (mode: ${aiRes.data.assistant.mode}, items: ${aiRes.data.assistant.recommendations.length})`);

    // 2. Loyalty Rewards: earn -> duplicate blocked -> redeem -> reverse
    const outlet = await Outlet.findOne({}).lean();
    const product = await Product.findOne({}).lean();
    const order = await Order.create({
      orderNumber: `RGBK-P8TEST-${Date.now().toString().slice(-4)}`,
      userId: customer._id,
      outletId: outlet._id,
      items: [{ productId: product._id, name: product.name, quantity: 3, unitPrice: 250, lineTotal: 750 }],
      contactPhone: "9111100001",
      pricing: { subtotal: 750, taxAmount: 37.5, deliveryFee: 0, discountAmount: 0, walletUsed: 0, grandTotal: 787.5 },
      paymentMethod: "COD",
      paymentStatus: "PAID",
      status: "DELIVERED",
    });
    orderId = order._id;

    const earn1 = await reqJson(`/api/rewards/earn/${orderId}`, { method: "POST", headers: cAuth });
    assert.strictEqual(earn1.status, 201);
    assert.strictEqual(earn1.data.balance, 78, "Expected 78 pts for ₹787.5 order");

    const earnDup = await reqJson(`/api/rewards/earn/${orderId}`, { method: "POST", headers: cAuth });
    assert.strictEqual(earnDup.status, 409, "Duplicate points MUST be blocked (409)");

    const redeemRes = await reqJson("/api/rewards/redeem", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({ points: 50 }),
    });
    assert.strictEqual(redeemRes.status, 200);
    assert.strictEqual(redeemRes.data.walletBalance, 50);

    const revRes = await reqJson(`/api/rewards/reverse/${orderId}`, { method: "POST", headers: aAuth });
    assert.strictEqual(revRes.status, 200);
    console.log("  [PASS] 2. Loyalty Rewards (earn, duplicate-block 409, redeem ₹50, reverse) verified");

    // 3. Support Tickets: create -> unauthorized 403 -> staff reply + internal note hidden from customer
    const tCreate = await reqJson("/api/support/tickets", {
      method: "POST",
      headers: cAuth,
      body: JSON.stringify({ subject: "Extra raita request", category: "ORDER_ISSUE", description: "Testing support ticket flow.", orderId }),
    });
    assert.strictEqual(tCreate.status, 201);
    ticketId = tCreate.data.ticket._id;

    const tBlock = await reqJson(`/api/support/tickets/${ticketId}`, { headers: oAuth });
    assert.strictEqual(tBlock.status, 403, "Other customer MUST be blocked from ticket (403)");

    const sReply = await reqJson(`/api/support/tickets/${ticketId}/reply`, {
      method: "POST",
      headers: sAuth,
      body: JSON.stringify({ text: "We are checking this right away!" }),
    });
    assert.strictEqual(sReply.status, 200);

    const sNote = await reqJson(`/api/support/admin/tickets/${ticketId}`, {
      method: "PATCH",
      headers: sAuth,
      body: JSON.stringify({ status: "RESOLVED", internalNote: "Private staff note" }),
    });
    assert.strictEqual(sNote.status, 200);

    const cView = await reqJson(`/api/support/tickets/${ticketId}`, { headers: cAuth });
    assert.strictEqual(cView.data.ticket.status, "RESOLVED");
    assert.strictEqual(cView.data.ticket.internalNotes.length, 0, "Internal notes MUST be hidden from customer");
    console.log("  [PASS] 3. Support Tickets (create, 403 block, staff reply, resolve & internal note isolation) verified");

    console.log("\nALL PHASE 8 AI, LOYALTY & SUPPORT TESTS PASSED!");
  } finally {
    if (ticketId) await SupportTicket.deleteOne({ _id: ticketId });
    if (orderId) {
      await Reward.deleteMany({ orderId });
      await Order.deleteOne({ _id: orderId });
    }
    const uIds = users.map((u) => u._id);
    await Reward.deleteMany({ userId: { $in: uIds } });
    await Notification.deleteMany({ userId: { $in: uIds } });
    await User.deleteMany({ _id: { $in: uIds } });
    await mongoose.disconnect();
  }
};

run().catch(async (err) => {
  console.error("PHASE 8 TEST FAILED:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
