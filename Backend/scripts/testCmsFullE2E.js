require("dotenv").config();
const mongoose = require("mongoose");
const assert = require("assert");
const cloudinary = require("../config/cloudinary");
const { connectMongo } = require("../config/mongo");
const {
  User,
  HeroBanner,
  HomepageSection,
  WebsiteSettings,
  MediaAsset,
  PromotionalCampaign,
} = require("../models/mongo");
const { generateAccessToken } = require("../utils/jwt");

const BASE = process.env.TEST_API_BASE || "http://127.0.0.1:5055";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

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

  let tempAdmin = null;
  let admin = await User.findOne({ role: "super_admin", isActive: true, isBlocked: false }).lean();
  if (!admin) {
    tempAdmin = await User.create({
      name: "RG CMS Verify Admin",
      mobile: "9000099988",
      role: "super_admin",
      loginMethod: "mobile",
      isActive: true,
    });
    admin = tempAdmin;
    console.log("  [INFO] No existing super_admin found — created temporary verification admin.");
  } else {
    console.log(`  [INFO] Using existing super_admin (${admin.name || admin._id}).`);
  }

  const token = generateAccessToken(admin);
  const auth = { Authorization: `Bearer ${token}` };
  const bannerIds = [];
  const assetIds = [];
  let campaignId = null;
  let originalSettings = null;
  let toggledSection = null;

  try {
    // 1. Real Cloudinary upload
    const fd = new FormData();
    fd.append("image", new Blob([TINY_PNG], { type: "image/png" }), "rg-e2e-verify.png");
    fd.append("folder", "rg-biryani-king/banners");
    const upRes = await fetch(`${BASE}/api/cms/media/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${auth.Authorization.split(" ")[1]}` },
      body: fd,
    });
    const upData = await upRes.json();
    assert.strictEqual(upRes.status, 201, `Upload failed: ${JSON.stringify(upData)}`);
    const asset = upData.asset;
    assetIds.push(asset._id);
    const cloudInfo = await cloudinary.api.resource(asset.publicId);
    assert.strictEqual(cloudInfo.public_id, asset.publicId);
    console.log(`  [PASS] 1. Cloudinary upload & remote resource verified (${asset.publicId})`);

    // 2. Create 2 active ordered banners + 1 EXPIRED banner
    const b1 = await reqJson("/api/cms/banners", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        title: "Slide Two",
        subtitle: "Lower priority test",
        buttonText: "Menu",
        buttonLink: "/menu",
        desktopImage: asset.secureUrl,
        desktopPublicId: asset.publicId,
        mobileImage: asset.secureUrl,
        mobilePublicId: asset.publicId,
        sortOrder: 2,
        isActive: true,
      }),
    });
    const b2 = await reqJson("/api/cms/banners", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        title: "Slide One",
        subtitle: "Top priority test",
        buttonText: "Order Now",
        buttonLink: "/menu",
        desktopImage: asset.secureUrl,
        desktopPublicId: asset.publicId,
        mobileImage: asset.secureUrl,
        mobilePublicId: asset.publicId,
        sortOrder: 1,
        isActive: true,
      }),
    });
    const bExpired = await reqJson("/api/cms/banners", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        title: "Expired Slide",
        buttonLink: "/menu",
        isActive: true,
        expiresAt: new Date(Date.now() - 86400000).toISOString(),
      }),
    });
    assert.strictEqual(b1.status, 201);
    assert.strictEqual(b2.status, 201);
    assert.strictEqual(bExpired.status, 201);
    bannerIds.push(b1.data.banner._id, b2.data.banner._id, bExpired.data.banner._id);

    const site = await reqJson("/api/cms/site");
    const activeTitles = site.data.site.heroBanners.map((b) => b.title);
    assert(activeTitles.includes("Slide One") && activeTitles.includes("Slide Two"), "Active slides missing");
    assert(!activeTitles.includes("Expired Slide"), "Expired slide MUST NOT appear publicly!");
    assert(activeTitles.indexOf("Slide One") < activeTitles.indexOf("Slide Two"), "sortOrder mismatch");
    console.log("  [PASS] 2. Multiple banners ordering & expired-banner scheduling verified");

    // 3. Safe delete blocks in-use media
    const blocked = await reqJson(`/api/cms/media/${asset._id}`, { method: "DELETE", headers: auth });
    assert.strictEqual(blocked.status, 409);
    console.log("  [PASS] 3. Safe media delete blocked in-use image (409)");

    // 4. Homepage Section visibility toggle & restore
    const secList = await reqJson("/api/cms/sections", { headers: auth });
    const targetSec = secList.data.sections.find((s) => s.key === "testimonials");
    toggledSection = { id: targetSec._id, prev: targetSec.isVisible };
    await reqJson(`/api/cms/sections/${targetSec._id}`, {
      method: "PATCH",
      headers: auth,
      body: JSON.stringify({ isVisible: !targetSec.isVisible }),
    });
    const siteAfterSec = await reqJson("/api/cms/site");
    const updatedSec = siteAfterSec.data.site.sections.find((s) => s.key === "testimonials");
    assert.strictEqual(updatedSec.isVisible, !toggledSection.prev);
    console.log("  [PASS] 4. Homepage section visibility toggle verified on /api/cms/site");

    // 5. Promotional campaign create & public visibility
    const cRes = await reqJson("/api/cms/campaigns", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        title: "Weekend Biryani Fest",
        subtitle: "Flat 20% off",
        couponCode: "ROYAL20",
        isActive: true,
      }),
    });
    assert.strictEqual(cRes.status, 201);
    campaignId = cRes.data.campaign._id;
    const siteCamp = await reqJson("/api/cms/site");
    assert(siteCamp.data.site.campaigns.some((c) => String(c._id) === String(campaignId)));
    console.log("  [PASS] 5. Promotional campaign persisted & returned publicly");

    // 6. Website Settings update (announcement bar, contact, social) & restore
    const prevSet = await reqJson("/api/cms/settings", { headers: auth });
    originalSettings = prevSet.data.settings;
    await reqJson("/api/cms/settings", {
      method: "PATCH",
      headers: auth,
      body: JSON.stringify({
        announcementBar: { enabled: true, text: "Free Delivery above ₹499!", link: "/menu" },
        contactPhone: "+91 98000 00101",
      }),
    });
    const siteSet = await reqJson("/api/cms/site");
    assert.strictEqual(siteSet.data.site.settings.announcementBar.enabled, true);
    assert.strictEqual(siteSet.data.site.settings.contactPhone, "+91 98000 00101");
    console.log("  [PASS] 6. Website settings (announcement bar & contact) verified");

    // 7. RBAC guard: unauthenticated request to /api/cms/banners returns 401
    const unauth = await reqJson("/api/cms/banners");
    assert.strictEqual(unauth.status, 401);
    console.log("  [PASS] 7. Unauthenticated CMS admin endpoint blocked (401)");

    console.log("\nALL 7 E2E ADMIN CMS & CLOUDINARY CHECKS PASSED!");
  } finally {
    if (toggledSection) {
      await HomepageSection.updateOne({ _id: toggledSection.id }, { $set: { isVisible: toggledSection.prev } });
    }
    if (originalSettings) {
      await WebsiteSettings.updateOne(
        { key: "default" },
        {
          $set: {
            announcementBar: originalSettings.announcementBar,
            contactPhone: originalSettings.contactPhone,
          },
        }
      );
    }
    if (campaignId) await PromotionalCampaign.deleteOne({ _id: campaignId });
    for (const id of bannerIds) await HeroBanner.deleteOne({ _id: id });
    for (const id of assetIds) {
      const a = await MediaAsset.findById(id).lean();
      if (a?.publicId) await cloudinary.uploader.destroy(a.publicId).catch(() => {});
      await MediaAsset.deleteOne({ _id: id });
    }
    if (tempAdmin) await User.deleteOne({ _id: tempAdmin._id });
    await mongoose.disconnect();
  }
};

run().catch(async (err) => {
  console.error("E2E CMS TEST FAILED:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
