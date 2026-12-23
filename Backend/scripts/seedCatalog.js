/**
 * Idempotent seed script for RG Biryani King catalog (Local MongoDB).
 * Seeds: 12 Pure Veg categories, 12 signature dishes, 5 city outlets, 3 active coupons.
 * Does NOT create fake customer accounts or fake reviews.
 */
const mongoose = require("mongoose");
const { connectMongo } = require("../config/mongo");
const { Category, Product, Outlet, Coupon, Inventory } = require("../models/mongo");

const CATEGORIES = [
  { name: "Paneer Biryani", slug: "paneer-biryani", description: "Slow-cooked saffron rice layered with marinated malai paneer.", image: "/images/hero-biryani.png", sortOrder: 1 },
  { name: "Mushroom Biryani", slug: "mushroom-biryani", description: "Earthy button mushrooms tossed in aromatic royal spices.", image: "/images/biryani-bowl.png", sortOrder: 2 },
  { name: "Ghee Biryani", slug: "ghee-biryani", description: "Fragrant basmati slow-sealed with pure desi cow ghee.", image: "/images/biryani-bowl.png", sortOrder: 3 },
  { name: "Butter Biryani", slug: "butter-biryani", description: "Creamy, mildly spiced butter-roasted veg dum biryani.", image: "/images/hero-biryani.png", sortOrder: 4 },
  { name: "Mix Veg Biryani", slug: "mix-veg-biryani", description: "Garden-fresh seasonal vegetables in heirloom dum masala.", image: "/images/biryani-bowl.png", sortOrder: 5 },
  { name: "Soya Biryani", slug: "soya-biryani", description: "Protein-rich royal soya chaap dum biryani.", image: "/images/hero-biryani.png", sortOrder: 6 },
  { name: "Dosa", slug: "dosa", description: "Crisp golden fermented crepes with fresh chutneys.", image: "/images/south-indian.png", sortOrder: 7 },
  { name: "Idli", slug: "idli", description: "Soft steamed rice cakes with piping-hot sambar.", image: "/images/south-indian.png", sortOrder: 8 },
  { name: "Lassi", slug: "lassi", description: "Thick churned royal curd drinks with saffron & rose.", image: "/images/thali-lassi.png", sortOrder: 9 },
  { name: "Beverages", slug: "beverages", description: "Refreshing coolers, chaas, and spiced royal drinks.", image: "/images/thali-lassi.png", sortOrder: 10 },
  { name: "Combos", slug: "combos", description: "Curated feast boxes built for solo cravings & families.", image: "/images/hero-biryani.png", sortOrder: 11 },
  { name: "Special Thalis", slug: "special-thalis", description: "Grand pure vegetarian royal brass platters.", image: "/images/thali-lassi.png", sortOrder: 12 },
];

const OUTLETS = [
  {
    name: "RG Biryani King — Civil Lines",
    code: "RGBK-01",
    slug: "civil-lines",
    phone: "+91 98000 00101",
    email: "civillines@rgbiryaniking.com",
    addressLine: "Plot 12, Royal Plaza, Civil Lines",
    area: "Civil Lines",
    city: "Raipur",
    pincode: "492001",
    location: { type: "Point", coordinates: [81.6512, 21.2428] },
    deliveryRadiusKm: 8,
    avgPrepTimeMins: 22,
    openingTime: "10:00",
    closingTime: "23:30",
    isOpen: true,
    isAcceptingOrders: true,
    rating: 4.8,
  },
  {
    name: "RG Biryani King — Shankar Nagar",
    code: "RGBK-02",
    slug: "shankar-nagar",
    phone: "+91 98000 00102",
    email: "shankarnagar@rgbiryaniking.com",
    addressLine: "Sector 2, Main Market Road, Shankar Nagar",
    area: "Shankar Nagar",
    city: "Raipur",
    pincode: "492007",
    location: { type: "Point", coordinates: [81.6708, 21.2584] },
    deliveryRadiusKm: 8,
    avgPrepTimeMins: 24,
    openingTime: "10:30",
    closingTime: "23:30",
    isOpen: true,
    isAcceptingOrders: true,
    rating: 4.7,
  },
  {
    name: "RG Biryani King — Pandri",
    code: "RGBK-03",
    slug: "pandri",
    phone: "+91 98000 00103",
    email: "pandri@rgbiryaniking.com",
    addressLine: "Near Cloth Market Gate, Pandri",
    area: "Pandri",
    city: "Raipur",
    pincode: "492004",
    location: { type: "Point", coordinates: [81.6555, 21.2551] },
    deliveryRadiusKm: 7,
    avgPrepTimeMins: 20,
    openingTime: "10:00",
    closingTime: "23:00",
    isOpen: true,
    isAcceptingOrders: true,
    rating: 4.7,
  },
  {
    name: "RG Biryani King — Telibandha",
    code: "RGBK-04",
    slug: "telibandha",
    phone: "+91 98000 00104",
    email: "telibandha@rgbiryaniking.com",
    addressLine: "Marine Drive Square, Telibandha",
    area: "Telibandha",
    city: "Raipur",
    pincode: "492006",
    location: { type: "Point", coordinates: [81.6637, 21.2339] },
    deliveryRadiusKm: 9,
    avgPrepTimeMins: 25,
    openingTime: "10:30",
    closingTime: "23:59",
    isOpen: true,
    isAcceptingOrders: true,
    rating: 4.9,
  },
  {
    name: "RG Biryani King — Tatibandh",
    code: "RGBK-05",
    slug: "tatibandh",
    phone: "+91 98000 00105",
    email: "tatibandh@rgbiryaniking.com",
    addressLine: "GE Road Junction, Tatibandh",
    area: "Tatibandh",
    city: "Raipur",
    pincode: "492099",
    location: { type: "Point", coordinates: [81.5844, 21.2611] },
    deliveryRadiusKm: 9,
    avgPrepTimeMins: 26,
    openingTime: "10:30",
    closingTime: "23:00",
    isOpen: true,
    isAcceptingOrders: true,
    rating: 4.6,
  },
];

