const mongoose = require("mongoose");
const { Category, Product, Outlet, Coupon, Review, Inventory } = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");

const POPULAR_SEARCHES = [
  "Paneer Biryani",
  "Mushroom Biryani",
  "Ghee Biryani",
  "Masala Dosa",
  "Kesar Lassi",
  "Maharaja Thali",
  "Soya Chaap",
  "Family Combo",
];

const haversineKm = (lat1, lon1, lat2, lon2) => {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
};

const resolveNearestOutlet = async (lat, lng) => {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const outlets = await Outlet.find({ isActive: true }).lean();
  if (!outlets.length) return null;

  const ranked = outlets
    .map((o) => {
      const [oLng, oLat] = o.location?.coordinates || [0, 0];
      const distanceKm = Number(haversineKm(lat, lng, oLat, oLng).toFixed(2));
      const withinRadius = distanceKm <= (o.deliveryRadiusKm || 7);
      return { ...o, distanceKm, withinRadius };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return (
    ranked.find((o) => o.isOpen && o.isAcceptingOrders && o.withinRadius) ||
    ranked[0] ||
    null
  );
};

const enrichProductsWithOutlet = async (products, outlet) => {
  if (!outlet || !products.length) return products;
  const productIds = products.map((p) => p._id);
  const invRows = await Inventory.find({
    outletId: outlet._id,
    productId: { $in: productIds },
  }).lean();

  const invMap = new Map(invRows.map((r) => [String(r.productId), r]));

  return products.map((p) => {
    const inv = invMap.get(String(p._id));
    const stockQty = inv ? inv.stockQty : 0;
    const isOutletAvailable = inv
      ? Boolean(inv.isAvailable && stockQty > 0 && p.isAvailable)
      : Boolean(p.isAvailable);
    const effectivePrice =
      inv?.outletPrice != null ? inv.outletPrice : p.discountPrice ?? p.price;

    return {
      ...p,
      effectivePrice,
      outletPrice: inv?.outletPrice ?? null,
      outletAvailable: isOutletAvailable,
      stockQty,
      stockStatus: !isOutletAvailable
        ? "OUT_OF_STOCK"
        : stockQty <= (inv?.lowStockThreshold ?? 8)
        ? "LOW_STOCK"
        : "IN_STOCK",
      routedOutlet: {
        id: outlet._id,
        area: outlet.area,
        code: outlet.code,
        distanceKm: outlet.distanceKm,
      },
    };
  });
};

const getHomeData = async (_req, res, next) => {
  try {
    const now = new Date();
    const [categories, bestsellers, popular, recommended, offers, upcomingOffers, outlets, reviewDocs] =
      await Promise.all([
        Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
        Product.find({ isAvailable: true, isBestseller: true })
          .populate("categoryId", "name slug")
          .sort({ rating: -1 })
          .limit(8)
          .lean(),
        Product.find({ isAvailable: true, isPopular: true })
          .populate("categoryId", "name slug")
          .sort({ ratingCount: -1 })
          .limit(6)
          .lean(),
        Product.find({ isAvailable: true, isRecommended: true })
          .populate("categoryId", "name slug")
          .limit(6)
          .lean(),
        Coupon.find({
          isActive: true,
          $or: [{ startsAt: null }, { startsAt: { $lte: now } }],
          expiresAt: { $gt: now },
        })
          .sort({ createdAt: -1 })
          .limit(6)
          .lean(),
        Coupon.find({
          isActive: true,
          startsAt: { $gt: now },
        })
          .sort({ startsAt: 1 })
          .limit(4)
          .lean(),
        Outlet.find({ isActive: true }).sort({ name: 1 }).lean(),
        Review.find({ isApproved: true })
          .populate("userId", "name profilePhoto")
          .sort({ createdAt: -1 })
          .limit(6)
          .lean(),
      ]);

    const testimonials = reviewDocs.map((r) => ({
      id: r._id,
      name: r.userId?.name || "Verified Guest",
      avatar: r.userId?.profilePhoto || null,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
    }));

    return sendSuccess(res, {
      data: {
        categories,
        bestsellers,
        popular,
        recommended,
        offers,
        upcomingOffers,
        outlets,
        testimonials,
        popularSearches: POPULAR_SEARCHES,
        stats: {
          pureVegPercent: 100,
          outletCount: outlets.length || 5,
          categoryCount: categories.length,
          avgDeliveryMins: 28,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

const getProducts = async (req, res, next) => {
  try {
    const {
      q = "",
      category = "",
      minPrice,
      maxPrice,
      spiceLevel,
      bestseller,
      newArrival,
      discounted,
      sort = "popularity",
      lat,
      lng,
      page = 1,
      limit = 24,
    } = req.query;

    const filter = { isPureVeg: true, isAvailable: true };

    // Category filter (by slug)
    if (category && category !== "all") {
      const catDoc = await Category.findOne({ slug: String(category).toLowerCase() }).lean();
      if (!catDoc) {
        return sendSuccess(res, {
          data: {
            products: [],
            total: 0,
            page: 1,
            totalPages: 0,
            routedOutlet: null,
            popularSearches: POPULAR_SEARCHES,
          },
        });
      }
      filter.categoryId = catDoc._id;
    }

    // Search by product name, description, tags, ingredients, or matching category name
    const trimmedQ = String(q || "").trim();
    if (trimmedQ) {
      const safePattern = trimmedQ.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(safePattern, "i");
      const matchedCats = await Category.find({ name: regex }).select("_id").lean();
      const catIds = matchedCats.map((c) => c._id);

      filter.$or = [
        { name: regex },
        { description: regex },
        { tags: regex },
        { ingredients: regex },
        ...(catIds.length ? [{ categoryId: { $in: catIds } }] : []),
      ];
    }

    // Price range filter (uses effective price via $or on discountPrice / price)
    const minP = minPrice !== undefined && minPrice !== "" ? Number(minPrice) : null;
    const maxP = maxPrice !== undefined && maxPrice !== "" ? Number(maxPrice) : null;
    if (Number.isFinite(minP) || Number.isFinite(maxP)) {
      const priceRange = {};
      if (Number.isFinite(minP)) priceRange.$gte = minP;
      if (Number.isFinite(maxP)) priceRange.$lte = maxP;

      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { discountPrice: { ...priceRange, $ne: null } },
          { discountPrice: null, price: priceRange },
        ],
      });
    }

    if (spiceLevel && spiceLevel !== "all") {
      filter.spiceLevel = String(spiceLevel);
    }
    if (bestseller === "true") {
      filter.isBestseller = true;
    }
    if (newArrival === "true") {
      filter.isNewArrival = true;
    }
    if (discounted === "true") {
      filter.$and = filter.$and || [];
      filter.$and.push({
        $expr: {
          $and: [
            { $ne: ["$discountPrice", null] },
            { $lt: ["$discountPrice", "$price"] },
          ],
        },
      });
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(60, Math.max(1, parseInt(limit, 10) || 24));
    const skip = (pageNum - 1) * limitNum;

    let sortObj = { ratingCount: -1, rating: -1 };
    switch (sort) {
      case "price_asc":
        sortObj = { discountPrice: 1, price: 1 };
        break;
      case "price_desc":
        sortObj = { discountPrice: -1, price: -1 };
        break;
      case "rating":
        sortObj = { rating: -1, ratingCount: -1 };
        break;
      case "newest":
        sortObj = { isNewArrival: -1, createdAt: -1 };
        break;
      case "bestseller":
        sortObj = { isBestseller: -1, ratingCount: -1 };
        break;
      case "discount":
        sortObj = { discountPrice: 1, price: -1 };
        break;
      default:
        sortObj = { isPopular: -1, ratingCount: -1, rating: -1 };
    }

    const [rawProducts, total, nearestOutlet] = await Promise.all([
      Product.find(filter)
        .populate("categoryId", "name slug")
        .sort(sortObj)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Product.countDocuments(filter),
      resolveNearestOutlet(parseFloat(lat), parseFloat(lng)),
    ]);

    // Exact sorting refinement for price/discount when mixing discounted & non-discounted items
    let products = rawProducts;
    if (sort === "price_asc") {
      products = [...rawProducts].sort(
        (a, b) => (a.discountPrice ?? a.price) - (b.discountPrice ?? b.price)
      );
    } else if (sort === "price_desc") {
      products = [...rawProducts].sort(
        (a, b) => (b.discountPrice ?? b.price) - (a.discountPrice ?? a.price)
      );
    } else if (sort === "discount") {
      const pct = (p) =>
        p.discountPrice && p.discountPrice < p.price
          ? ((p.price - p.discountPrice) / p.price) * 100
          : 0;
      products = [...rawProducts].sort((a, b) => pct(b) - pct(a));
    }

    const enriched = await enrichProductsWithOutlet(products, nearestOutlet);

    return sendSuccess(res, {
      data: {
        products: enriched,
        total,
        page: pageNum,
        totalPages: Math.ceil(total / limitNum),
        routedOutlet: nearestOutlet
          ? {
              id: nearestOutlet._id,
              name: nearestOutlet.name,
              area: nearestOutlet.area,
              code: nearestOutlet.code,
              distanceKm: nearestOutlet.distanceKm,
            }
          : null,
        popularSearches: POPULAR_SEARCHES,
      },
    });
  } catch (err) {
    next(err);
  }
};

const getProductDetail = async (req, res, next) => {
  try {
    const { slugOrId } = req.params;
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);

    const query = mongoose.Types.ObjectId.isValid(slugOrId)
      ? { $or: [{ _id: slugOrId }, { slug: slugOrId }] }
      : { slug: String(slugOrId).toLowerCase() };

    const product = await Product.findOne(query)
      .populate("categoryId", "name slug description")
      .lean();

    if (!product) {
      return sendError(res, "Dish not found.", 404);
    }

    const [relatedRaw, reviewDocs, nearestOutlet] = await Promise.all([
      Product.find({
        _id: { $ne: product._id },
        isAvailable: true,
        isPureVeg: true,
        $or: [
          { categoryId: product.categoryId?._id || product.categoryId },
          { isBestseller: true },
        ],
      })
        .populate("categoryId", "name slug")
        .sort({ rating: -1 })
        .limit(4)
        .lean(),
      Review.find({ productId: product._id, isApproved: true })
        .populate("userId", "name profilePhoto")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      resolveNearestOutlet(lat, lng),
    ]);

    const [enrichedProduct] = await enrichProductsWithOutlet([product], nearestOutlet);
    const enrichedRelated = await enrichProductsWithOutlet(relatedRaw, nearestOutlet);

    const reviews = reviewDocs.map((r) => ({
      id: r._id,
      name: r.userId?.name || "Verified Guest",
      avatar: r.userId?.profilePhoto || null,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
    }));

    return sendSuccess(res, {
      data: {
        product: enrichedProduct,
        related: enrichedRelated,
        reviews,
      },
    });
  } catch (err) {
    next(err);
  }
};

const searchCatalog = async (req, res, next) => {
  try {
    const rawQ = String(req.query.q || "").trim();
    if (!rawQ) {
      return sendSuccess(res, {
        data: { products: [], categories: [], popularSearches: POPULAR_SEARCHES },
      });
    }

    const safePattern = rawQ.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(safePattern, "i");

    const [categories, directProducts] = await Promise.all([
      Category.find({ isActive: true, name: regex }).limit(5).lean(),
      Product.find({
        isAvailable: true,
        isPureVeg: true,
        $or: [
          { name: regex },
          { description: regex },
          { tags: regex },
          { ingredients: regex },
        ],
      })
        .populate("categoryId", "name slug")
        .limit(8)
        .lean(),
    ]);

    let suggestions = [];
    if (!directProducts.length && !categories.length) {
      suggestions = await Product.find({ isAvailable: true, isBestseller: true })
        .populate("categoryId", "name slug")
        .limit(4)
        .lean();
    }

    return sendSuccess(res, {
      data: {
        query: rawQ,
        products: directProducts,
        categories,
        popularSearches: POPULAR_SEARCHES,
        suggestions,
      },
    });
  } catch (err) {
    next(err);
  }
};

const getCategories = async (_req, res, next) => {
  try {
    const categories = await Category.find({ isActive: true })
      .sort({ sortOrder: 1, name: 1 })
      .lean();
    return sendSuccess(res, { data: { categories } });
  } catch (err) {
    next(err);
  }
};

const getOutlets = async (req, res, next) => {
  try {
    const lat = req.query.lat ? parseFloat(req.query.lat) : null;
    const lng = req.query.lng ? parseFloat(req.query.lng) : null;

    const outlets = await Outlet.find({ isActive: true }).sort({ name: 1 }).lean();

    let enriched = outlets;
    let nearestOutlet = null;

    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      enriched = outlets
        .map((o) => {
          const [oLng, oLat] = o.location?.coordinates || [0, 0];
          const distanceKm = Number(haversineKm(lat, lng, oLat, oLng).toFixed(2));
          const withinRadius = distanceKm <= (o.deliveryRadiusKm || 7);
          return { ...o, distanceKm, withinRadius };
        })
        .sort((a, b) => a.distanceKm - b.distanceKm);

      nearestOutlet =
        enriched.find((o) => o.isOpen && o.isAcceptingOrders && o.withinRadius) ||
        enriched[0] ||
        null;
    }

    return sendSuccess(res, {
      data: {
        outlets: enriched,
        nearestOutlet,
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getHomeData,
  getProducts,
  getProductDetail,
  searchCatalog,
  getCategories,
  getOutlets,
  POPULAR_SEARCHES,
};
