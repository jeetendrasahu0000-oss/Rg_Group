const mongoose = require("mongoose");
const { Category, Product, Outlet, Inventory } = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");

const toSlug = (text = "") =>
  String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/* ---- CATEGORIES CRUD ---- */
const createCategory = async (req, res, next) => {
  try {
    const { name, description = "", image = "", sortOrder = 0, isActive = true } = req.body || {};
    if (!name || String(name).trim().length < 2) {
      return sendError(res, "Category name is required.", 400);
    }
    const slug = toSlug(req.body.slug || name);
    const exists = await Category.findOne({ $or: [{ slug }, { name: name.trim() }] }).lean();
    if (exists) {
      return sendError(res, "Category with this name or slug already exists.", 409);
    }
    const category = await Category.create({
      name: name.trim(),
      slug,
      description,
      image,
      sortOrder: Number(sortOrder) || 0,
      isActive: Boolean(isActive),
    });
    return sendSuccess(res, { category }, "Category created.", 201);
  } catch (err) {
    next(err);
  }
};

const updateCategory = async (req, res, next) => {
  try {
    const updates = {};
    ["name", "description", "image", "sortOrder", "isActive"].forEach((k) => {
      if (req.body?.[k] !== undefined) updates[k] = req.body[k];
    });
    if (updates.name) updates.slug = toSlug(updates.name);

    const category = await Category.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );
    if (!category) return sendError(res, "Category not found.", 404);
    return sendSuccess(res, { category }, "Category updated.");
  } catch (err) {
    next(err);
  }
};

const deleteCategory = async (req, res, next) => {
  try {
    const productCount = await Product.countDocuments({ categoryId: req.params.id });
    if (productCount > 0) {
      return sendError(
        res,
        `Cannot delete category with ${productCount} product(s). Reassign or remove them first.`,
        409
      );
    }
    const deleted = await Category.findByIdAndDelete(req.params.id);
    if (!deleted) return sendError(res, "Category not found.", 404);
    return sendSuccess(res, {}, "Category deleted.");
  } catch (err) {
    next(err);
  }
};

/* ---- PRODUCTS CRUD ---- */
const listAdminProducts = async (_req, res, next) => {
  try {
    const products = await Product.find({})
      .populate("categoryId", "name slug")
      .sort({ createdAt: -1 })
      .lean();
    return sendSuccess(res, { products });
  } catch (err) {
    next(err);
  }
};

const createProduct = async (req, res, next) => {
  try {
    const {
      name,
      categoryId,
      description = "",
      ingredients = [],
      images = [],
      price,
      discountPrice = null,
      spiceLevel = "Medium",
      servingSize = "Serves 1",
      prepTimeMins = 20,
      tags = [],
      addOns = [],
      variants = [],
      isBestseller = false,
      isPopular = false,
      isRecommended = false,
      isNewArrival = false,
      isAvailable = true,
    } = req.body || {};

    if (!name || String(name).trim().length < 2) {
      return sendError(res, "Product name is required.", 400);
    }
    if (!mongoose.Types.ObjectId.isValid(categoryId)) {
      return sendError(res, "Valid categoryId is required.", 400);
    }
    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      return sendError(res, "Valid price is required.", 400);
    }

    const baseSlug = toSlug(req.body.slug || name);
    const exists = await Product.findOne({ slug: baseSlug }).lean();
    const slug = exists ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    // 100% Pure Vegetarian brand enforcement — NEVER accept isPureVeg: false
    const product = await Product.create({
      name: name.trim(),
      slug,
      categoryId,
      description,
      ingredients: Array.isArray(ingredients) ? ingredients : [],
      images: Array.isArray(images) ? images : [],
      price: numericPrice,
      discountPrice:
        discountPrice !== null && discountPrice !== "" ? Number(discountPrice) : null,
      isPureVeg: true,
      spiceLevel,
      servingSize,
      prepTimeMins: Number(prepTimeMins) || 20,
      tags: Array.isArray(tags) ? tags : [],
      addOns: Array.isArray(addOns) ? addOns : [],
      variants: Array.isArray(variants) ? variants : [],
      isBestseller: Boolean(isBestseller),
      isPopular: Boolean(isPopular),
      isRecommended: Boolean(isRecommended),
      isNewArrival: Boolean(isNewArrival),
      isAvailable: Boolean(isAvailable),
    });

    // Auto-seed inventory row for all 5 outlets
    const outlets = await Outlet.find({ isActive: true }).select("_id").lean();
    if (outlets.length) {
      await Inventory.insertMany(
        outlets.map((o) => ({
          outletId: o._id,
          productId: product._id,
          stockQty: 40,
          lowStockThreshold: 8,
          isAvailable: true,
        }))
      );
    }

    return sendSuccess(res, { product }, "Product created.", 201);
  } catch (err) {
    next(err);
  }
};