const PRODUCTS = [
  {
    name: "Royal Paneer Dum Biryani",
    slug: "royal-paneer-dum-biryani",
    categorySlug: "paneer-biryani",
    description: "Signature handi-sealed saffron basmati layered with char-grilled malai paneer, crispy birista, mint & royal raita.",
    ingredients: ["Aged Basmati Rice", "Malai Paneer", "Pure Desi Ghee", "Kashmiri Saffron", "Mint & Coriander", "Royal Garam Masala"],
    images: ["/images/hero-biryani.png"],
    price: 299,
    discountPrice: 249,
    spiceLevel: "Medium",
    servingSize: "Serves 1-2",
    prepTimeMins: 22,
    tags: ["bestseller", "handi", "paneer", "saffron", "dum"],
    isBestseller: true,
    isPopular: true,
    isRecommended: true,
    rating: 4.9,
    ratingCount: 412,
  },
  {
    name: "Shahi Mushroom Dum Biryani",
    slug: "shahi-mushroom-dum-biryani",
    categorySlug: "mushroom-biryani",
    description: "Juicy button mushrooms slow-roasted with whole spices and folded into fragrant saffron basmati rice.",
    ingredients: ["Basmati Rice", "Button Mushrooms", "Cashews", "Caramelized Onions", "Whole Spices"],
    images: ["/images/biryani-bowl.png"],
    price: 279,
    discountPrice: 229,
    spiceLevel: "Medium",
    servingSize: "Serves 1-2",
    prepTimeMins: 20,
    tags: ["bestseller", "mushroom", "dum", "aromatic"],
    isBestseller: true,
    isPopular: true,
    isRecommended: false,
    rating: 4.8,
    ratingCount: 289,
  },
  {
    name: "Desi Ghee Nawabi Biryani",
    slug: "desi-ghee-nawabi-biryani",
    categorySlug: "ghee-biryani",
    description: "Rich royal biryani infused with A2 desi cow ghee, toasted dry fruits, and aromatic kewra essence.",
    ingredients: ["Aged Basmati", "Pure Desi Ghee", "Raisins", "Almonds", "Saffron"],
    images: ["/images/biryani-bowl.png"],
    price: 319,
    discountPrice: 269,
    spiceLevel: "Mild",
    servingSize: "Serves 1-2",
    prepTimeMins: 22,
    tags: ["ghee", "nawabi", "royal", "mild"],
    isBestseller: true,
    isPopular: true,
    isRecommended: true,
    rating: 4.9,
    ratingCount: 318,
  },
  {
    name: "Butter Paneer Handi Biryani",
    slug: "butter-paneer-handi-biryani",
    categorySlug: "butter-biryani",
    description: "Velvety makhani paneer cooked in pure butter and layered with spiced basmati rice for melt-in-mouth comfort.",
    ingredients: ["Basmati Rice", "Paneer", "White Butter", "Tomato Makhani Gravy", "Kasuri Methi"],
    images: ["/images/hero-biryani.png"],
    price: 309,
    discountPrice: 259,
    spiceLevel: "Mild",
    servingSize: "Serves 1-2",
    prepTimeMins: 22,
    tags: ["butter", "makhani", "paneer", "creamy"],
    isBestseller: true,
    isPopular: false,
    isRecommended: true,
    rating: 4.8,
    ratingCount: 241,
  },
  {
    name: "Subz Mix Veg Dum Biryani",
    slug: "subz-mix-veg-dum-biryani",
    categorySlug: "mix-veg-biryani",
    description: "Colorful heirloom vegetables layered with freshly ground dum spices, mint, and golden fried onions.",
    ingredients: ["Basmati Rice", "Carrots", "Green Peas", "Beans", "Cauliflower", "Mint"],
    images: ["/images/biryani-bowl.png"],
    price: 229,
    discountPrice: 189,
    spiceLevel: "Medium",
    servingSize: "Serves 1-2",
    prepTimeMins: 18,
    tags: ["mix veg", "classic", "value"],
    isBestseller: false,
    isPopular: true,
    isRecommended: false,
    rating: 4.6,
    ratingCount: 196,
  },
  {
    name: "Soya Chaap Royal Biryani",
    slug: "soya-chaap-royal-biryani",
    categorySlug: "soya-biryani",
    description: "Tandoor-charred soya chaap chunks tossed in smoky masala and sealed inside aromatic long-grain rice.",
    ingredients: ["Basmati Rice", "Soya Chaap", "Hung Curd", "Tandoori Spices", "Mint"],
    images: ["/images/hero-biryani.png"],
    price: 259,
    discountPrice: 219,
    spiceLevel: "Spicy",
    servingSize: "Serves 1-2",
    prepTimeMins: 22,
    tags: ["soya", "protein", "spicy", "tandoori"],
    isBestseller: true,
    isPopular: true,
    isRecommended: false,
    rating: 4.7,
    ratingCount: 214,
  },
  {
    name: "Crisp Mysore Masala Dosa",
    slug: "crisp-mysore-masala-dosa",
    categorySlug: "dosa",
    description: "Golden fermented crepe glazed with spicy red garlic-free chutney, stuffed with spiced potato bhaji.",
    ingredients: ["Rice & Urad Batter", "Spiced Potato", "Pure Ghee", "Coconut Chutney", "Sambar"],
    images: ["/images/south-indian.png"],
    price: 169,
    discountPrice: 139,
    spiceLevel: "Medium",
    servingSize: "Serves 1",
    prepTimeMins: 15,
    tags: ["dosa", "south indian", "crispy", "breakfast"],
    isBestseller: true,
    isPopular: true,
    isRecommended: true,
    rating: 4.8,
    ratingCount: 175,
  },
  {
    name: "Ghee Podi Button Idli",
    slug: "ghee-podi-button-idli",
    categorySlug: "idli",
    description: "Fluffy steamed rice idlis tossed in warm desi ghee and roasted lentil gunpowder podi.",
    ingredients: ["Steamed Idlis", "Pure Ghee", "Gunpowder Podi", "Coconut Chutney", "Sambar"],
    images: ["/images/south-indian.png"],
    price: 149,
    discountPrice: 119,
    spiceLevel: "Medium",
    servingSize: "Serves 1",
    prepTimeMins: 12,
    tags: ["idli", "ghee", "south indian", "light"],
    isBestseller: false,
    isPopular: false,
    isRecommended: true,
    rating: 4.7,
    ratingCount: 132,
  },
  {
    name: "Royal Kesar Pista Lassi",
    slug: "royal-kesar-pista-lassi",
    categorySlug: "lassi",
    description: "Thick hand-churned sweet curd infused with Kashmiri saffron strands, roasted pistachios, and rose petals.",
    ingredients: ["Fresh Curd", "Kashmiri Saffron", "Pistachios", "Cardamom", "Rose Petals"],
    images: ["/images/thali-lassi.png"],
    price: 119,
    discountPrice: 99,
    spiceLevel: "Mild",
    servingSize: "300 ml",
    prepTimeMins: 6,
    tags: ["lassi", "saffron", "cold", "drink"],
    isBestseller: true,
    isPopular: false,
    isRecommended: true,
    rating: 4.9,
    ratingCount: 263,
  },
  {
    name: "Spiced Royal Masala Chaas",
    slug: "spiced-royal-masala-chaas",
    categorySlug: "beverages",
    description: "Chilled buttermilk tempered with roasted cumin, fresh mint, and black salt — the perfect biryani companion.",
    ingredients: ["Buttermilk", "Roasted Jeera", "Fresh Mint", "Black Salt"],
    images: ["/images/thali-lassi.png"],
    price: 69,
    discountPrice: 59,
    spiceLevel: "Mild",
    servingSize: "300 ml",
    prepTimeMins: 5,
    tags: ["beverage", "chaas", "cooler", "mint"],
    isBestseller: false,
    isPopular: false,
    isRecommended: false,
    rating: 4.6,
    ratingCount: 109,
  },
  {
    name: "Royal Family Biryani Feast",
    slug: "royal-family-biryani-feast",
    categorySlug: "combos",
    description: "2 Handi Veg Biryanis, Paneer Starter, 4 Gulab Jamuns, Mirchi Salan, Raita & 2 Kesar Lassis.",
    ingredients: ["Paneer Biryani", "Mushroom Biryani", "Raita", "Salan", "Gulab Jamun", "Kesar Lassi"],
    images: ["/images/hero-biryani.png"],
    price: 899,
    discountPrice: 749,
    spiceLevel: "Medium",
    servingSize: "Serves 4",
    prepTimeMins: 28,
    tags: ["combo", "family", "party", "value"],
    isBestseller: true,
    isPopular: true,
    isRecommended: false,
    rating: 4.9,
    ratingCount: 184,
  },
  {
    name: "Maharaja Pure Veg Thali",
    slug: "maharaja-pure-veg-thali",
    categorySlug: "special-thalis",
    description: "A royal platter with Veg Dum Biryani, Paneer Butter Masala, Dal Makhani, 2 Butter Naans, Raita, Papad & Sweet.",
    ingredients: ["Veg Biryani", "Paneer Butter Masala", "Dal Makhani", "Butter Naan", "Raita", "Gulab Jamun"],
    images: ["/images/thali-lassi.png"],
    price: 399,
    discountPrice: 349,
    spiceLevel: "Medium",
    servingSize: "Serves 1-2",
    prepTimeMins: 25,
    tags: ["thali", "maharaja", "royal", "complete meal"],
    isBestseller: true,
    isPopular: true,
    isRecommended: true,
    rating: 4.9,
    ratingCount: 302,
  },
];

