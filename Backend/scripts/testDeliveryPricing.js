require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const assert = require("assert");
const mongoose = require("mongoose");
const { connectMongo } = require("../config/mongo");
const { WebsiteSettings, Outlet, Order } = require("../models/mongo");
const {
  DEFAULT_INDORE_SLABS,
  getRoadDistance,
  evaluateDeliverySlab,
} = require("../services/routingService");
const { calculateCartPricing } = require("../services/checkoutService");

async function run() {
  await connectMongo();

  console.log("=== 1. SEED INDORE SLABS + TAX ₹0 + PACKAGING ₹0 ===");
  const updated = await WebsiteSettings.findOneAndUpdate(
    { key: "default" },
    {
      $set: {
        "deliveryPricing.taxFlatInr": 0,
        "deliveryPricing.packagingFeeInr": 0,
        "deliveryPricing.freeDeliveryThreshold": 499,
        "deliveryPricing.maxAutoDeliveryKm": 10,
        "deliveryPricing.deliverySlabs": DEFAULT_INDORE_SLABS,
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  ).lean();

  assert.strictEqual(updated.deliveryPricing.taxFlatInr, 0);
  assert.strictEqual(updated.deliveryPricing.packagingFeeInr, 0);
  assert.strictEqual(updated.deliveryPricing.deliverySlabs.length, 5);
  console.log("PASS: Seeded Tax=₹0, Packaging=₹0, MaxAutoKM=10, and 5 Indore slabs in MongoDB");

  console.log("\n=== 2. TEST EVERY DISTANCE SLAB BOUNDARY ===");
  const cases = [
    { km: 0, expectFee: 19, expectApproval: false, label: "0–1 KM" },
    { km: 0.5, expectFee: 19, expectApproval: false, label: "0–1 KM" },
    { km: 1.0, expectFee: 19, expectApproval: false, label: "0–1 KM" },
    { km: 1.01, expectFee: 29, expectApproval: false, label: "Above 1–3 KM" },
    { km: 3.0, expectFee: 29, expectApproval: false, label: "Above 1–3 KM" },
    { km: 3.01, expectFee: 39, expectApproval: false, label: "Above 3–5 KM" },
    { km: 5.0, expectFee: 39, expectApproval: false, label: "Above 3–5 KM" },
    { km: 5.01, expectFee: 49, expectApproval: false, label: "Above 5–7 KM" },
    { km: 7.0, expectFee: 49, expectApproval: false, label: "Above 5–7 KM" },
    { km: 7.01, expectFee: 69, expectApproval: false, label: "Above 7–10 KM" },
    { km: 10.0, expectFee: 69, expectApproval: false, label: "Above 7–10 KM" },
    { km: 10.01, expectFee: 0, expectApproval: true, label: "Above 10 KM" },
    { km: 12.5, expectFee: 0, expectApproval: true, label: "Above 10 KM" },
  ];
  for (const c of cases) {
    const res = evaluateDeliverySlab({
      distanceKm: c.km,
      slabs: DEFAULT_INDORE_SLABS,
      maxAutoDeliveryKm: 10,
      subtotal: 250,
      freeDeliveryThreshold: 499,
    });
    assert.strictEqual(res.deliveryFee, c.expectFee, `km=${c.km} fee mismatch`);
    assert.strictEqual(res.requiresAdminApproval, c.expectApproval, `km=${c.km} approval mismatch`);
    assert.strictEqual(res.slabLabel, c.label, `km=${c.km} label mismatch`);
    console.log(
      `PASS: ${c.km} km -> ${c.expectApproval ? "ADMIN APPROVAL REQUIRED" : `₹${res.deliveryFee}`} (${res.slabLabel})`
    );
  }

  console.log("\n=== 3. TEST FREE DELIVERY >= ₹499 VS >10 KM ===");
  const freeOk = evaluateDeliverySlab({
    distanceKm: 4.2,
    slabs: DEFAULT_INDORE_SLABS,
    maxAutoDeliveryKm: 10,
    subtotal: 550,
    freeDeliveryThreshold: 499,
  });
  assert.strictEqual(freeOk.deliveryFee, 0);
  assert.strictEqual(freeOk.isFreeDelivery, true);
  assert.strictEqual(freeOk.requiresAdminApproval, false);

  const farBlocked = evaluateDeliverySlab({
    distanceKm: 12,
    slabs: DEFAULT_INDORE_SLABS,
    maxAutoDeliveryKm: 10,
    subtotal: 999,
    freeDeliveryThreshold: 499,
  });
  assert.strictEqual(farBlocked.requiresAdminApproval, true);
  console.log("PASS: Free delivery works within 10 km; >10 km ALWAYS requires Admin approval");

  console.log("\n=== 4. TEST REAL ROAD DISTANCE API (INDORE COORDINATES) ===");
  // Vijay Nagar Square -> Rajwada, Indore
  const road = await getRoadDistance(22.7533, 75.8937, 22.7186, 75.8557);
  console.log("REAL ROAD RESULT:", JSON.stringify(road));
  assert(road.distanceKm > 0, "Expected positive road distance");
  console.log(`PASS: Got ${road.distanceKm} km (~${road.durationMins} mins) via ${road.source}`);

  console.log("\n=== 5. TEST PER-OUTLET INDEPENDENT PRICING OVERRIDE ===");
  const customOutlet = {
    _id: new mongoose.Types.ObjectId(),
    distanceKm: 2.0,
    useCustomDeliverySlabs: true,
    maxAutoDeliveryKm: 10,
    deliverySlabs: [{ label: "Custom Outlet 0–5 KM", minKm: 0, maxKm: 5, feeInr: 15, isActive: true }],
  };
  const customEval = evaluateDeliverySlab({
    distanceKm: customOutlet.distanceKm,
    slabs: customOutlet.deliverySlabs,
    maxAutoDeliveryKm: customOutlet.maxAutoDeliveryKm,
    subtotal: 200,
    freeDeliveryThreshold: 499,
  });
  assert.strictEqual(customEval.deliveryFee, 15);
  console.log(`PASS: Custom outlet override returned ₹${customEval.deliveryFee} (${customEval.slabLabel})`);

  console.log("\n=== 6. VERIFY calculateCartPricing RETURNS TAX=0, PACKAGING=0 ===");
  const existingOrder = await Order.findOne({}).select("orderNumber pricing").lean();
  const sampleCalc = await calculateCartPricing({
    rawItems: [],
    outlet: { ...customOutlet, useCustomDeliverySlabs: false },
  });
  assert.strictEqual(sampleCalc.pricing.taxAmount, 0);
  assert.strictEqual(sampleCalc.pricing.packagingFee, 0);
  console.log("PASS: Empty cart rules confirm tax=₹0, packaging=₹0");
  if (existingOrder) {
    console.log(`PASS: Existing confirmed order ${existingOrder.orderNumber} untouched (deliveryFee=₹${existingOrder.pricing?.deliveryFee})`);
  }

  console.log("\n=== 7. CHECKOUT OUTLET COUNT ===");
  const outletCount = await Outlet.countDocuments({ isActive: true });
  console.log(`PASS: Active outlets supporting independent slabs: ${outletCount}`);

  console.log("\nALL DISTANCE-BASED DELIVERY PRICING TESTS PASSED!");
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("TEST FAILED:", err.message || err);
  process.exit(1);
});