const updateProduct = async (req, res, next) => {
  try {
    const allowed = [
      "name",
      "categoryId",
      "description",
      "ingredients",
      "images",
      "price",
      "discountPrice",
      "spiceLevel",
      "servingSize",
      "prepTimeMins",
      "tags",
      "addOns",
      "variants",
      "isBestseller",
      "isPopular",
      "isRecommended",
      "isNewArrival",
      "isAvailable",
    ];
    const updates = {};
    allowed.forEach((k) => {
      if (req.body?.[k] !== undefined) updates[k] = req.body[k];
    });
    if (updates.price !== undefined) updates.price = Number(updates.price);
    if (updates.discountPrice === "") updates.discountPrice = null;

    // Never allow changing isPureVeg away from true
    delete updates.isPureVeg;

    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );
    if (!product) return sendError(res, "Product not found.", 404);
    return sendSuccess(res, { product }, "Product updated.");
  } catch (err) {
    next(err);
  }
};

const toggleProductAvailability = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return sendError(res, "Product not found.", 404);
    product.isAvailable =
      typeof req.body?.isAvailable === "boolean"
        ? req.body.isAvailable
        : !product.isAvailable;
    await product.save();
    return sendSuccess(res, { product }, "Availability updated.");
  } catch (err) {
    next(err);
  }
};

const deleteProduct = async (req, res, next) => {
  try {
    const deleted = await Product.findByIdAndDelete(req.params.id);
    if (!deleted) return sendError(res, "Product not found.", 404);
    await Inventory.deleteMany({ productId: req.params.id });
    return sendSuccess(res, {}, "Product deleted.");
  } catch (err) {
    next(err);
  }
};

/* ---- OUTLET-SPECIFIC INVENTORY & PRICING ---- */
const getOutletInventory = async (req, res, next) => {
  try {
    const { outletId } = req.query;
    const filter = {};
    if (outletId) {
      if (!mongoose.Types.ObjectId.isValid(outletId)) {
        return sendError(res, "Invalid outletId.", 400);
      }
      filter.outletId = outletId;
    }

    const items = await Inventory.find(filter)
      .populate("outletId", "name area code")
      .populate("productId", "name slug price discountPrice isPureVeg isAvailable")
      .sort({ updatedAt: -1 })
      .lean();

    return sendSuccess(res, { inventory: items });
  } catch (err) {
    next(err);
  }
};

const updateOutletInventory = async (req, res, next) => {
  try {
    const { outletId, productId, stockQty, lowStockThreshold, outletPrice, isAvailable } =
      req.body || {};

    if (!mongoose.Types.ObjectId.isValid(outletId) || !mongoose.Types.ObjectId.isValid(productId)) {
      return sendError(res, "Valid outletId and productId are required.", 400);
    }

    const updates = {};
    if (stockQty !== undefined) updates.stockQty = Math.max(0, Number(stockQty));
    if (lowStockThreshold !== undefined)
      updates.lowStockThreshold = Math.max(0, Number(lowStockThreshold));
    if (outletPrice !== undefined)
      updates.outletPrice =
        outletPrice === null || outletPrice === "" ? null : Math.max(0, Number(outletPrice));
    if (typeof isAvailable === "boolean") updates.isAvailable = isAvailable;

    const record = await Inventory.findOneAndUpdate(
      { outletId, productId },
      { $set: updates },
      { upsert: true, returnDocument: "after", runValidators: true }
    );

    return sendSuccess(res, { inventory: record }, "Outlet inventory updated.");
  } catch (err) {
    next(err);
  }
};

/* ---- BULK SAFE STATUS ACTIONS (NO BULK DELETE) ---- */
const bulkUpdateProductAvailability = async (req, res, next) => {
  try {
    const { ids, isAvailable } = req.body || {};
    if (!Array.isArray(ids) || !ids.length || typeof isAvailable !== "boolean") {
      return sendError(res, "Provide a non-empty ids array and boolean isAvailable.", 400);
    }
    const validIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (!validIds.length) {
      return sendError(res, "No valid product IDs provided.", 400);
    }
    const result = await Product.updateMany(
      { _id: { $in: validIds } },
      { $set: { isAvailable } }
    );
    return sendSuccess(
      res,
      { matchedCount: result.matchedCount, modifiedCount: result.modifiedCount },
      `Updated ${result.modifiedCount} product(s).`
    );
  } catch (err) {
    next(err);
  }
};

const bulkUpdateCategoryStatus = async (req, res, next) => {
  try {
    const { ids, isActive } = req.body || {};
    if (!Array.isArray(ids) || !ids.length || typeof isActive !== "boolean") {
      return sendError(res, "Provide a non-empty ids array and boolean isActive.", 400);
    }
    const validIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (!validIds.length) {
      return sendError(res, "No valid category IDs provided.", 400);
    }
    const result = await Category.updateMany(
      { _id: { $in: validIds } },
      { $set: { isActive } }
    );
    return sendSuccess(
      res,
      { matchedCount: result.matchedCount, modifiedCount: result.modifiedCount },
      `Updated ${result.modifiedCount} category(ies).`
    );
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createCategory,
  updateCategory,
  deleteCategory,
  listAdminProducts,
  createProduct,
  updateProduct,
  toggleProductAvailability,
  deleteProduct,
  bulkUpdateProductAvailability,
  bulkUpdateCategoryStatus,
  getOutletInventory,
  updateOutletInventory,
};