const COUPONS = [
  {
    code: "ROYAL20",
    title: "Flat 20% Off Royal Feast",
    description: "Valid on all pure veg biryanis, combos & thalis above ₹399.",
    discountType: "PERCENTAGE",
    discountValue: 20,
    maxDiscountAmount: 150,
    minCartValue: 399,
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    isActive: true,
  },
  {
    code: "FIRSTBITE",
    title: "₹100 Off First Order",
    description: "Welcome gift for new RG Biryani King guests on orders above ₹299.",
    discountType: "FIXED",
    discountValue: 100,
    minCartValue: 299,
    firstOrderOnly: true,
    expiresAt: new Date(Date.now() + 120 * 24 * 60 * 60 * 1000),
    isActive: true,
  },
  {
    code: "FAMILY150",
    title: "Save ₹150 on Family Combos",
    description: "Celebrate together with ₹150 off orders above ₹799.",
    discountType: "FIXED",
    discountValue: 150,
    minCartValue: 799,
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    isActive: true,
  },
];

const run = async () => {
  const conn = await connectMongo();
  if (!conn) {
    throw new Error("Could not connect to local MongoDB for seeding.");
  }

  const categoryMap = new Map();
  for (const cat of CATEGORIES) {
    const doc = await Category.findOneAndUpdate(
      { slug: cat.slug },
      { $set: cat },
      { upsert: true, new: true }
    );
    categoryMap.set(cat.slug, doc._id);
  }
  console.log(`Seeded ${categoryMap.size} categories.`);

  const outletDocs = [];
  for (const outlet of OUTLETS) {
    const doc = await Outlet.findOneAndUpdate(
      { code: outlet.code },
      { $set: outlet },
      { upsert: true, new: true }
    );
    outletDocs.push(doc);
  }
  console.log(`Seeded ${outletDocs.length} outlets.`);

  const productDocs = [];
  for (const prod of PRODUCTS) {
    const { categorySlug, ...rest } = prod;
    const doc = await Product.findOneAndUpdate(
      { slug: prod.slug },
      { $set: { ...rest, categoryId: categoryMap.get(categorySlug), isPureVeg: true } },
      { upsert: true, new: true }
    );
    productDocs.push(doc);
  }
  console.log(`Seeded ${productDocs.length} products.`);

  // Ensure every outlet has inventory entries for every product
  let invCount = 0;
  for (const outlet of outletDocs) {
    for (const product of productDocs) {
      await Inventory.updateOne(
        { outletId: outlet._id, productId: product._id },
        { $setOnInsert: { stockQty: 40, lowStockThreshold: 8, isAvailable: true } },
        { upsert: true }
      );
      invCount += 1;
    }
  }
  console.log(`Verified ${invCount} outlet inventory records.`);

  for (const coupon of COUPONS) {
    await Coupon.findOneAndUpdate(
      { code: coupon.code },
      { $set: coupon },
      { upsert: true, new: true }
    );
  }
  console.log(`Seeded ${COUPONS.length} promotional coupons.`);

  await mongoose.disconnect();
  console.log("CATALOG SEED COMPLETE.");
};

run().catch(async (err) => {
  console.error("SEED ERROR:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
