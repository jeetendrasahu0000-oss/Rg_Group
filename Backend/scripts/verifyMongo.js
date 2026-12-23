/**
 * Local MongoDB verification script for RG Biryani King.
 * - Never prints MONGODB_URI or credentials.
 * - Verifies local MongoDB connectivity, ping, all 19 Mongoose models,
 *   and a full create -> read -> delete customer persistence roundtrip.
 */
const mongoose = require("mongoose");
const { connectMongo, pingMongo, getMongoStatus, sanitizeMongoMessage } = require("../config/mongo");
const models = require("../models/mongo");

const run = async () => {
  const modelEntries = Object.entries(models).filter(([key]) => key !== "ORDER_STATUSES");
  console.log(`Checking ${modelEntries.length} Mongoose models...`);

  const conn = await connectMongo();
  if (!conn) {
    const status = getMongoStatus();
    console.error("VERIFICATION FAILED:", status.configured ? status.lastError : "MONGODB_URI is missing in Backend/.env");
    process.exit(1);
  }

  const ping = await pingMongo();
  if (!ping.ok) {
    console.error("PING FAILED:", ping.error || "Unknown ping error");
    await mongoose.disconnect();
    process.exit(1);
  }
  console.log(`Local MongoDB ping OK (${ping.latencyMs}ms).`);

  // Verify every model has a valid collection handle & indexes compile cleanly
  for (const [name, Model] of modelEntries) {
    await Model.init();
    console.log(`  [OK] Model ready: ${name} -> collection "${Model.collection.name}"`);
  }

  // Test customer registration & persistence roundtrip (cleaned up immediately)
  const testMobile = `99999${Math.floor(10000 + Math.random() * 89999)}`;
  const { User } = models;
  let createdId = null;

  try {
    const created = await User.create({
      name: "RG Atlas Verification Test",
      mobile: testMobile,
      loginMethod: "mobile",
      role: "customer",
      isActive: true,
    });
    createdId = created._id;

    const fetched = await User.findById(createdId).lean();
    if (!fetched || fetched.mobile !== testMobile) {
      throw new Error("Customer persistence check failed: record not found after insert.");
    }
    console.log("  [OK] Customer create + read persistence verified.");
  } finally {
    if (createdId) {
      await User.deleteOne({ _id: createdId });
      console.log("  [OK] Temporary verification record cleaned up.");
    }
    await mongoose.disconnect();
  }

  console.log("ALL LOCAL MONGODB CHECKS PASSED.");
};

run().catch(async (err) => {
  console.error("VERIFICATION ERROR:", sanitizeMongoMessage(err.message));
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
