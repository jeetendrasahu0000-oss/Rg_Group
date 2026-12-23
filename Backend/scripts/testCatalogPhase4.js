/**
 * Automated Phase 4 Catalog, Discovery, Admin CRUD & 5-Outlet Inventory Test Suite
 * Runs against live local Backend (http://127.0.0.1:5055) + Local MongoDB.
 * Cleans up all temporary test records automatically.
 */
const mongoose = require("mongoose");
const assert = require("assert");
const { connectMongo } = require("../config/mongo");
const { User, Category, Product, Outlet, Inventory } = require("../models/mongo");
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

  let adminUser = null;
  let customerUser = null;
  let createdProductId = null;

  try {
    // 1. All 12 categories listing
    const catsRes = await reqJson("/api/catalog/categories");
    assert.strictEqual(catsRes.status, 200);
    const categories = catsRes.data.data.categories;
    assert(categories.length >= 12, `Expected >= 12 categories, got ${categories.length}`);
    console.log(`  [PASS] Category listing verified (${categories.length} Pure Veg categories)`);

    // 2. Product listing & pagination
    const listRes = await reqJson("/api/catalog/products?limit=6&page=1");
    assert.strictEqual(listRes.status, 200);
    assert(listRes.data.data.products.length === 6, "Expected 6 products on page 1");
    assert(listRes.data.data.total >= 12, "Expected >= 12 total products");
    console.log(`  [PASS] Product listing & pagination verified (total: ${listRes.data.data.total})`);

    // 3. Product details + related products
    const firstSlug = listRes.data.data.products[0].slug;
    const detailRes = await reqJson(`/api/catalog/products/${firstSlug}`);
    assert.strictEqual(detailRes.status, 200);
    assert.strictEqual(detailRes.data.data.product.isPureVeg, true);
    assert(Array.isArray(detailRes.data.data.related));
    console.log(`  [PASS] Product details & related products verified (${firstSlug})`);

    // 4. Search by name, ingredient & no-results suggestions
    const byName = await reqJson("/api/catalog/products?q=paneer");
    assert(byName.data.data.products.length >= 1, "Search by name 'paneer' failed");
    const byIng = await reqJson("/api/catalog/products?q=saffron");
    assert(byIng.data.data.products.length >= 1, "Search by ingredient 'saffron' failed");
    const noRes = await reqJson("/api/catalog/search?q=xyzzynonexistent999");
    assert.strictEqual(noRes.data.data.products.length, 0);
    assert(noRes.data.data.suggestions.length >= 1, "No-result suggestions missing");
    console.log("  [PASS] Search (name, ingredient, no-result suggestions) verified");

    // 5. Filters & Sorting
    const priceFilter = await reqJson("/api/catalog/products?maxPrice=200");
    assert(
      priceFilter.data.data.products.every((p) => (p.discountPrice ?? p.price) <= 200),
      "maxPrice filter failed"
    );
    const sortAsc = await reqJson("/api/catalog/products?sort=price_asc");
    const ascPrices = sortAsc.data.data.products.map((p) => p.discountPrice ?? p.price);
    for (let i = 1; i < ascPrices.length; i += 1) {
      assert(ascPrices[i] >= ascPrices[i - 1], "price_asc sort order mismatch");
    }
    const sortDesc = await reqJson("/api/catalog/products?sort=price_desc");
    const descPrices = sortDesc.data.data.products.map((p) => p.discountPrice ?? p.price);
    for (let i = 1; i < descPrices.length; i += 1) {
      assert(descPrices[i] <= descPrices[i - 1], "price_desc sort order mismatch");
    }
    console.log("  [PASS] Filters (maxPrice) & Sorting (price_asc / price_desc) verified");

    // 6. RBAC protection: customer blocked from Admin Product CRUD
    adminUser = await User.create({
      name: "Phase4 Admin Test",
      mobile: "9555500001",
      role: "admin",
      loginMethod: "mobile",
    });
    customerUser = await User.create({
      name: "Phase4 Customer Test",
      mobile: "9555500002",
      role: "customer",
      loginMethod: "mobile",
    });
    const adminToken = generateAccessToken(adminUser);
    const customerToken = generateAccessToken(customerUser);

    const custAttempt = await reqJson("/api/admin/products", {
      method: "POST",
      headers: { Authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({ name: "Blocked", categoryId: categories[0]._id, price: 100 }),
    });
    assert.strictEqual(custAttempt.status, 403, "Customer must be blocked from admin product create");
    console.log("  [PASS] RBAC blocks non-admin from product CRUD (403)");

    // 7. Admin CRUD: Create (forces isPureVeg: true even if false sent!) -> Update -> Toggle -> Delete
    const createRes = await reqJson("/api/admin/products", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: "Phase4 Test Saffron Handi",
        categoryId: categories[0]._id,
        description: "Temporary test dish",
        price: 350,
        discountPrice: 299,
        ingredients: ["Basmati", "Saffron", "Paneer"],
        isPureVeg: false, // Attempt to bypass Pure Veg!
        isNewArrival: true,
      }),
    });
    assert.strictEqual(createRes.status, 201, "Admin create product failed");
    assert.strictEqual(createRes.data.product.isPureVeg, true, "isPureVeg MUST be forced true!");
    createdProductId = createRes.data.product._id;

    // Verify 5 outlet inventory records auto-created
    const outletCount = await Outlet.countDocuments({ isActive: true });
    const invRows = await Inventory.find({ productId: createdProductId }).lean();
    assert.strictEqual(invRows.length, outletCount, "Inventory must be seeded for all active outlets");

    // Update product price
    const updRes = await reqJson(`/api/admin/products/${createdProductId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ discountPrice: 279 }),
    });
    assert.strictEqual(updRes.status, 200);
    assert.strictEqual(updRes.data.product.discountPrice, 279);

    // 8. Outlet-specific pricing & stock status verification
    const civilLines = await Outlet.findOne({ code: "RGBK-01" }).lean();
    const invPatch = await reqJson("/api/admin/inventory", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        outletId: civilLines._id,
        productId: createdProductId,
        stockQty: 5,
        outletPrice: 265,
        isAvailable: true,
      }),
    });
    assert.strictEqual(invPatch.status, 200);

    const routed = await reqJson(
      `/api/catalog/products/${createRes.data.product.slug}?lat=21.2428&lng=81.6512`
    );
    assert.strictEqual(routed.data.data.product.effectivePrice, 265, "Expected outlet-specific price 265");
    assert.strictEqual(routed.data.data.product.stockStatus, "LOW_STOCK", "Expected LOW_STOCK for qty 5");
    console.log("  [PASS] Outlet-specific pricing (₹265) & LOW_STOCK status verified");

    // Toggle availability
    const togRes = await reqJson(`/api/admin/products/${createdProductId}/toggle`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ isAvailable: false }),
    });
    assert.strictEqual(togRes.status, 200);
    assert.strictEqual(togRes.data.product.isAvailable, false);

    // Delete test product
    const delRes = await reqJson(`/api/admin/products/${createdProductId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(delRes.status, 200);
    createdProductId = null;
    console.log("  [PASS] Admin CRUD (Create/Force PureVeg/Update/Toggle/Delete) verified");

    console.log("\nALL PHASE 4 CATALOG, DISCOVERY & 5-OUTLET TESTS PASSED!");
  } finally {
    if (createdProductId) {
      await Product.deleteOne({ _id: createdProductId });
      await Inventory.deleteMany({ productId: createdProductId });
    }
    if (adminUser) await User.deleteOne({ _id: adminUser._id });
    if (customerUser) await User.deleteOne({ _id: customerUser._id });
    await mongoose.disconnect();
  }
};

run().catch(async (err) => {
  console.error("PHASE 4 TEST FAILED:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
