require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const assert = require("assert");
const mongoose = require("mongoose");
const { connectMongo } = require("../config/mongo");
const { Outlet, WebsiteSettings } = require("../models/mongo");
const { resolveEligibleOutlet } = require("../services/checkoutService");
const { evaluateDeliverySlab, getRoadDistance, DEFAULT_INDORE_SLABS } = require("../services/routingService");

async function run() {
  await connectMongo();
  const createdIds = [];

  try {
    console.log("=== 1. VERIFY SAVED PRICING (TAX=0, PACKAGING=0) ===");
    const ws = await WebsiteSettings.findOne({ key: "default" }).select("deliveryPricing").lean();
    assert.strictEqual(ws.deliveryPricing.taxFlatInr, 0, "Tax must remain ₹0");
    assert.strictEqual(ws.deliveryPricing.packagingFeeInr, 0, "Packaging must remain ₹0");
    console.log("PASS: Tax=₹0, Packaging=₹0, MaxAutoKM=" + ws.deliveryPricing.maxAutoDeliveryKm);

    console.log("\n=== 2. SLAB BOUNDARY TESTS ===");
    const cases = [
      [0, 19, false], [1.0, 19, false], [1.01, 29, false], [3.0, 29, false],
      [3.01, 39, false], [5.0, 39, false], [5.01, 49, false], [7.0, 49, false],
      [7.01, 69, false], [10.0, 69, false], [10.01, 0, true], [15, 0, true],
    ];
    for (const [km, fee, approval] of cases) {
      const r = evaluateDeliverySlab({
        distanceKm: km,
        slabs: ws.deliveryPricing.deliverySlabs || DEFAULT_INDORE_SLABS,
        maxAutoDeliveryKm: ws.deliveryPricing.maxAutoDeliveryKm || 10,
        subtotal: 200,
        freeDeliveryThreshold: 499,
      });
      assert.strictEqual(r.deliveryFee, fee, `km=${km} expected fee ${fee}, got ${r.deliveryFee}`);
      assert.strictEqual(r.requiresAdminApproval, approval, `km=${km} approval mismatch`);
      console.log(`PASS: ${km} km -> ${approval ? "ADMIN APPROVAL REQUIRED" : `₹${r.deliveryFee}`}`);
    }

    console.log("\n=== 3. ISOLATED AUTOMATIC OUTLET ALLOCATION (TEMP VERIFIED TEST OUTLETS) ===");
    const tag = Date.now().toString().slice(-4);
    const outClosed = await Outlet.create({
      name: `TEST Closed Outlet ${tag}`, code: `T_CL_${tag}`, slug: `t-cl-${tag}`,
      addressLine: "Test Fixture Only", area: "Test Closed", city: "Indore", pincode: "452010",
      location: { type: "Point", coordinates: [75.8937, 22.7533] }, // near Vijay Nagar
      deliveryRadiusKm: 10, isOpen: false, isAcceptingOrders: false, isActive: true,
      locationVerified: true, locationStatus: "VERIFIED",
    });
    const outNearOpen = await Outlet.create({
      name: `TEST Open Near ${tag}`, code: `T_NR_${tag}`, slug: `t-nr-${tag}`,
      addressLine: "Test Fixture Only", area: "Test Near", city: "Indore", pincode: "452001",
      location: { type: "Point", coordinates: [75.8777, 22.7244] }, // Palasia
      deliveryRadiusKm: 10, isOpen: true, isAcceptingOrders: true, isActive: true,
      locationVerified: true, locationStatus: "VERIFIED",
    });
    const outFarOpen = await Outlet.create({
      name: `TEST Open Far ${tag}`, code: `T_FR_${tag}`, slug: `t-fr-${tag}`,
      addressLine: "Test Fixture Only", area: "Test Far", city: "Indore", pincode: "452012",
      location: { type: "Point", coordinates: [75.8150, 22.6800] }, // Rajendra Nagar side
      deliveryRadiusKm: 10, isOpen: true, isAcceptingOrders: true, isActive: true,
      locationVerified: true, locationStatus: "VERIFIED",
    });
    createdIds.push(outClosed._id, outNearOpen._id, outFarOpen._id);

    // Query near Vijay Nagar -> closed outlet MUST be skipped, open near outlet MUST win!
    const picked = await resolveEligibleOutlet(22.7533, 75.8937);
    assert.strictEqual(String(picked._id), String(outNearOpen._id), `Expected open near outlet, got ${picked.name}`);
    console.log(`PASS: Closed outlet skipped; picked ${picked.name} (${picked.distanceKm} km via ${picked.distanceSource})`);

    // Query > 10 km away -> withinRadius MUST be false!
    const tooFar = await resolveEligibleOutlet(22.5800, 75.6000);
    assert.strictEqual(tooFar.withinRadius, false, "Expected withinRadius: false for >10km");
    console.log(`PASS: Out-of-radius enforced (${tooFar.distanceKm} km via ${tooFar.distanceSource}, withinRadius=${tooFar.withinRadius})`);

    // Real LocationIQ road distance check
    const road = await getRoadDistance(22.7533, 75.8937, 22.7186, 75.8557);
    console.log(`PASS: Real routing result: ${road.distanceKm} km (~${road.durationMins}m) via ${road.source} (isEstimate=${road.isEstimate})`);
  } finally {
    if (createdIds.length) {
      await Outlet.deleteMany({ _id: { $in: createdIds } });
    }
    const realCount = await Outlet.countDocuments({});
    console.log("CLEANUP DONE. Real outlets remaining:", realCount);
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error("TEST FAILED:", err.message || err);
  process.exit(1);
});
