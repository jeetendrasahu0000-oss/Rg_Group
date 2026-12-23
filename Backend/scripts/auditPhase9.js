/**
 * Phase 9 MongoDB Data Integrity & Index Audit for RG Biryani King.
 * Read-only audit: never modifies or deletes any records.
 */
const mongoose = require("mongoose");
const { connectMongo } = require("../config/mongo");
const models = require("../models/mongo");

const run = async () => {
  const conn = await connectMongo();
  if (!conn) throw new Error("Could not connect to local MongoDB");

  const entries = Object.entries(models).filter(([k]) => !["ORDER_STATUSES", "MEDIA_FOLDERS"].includes(k));
  console.log(`\n=== MONGODB COLLECTION & INDEX AUDIT (${entries.length} models) ===`);
  for (const [name, Model] of entries) {
    const count = await Model.countDocuments({});
    const indexes = await Model.collection.indexes().catch(() => []);
    console.log(`  ${name.padEnd(20)} | docs: ${String(count).padStart(4)} | indexes: ${indexes.length}`);
  }

  console.log("\n=== DATA INTEGRITY CHECKS ===");
  const nonVegCount = await models.Product.countDocuments({ isPureVeg: { $ne: true } });
  const negStockCount = await models.Inventory.countDocuments({ stockQty: { $lt: 0 } });
  const negPointsCount = await models.User.countDocuments({ rewardPoints: { $lt: 0 } });
  const activeOutlets = await models.Outlet.countDocuments({ isActive: true });
  const activeCats = await models.Category.countDocuments({ isActive: true });
  const dupSlugs = await models.Product.aggregate([
    { $group: { _id: "$slug", count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
  ]);
  const dupOrders = await models.Order.aggregate([
    { $group: { _id: "$orderNumber", count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
  ]);

  console.log(`  Non-veg products (must be 0):     ${nonVegCount}`);
  console.log(`  Negative stock records (must 0):  ${negStockCount}`);
  console.log(`  Negative reward balances (0):     ${negPointsCount}`);
  console.log(`  Duplicate product slugs (0):      ${dupSlugs.length}`);
  console.log(`  Duplicate order numbers (0):      ${dupOrders.length}`);
  console.log(`  Active outlets (expect 5):        ${activeOutlets}`);
  console.log(`  Active categories (expect >=12):  ${activeCats}`);

  await mongoose.disconnect();
  console.log("\nAUDIT COMPLETE.");
};

run().catch(async (err) => {
  console.error("AUDIT FAILED:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
