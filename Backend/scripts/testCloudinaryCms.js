/**
 * REAL Cloudinary + Hero Banner CMS End-to-End Verification Script
 * Tests all 9 steps against http://127.0.0.1:5055, MongoDB Atlas (rg_biryani_king),
 * and live Cloudinary account. Cleans up ALL temporary test assets & records!
 */
require("dotenv").config();
const mongoose = require("mongoose");
const assert = require("assert");
const cloudinary = require("../config/cloudinary");
const { connectMongo } = require("../config/mongo");
const { User, HeroBanner, MediaAsset } = require("../models/mongo");
const { generateAccessToken } = require("../utils/jwt");

const BASE = process.env.TEST_API_BASE || "http://127.0.0.1:5055";

// Valid 1x1 royal maroon PNG buffer (tiny real image, zero external downloads)
const TINY_PNG_1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);
const TINY_PNG_2 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mP8/5+hngEIGBlQAACfCAH94M+c9wAAAABJRU5ErkJggg==",
  "base64"
);

const uploadMultipart = async (token, buffer, filename, folder = "rg-biryani-king/banners") => {
  const form = new FormData();
  form.append("image", new Blob([buffer], { type: "image/png" }), filename);
  form.append("folder", folder);

  const res = await fetch(`${BASE}/api/cms/media/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};

const reqJson = async (path, opts = {}) => {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};

const run = async () => {
  await connectMongo();
  let admin = null;
  let bannerId = null;
  const assetIds = [];

  try {
    admin = await User.create({
      name: "CMS Live Tester",
      mobile: "9000099991",
      role: "super_admin",
      loginMethod: "mobile",
    });
    const token = generateAccessToken(admin);
    const auth = { Authorization: `Bearer ${token}` };

    // 1. Upload real image to Cloudinary via Backend API
    const up1 = await uploadMultipart(token, TINY_PNG_1, "rg-cms-test-1.png");
    assert.strictEqual(up1.status, 201, `Upload 1 failed: ${JSON.stringify(up1.data)}`);
    const asset1 = up1.data.asset;
    assetIds.push(asset1._id);
    assert(asset1.secureUrl.startsWith("https://res.cloudinary.com/"), "Expected real Cloudinary secure_url");
    console.log(`  [PASS] 1. Uploaded banner image to Cloudinary (${asset1.width}x${asset1.height}, ${asset1.bytes}B)`);

    // 2. Confirm image exists in live Cloudinary account
    const cloudCheck = await cloudinary.api.resource(asset1.publicId);
    assert.strictEqual(cloudCheck.public_id, asset1.publicId);
    console.log(`  [PASS] 2. Confirmed asset exists in Cloudinary (${cloudCheck.public_id})`);

    // 3. Confirm MongoDB Atlas stores MediaAsset
    const dbAsset = await MediaAsset.findById(asset1._id).lean();
    assert(dbAsset && dbAsset.secureUrl === asset1.secureUrl);
    console.log("  [PASS] 3. Confirmed MediaAsset persisted in MongoDB Atlas");

    // 4. Create & publish HeroBanner
    const bRes = await reqJson("/api/cms/banners", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        title: "Royal Test Hero Slide",
        subtitle: "Verified live Cloudinary banner",
        buttonText: "Order Pure Veg",
        buttonLink: "/menu",
        desktopImage: asset1.secureUrl,
        desktopPublicId: asset1.publicId,
        mobileImage: asset1.secureUrl,
        mobilePublicId: asset1.publicId,
        isActive: true,
        sortOrder: 1,
      }),
    });
    assert.strictEqual(bRes.status, 201);
    bannerId = bRes.data.banner._id;
    console.log("  [PASS] 4. Published HeroBanner in MongoDB Atlas");

    // 5. Verify it appears on public GET /api/cms/site
    const site1 = await reqJson("/api/cms/site");
    assert(site1.data.site.heroBanners.some((b) => String(b._id) === String(bannerId)));
    console.log("  [PASS] 5. Active banner visible on public GET /api/cms/site");

    // 6. Verify safe delete BLOCKS deleting in-use media (409)
    const blockDel = await reqJson(`/api/cms/media/${asset1._id}`, { method: "DELETE", headers: auth });
    assert.strictEqual(blockDel.status, 409, "Expected 409 when deleting in-use image");
    console.log("  [PASS] 6. Safe media delete blocked in-use image (409)");

    // 7. Edit text & Replace image with asset2
    const up2 = await uploadMultipart(token, TINY_PNG_2, "rg-cms-test-2.png");
    assert.strictEqual(up2.status, 201);
    const asset2 = up2.data.asset;
    assetIds.push(asset2._id);

    const patchRes = await reqJson(`/api/cms/banners/${bannerId}`, {
      method: "PATCH",
      headers: auth,
      body: JSON.stringify({
        title: "Royal Edited Hero Slide",
        desktopImage: asset2.secureUrl,
        desktopPublicId: asset2.publicId,
      }),
    });
    assert.strictEqual(patchRes.status, 200);
    assert.strictEqual(patchRes.data.banner.title, "Royal Edited Hero Slide");
    assert.strictEqual(patchRes.data.banner.desktopImage, asset2.secureUrl);
    console.log("  [PASS] 7. Banner text edited & desktop image replaced");

    // 8. Disable banner -> confirm removed from public /api/cms/site
    const disRes = await reqJson(`/api/cms/banners/${bannerId}`, {
      method: "PATCH",
      headers: auth,
      body: JSON.stringify({ isActive: false }),
    });
    assert.strictEqual(disRes.status, 200);
    const site2 = await reqJson("/api/cms/site");
    assert(!site2.data.site.heroBanners.some((b) => String(b._id) === String(bannerId)));
    console.log("  [PASS] 8. Disabled banner hidden from public homepage API");

    // 9. Delete unused banner & BOTH Cloudinary media assets cleanly
    const delB = await reqJson(`/api/cms/banners/${bannerId}`, { method: "DELETE", headers: auth });
    assert.strictEqual(delB.status, 200);
    bannerId = null;

    for (const id of assetIds) {
      const delM = await reqJson(`/api/cms/media/${id}`, { method: "DELETE", headers: auth });
      assert.strictEqual(delM.status, 200, `Failed deleting asset ${id}: ${JSON.stringify(delM.data)}`);
    }
    assetIds.length = 0;
    console.log("  [PASS] 9. Deleted test banner & BOTH test Cloudinary assets cleanly");

    console.log("\nALL 9 CLOUDINARY + HERO BANNER CMS LIVE TESTS PASSED!");
  } finally {
    if (bannerId) await HeroBanner.deleteOne({ _id: bannerId });
    for (const id of assetIds) {
      const a = await MediaAsset.findById(id).lean();
      if (a?.publicId) await cloudinary.uploader.destroy(a.publicId).catch(() => {});
      await MediaAsset.deleteOne({ _id: id });
    }
    if (admin) await User.deleteOne({ _id: admin._id });
    await mongoose.disconnect();
  }
};

run().catch(async (err) => {
  console.error("CLOUDINARY CMS TEST FAILED:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
