/**
 * Idempotent seed script for LoyaltyConfig (5 tiers) & 4 FranchisePackages (₹2L–₹5L).
 * Never overwrites existing customized packages or deletes any data.
 */
require("dotenv").config();
const mongoose = require("mongoose");
const { connectMongo } = require("../config/mongo");
const { LoyaltyConfig, FranchisePackage, WebsiteSettings } = require("../models/mongo");
const { DEFAULT_TIERS } = require("../controllers/loyaltyController");

const PACKAGES = [
  {
    name: "Starter Package",
    slug: "starter-package-2l",
    priceInr: 200000,
    tagline: "Compact pure veg cloud kitchen setup to launch quickly.",
    spaceRequired: "150–250 sq ft",
    staffRequired: "2 staff",
    setupTimeline: "15–20 days",
    sortOrder: 1,
    isAvailable: true,
    isPopular: false,
    includedEquipment: ["Commercial double burner", "Rice handi steamer", "Basic prep table"],
    kitchenSetup: ["Standard pure veg kitchen layout", "Exhaust guidance"],
    brandingMaterials: ["Digital menu kit", "Branded packaging starter set"],
    training: ["Recipe SOPs & hygiene training (5 days)"],
    initialInventory: ["Signature biryani masala kit", "Packaging boxes (200 sets)"],
    marketingSupport: ["Google Business profile setup guidance"],
    technicalSupport: ["Ordering dashboard onboarding"],
    benefits: ["100% Pure Veg brand license", "Low entry investment"],
    terms: "Illustrative editable starter package. Final scope confirmed in agreement. No guaranteed income/ROI claims.",
  },
  {
    name: "Growth Package",
    slug: "growth-package-3l",
    priceInr: 300000,
    tagline: "Ideal for delivery-first outlets serving busy city neighborhoods.",
    spaceRequired: "200–350 sq ft",
    staffRequired: "3 staff",
    setupTimeline: "20–25 days",
    sortOrder: 2,
    isAvailable: true,
    isPopular: true,
    includedEquipment: ["Commercial 3-burner range", "Deep freezer", "Handi station", "Dosa griddle"],
    kitchenSetup: ["Optimized delivery-flow kitchen layout", "Cold storage setup plan"],
    brandingMaterials: ["Outdoor glow board design", "Uniforms & branded boxes"],
    training: ["Complete recipe & kitchen ops training (7 days)"],
    initialInventory: ["Full masala & dry ingredient starter kit", "Packaging boxes (500 sets)"],
    marketingSupport: ["Launch social media creative kit", "Local listing setup"],
    technicalSupport: ["Live tracking & outlet admin panel access"],
    benefits: ["Expanded menu (Biryanis + Dosa/Idli)", "Dedicated onboarding support"],
    terms: "Illustrative editable package. Final scope confirmed in agreement. No guaranteed income/ROI claims.",
  },
  {
    name: "Premium Package",
    slug: "premium-package-4l",
    priceInr: 400000,
    tagline: "High-capacity express dine-in & takeaway royal outlet.",
    spaceRequired: "350–550 sq ft",
    staffRequired: "4–5 staff",
    setupTimeline: "25–35 days",
    sortOrder: 3,
    isAvailable: true,
    isPopular: false,
    includedEquipment: ["Full commercial kitchen suite", "Refrigeration unit", "Beverage/Lassi blender", "Display counter"],
    kitchenSetup: ["Express dine-in + cloud kitchen layout"],
    brandingMaterials: ["Interior signage package", "Staff uniforms", "Menu boards"],
    furniture: ["Basic takeaway & counter seating guidance"],
    training: ["Chef & manager training (10 days)"],
    initialInventory: ["Extended launch stock & packaging (800 sets)"],
    marketingSupport: ["Launch campaign creatives & local promo plan"],
    technicalSupport: ["Full multi-role POS, inventory & analytics dashboard"],
    benefits: ["Full Pure Veg menu + Thalis + Lassi", "Ongoing operations check-ins"],
    terms: "Illustrative editable package. Final scope confirmed in agreement. No guaranteed income/ROI claims.",
  },
  {
    name: "Royal Package",
    slug: "royal-package-5l",
    priceInr: 500000,
    tagline: "Flagship RG Biryani King dine-in & delivery hub.",
    spaceRequired: "550–900 sq ft",
    staffRequired: "6–8 staff",
    setupTimeline: "30–45 days",
    sortOrder: 4,
    isAvailable: true,
    isPopular: false,
    includedEquipment: ["Heavy-duty multi-burner line", "Tandoor/griddle setup", "Dual chillers", "Full prep line"],
    kitchenSetup: ["Flagship dine-in + high-volume dispatch zone"],
    brandingMaterials: ["Complete royal maroon & gold interior branding kit"],
    furniture: ["Dine-in layout & royal seating guidance"],
    training: ["Full staff + manager + delivery ops training (14 days)"],
    initialInventory: ["Comprehensive launch inventory & packaging (1,200 sets)"],
    marketingSupport: ["Grand opening campaign kit & priority digital promotions"],
    technicalSupport: ["Priority support, live rider tracking & custom outlet analytics"],
    benefits: ["Complete flagship experience", "Priority menu upgrades & territory support"],
    terms: "Illustrative editable package. Final scope confirmed in agreement. No guaranteed income/ROI claims.",
  },
];

const run = async () => {
  await connectMongo();

  await LoyaltyConfig.updateOne(
    { key: "default" },
    { $setOnInsert: { key: "default", tiers: DEFAULT_TIERS } },
    { upsert: true }
  );
  console.log("Verified LoyaltyConfig (5 tiers).");

  for (const pkg of PACKAGES) {
    await FranchisePackage.updateOne(
      { slug: pkg.slug },
      { $setOnInsert: pkg },
      { upsert: true }
    );
  }
  console.log(`Verified ${PACKAGES.length} FranchisePackages (₹2L–₹5L).`);

  await WebsiteSettings.updateOne(
    { key: "default" },
    {
      $set: {
        "deliveryPricing.taxFlatInr": 2,
        "deliveryPricing.packagingFeeInr": 5,
      },
    },
    { upsert: true }
  );
  console.log("Verified WebsiteSettings deliveryPricing (Tax: ₹2, Packaging: ₹5).");

  await mongoose.disconnect();
  console.log("BUSINESS MODULES SEED COMPLETE.");
};

run().catch(async (err) => {
  console.error("SEED FAILED:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
