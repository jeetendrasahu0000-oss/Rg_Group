import React, { useEffect, useState, useCallback } from "react";
import {
  Plus,
  Trash2,
  Upload,
  Power,
  CheckCircle2,
  AlertCircle,
  Store,
  Package,
  Layers,
  Edit3,
  Copy,
  ExternalLink,
  X,
  Search,
  Download,
} from "lucide-react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import PureVegBadge from "../components/home/PureVegBadge";
import ActionMenu from "../components/admin/ActionMenu";
import {
  fetchCategories,
  fetchOutlets,
  adminListProducts,
  adminCreateProduct,
  adminUpdateProduct,
  adminToggleProduct,
  adminDeleteProduct,
  adminCreateCategory,
  adminUpdateCategory,
  adminDeleteCategory,
  adminBulkProductAvailability,
  adminBulkCategoryStatus,
  adminUploadImage,
  adminFetchInventory,
  adminUpdateInventory,
} from "../services/catalogService";

const EMPTY_PRODUCT = {
  name: "",
  categoryId: "",
  description: "",
  price: "",
  discountPrice: "",
  spiceLevel: "Medium",
  servingSize: "Serves 1-2",
  prepTimeMins: 22,
  ingredientsText: "",
  imageUrl: "",
  isBestseller: false,
  isNewArrival: true,
};

const EMPTY_CATEGORY = {
  name: "",
  description: "",
  image: "",
  displayOrder: 0,
  isActive: true,
};

const AdminCatalog = ({ embedded = false, initialTab = "products" }) => {
  const [tab, setTab] = useState(initialTab);
  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  const [categories, setCategories] = useState([]);
  const [outlets, setOutlets] = useState([]);
  const [products, setProducts] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [selectedOutletId, setSelectedOutletId] = useState("");
  const [notice, setNotice] = useState({ type: "", text: "" });
  const [uploading, setUploading] = useState(false);

  const [editingProductId, setEditingProductId] = useState(null);
  const [form, setForm] = useState(EMPTY_PRODUCT);

  const [editingCategoryId, setEditingCategoryId] = useState(null);
  const [catForm, setCatForm] = useState(EMPTY_CATEGORY);

  // Search, Filters, Sorting & Bulk Selection
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCatId, setFilterCatId] = useState("");
  const [filterAvail, setFilterAvail] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [selectedProdIds, setSelectedProdIds] = useState([]);
  const [selectedCatIds, setSelectedCatIds] = useState([]);

  const loadAll = useCallback(async () => {
    try {
      const [cats, outletRes, prods] = await Promise.all([
        fetchCategories(),
        fetchOutlets(),
        adminListProducts(),
      ]);
      setCategories(cats);
      const oList = outletRes?.outlets || [];
      setOutlets(oList);
      setProducts(prods);
      if (!selectedOutletId && oList[0]?._id) {
        setSelectedOutletId(oList[0]._id);
      }
      if (!form.categoryId && cats[0]?._id) {
        setForm((prev) => ({ ...prev, categoryId: cats[0]._id }));
      }
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Failed to load admin catalog." });
    }
  }, [selectedOutletId, form.categoryId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (tab === "inventory" && selectedOutletId) {
      adminFetchInventory(selectedOutletId)
        .then(setInventory)
        .catch(() => setInventory([]));
    }
  }, [tab, selectedOutletId]);

  const handleUpload = async (e, target = "product") => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setNotice({ type: "", text: "" });
    try {
      const url = await adminUploadImage(file);
      if (url) {
        if (target === "category") {
          setCatForm((prev) => ({ ...prev, image: url }));
        } else {
          setForm((prev) => ({ ...prev, imageUrl: url }));
        }
        setNotice({ type: "success", text: "Image uploaded to Cloudinary!" });
      }
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Cloudinary upload failed." });
    } finally {
      setUploading(false);
    }
  };

  /* ---- PRODUCT CRUD ---- */
  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setNotice({ type: "", text: "" });
    const payload = {
      name: form.name.trim(),
      categoryId: form.categoryId,
      description: form.description,
      price: Number(form.price),
      discountPrice: form.discountPrice ? Number(form.discountPrice) : null,
      spiceLevel: form.spiceLevel,
      servingSize: form.servingSize,
      prepTimeMins: Number(form.prepTimeMins) || 20,
      ingredients: form.ingredientsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      images: form.imageUrl ? [form.imageUrl] : [],
      isBestseller: form.isBestseller,
      isNewArrival: form.isNewArrival,
    };

    try {
      if (editingProductId) {
        await adminUpdateProduct(editingProductId, payload);
        setNotice({ type: "success", text: "Product updated successfully." });
      } else {
        await adminCreateProduct(payload);
        setNotice({ type: "success", text: "Pure Veg product added & synced to all 5 outlets!" });
      }
      setEditingProductId(null);
      setForm({ ...EMPTY_PRODUCT, categoryId: categories[0]?._id || "" });
      await loadAll();
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Could not save product." });
    }
  };

  const startEditProduct = (item) => {
    setEditingProductId(item._id);
    setForm({
      name: item.name || "",
      categoryId: item.categoryId?._id || item.categoryId || categories[0]?._id || "",
      description: item.description || "",
      price: item.price ?? "",
      discountPrice: item.discountPrice ?? "",
      spiceLevel: item.spiceLevel || "Medium",
      servingSize: item.servingSize || "Serves 1-2",
      prepTimeMins: item.prepTimeMins || 22,
      ingredientsText: Array.isArray(item.ingredients) ? item.ingredients.join(", ") : "",
      imageUrl: Array.isArray(item.images) ? item.images[0]?.url || item.images[0] || "" : "",
      isBestseller: Boolean(item.isBestseller),
      isNewArrival: Boolean(item.isNewArrival),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDuplicateProduct = async (item) => {
    try {
      await adminCreateProduct({
        name: `${item.name} (Copy)`,
        categoryId: item.categoryId?._id || item.categoryId,
        description: item.description || "",
        price: Number(item.price),
        discountPrice: item.discountPrice ? Number(item.discountPrice) : null,
        spiceLevel: item.spiceLevel || "Medium",
        servingSize: item.servingSize || "Serves 1-2",
        prepTimeMins: item.prepTimeMins || 20,
        ingredients: Array.isArray(item.ingredients) ? item.ingredients : [],
        images: Array.isArray(item.images) ? item.images : [],
        isBestseller: false,
        isNewArrival: true,
      });
      await loadAll();
      setNotice({ type: "success", text: `Duplicated "${item.name}".` });
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Duplicate failed." });
    }
  };

  const handleToggle = async (item) => {
    try {
      await adminToggleProduct(item._id, !item.isAvailable);
      await loadAll();
      setNotice({
        type: "success",
        text: `"${item.name}" is now ${item.isAvailable ? "disabled" : "enabled"}.`,
      });
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Toggle failed." });
    }
  };

  const handleDelete = async (id) => {
    try {
      await adminDeleteProduct(id);
      if (editingProductId === id) {
        setEditingProductId(null);
        setForm({ ...EMPTY_PRODUCT, categoryId: categories[0]?._id || "" });
      }
      await loadAll();
      setNotice({ type: "success", text: "Product deleted." });
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Delete failed." });
    }
  };

  /* ---- CATEGORY CRUD ---- */
  const handleSaveCategory = async (e) => {
    e.preventDefault();
    setNotice({ type: "", text: "" });
    const payload = {
      name: catForm.name.trim(),
      description: catForm.description.trim(),
      image: catForm.image.trim(),
      displayOrder: Number(catForm.displayOrder) || 0,
      isActive: Boolean(catForm.isActive),
    };
    try {
      if (editingCategoryId) {
        await adminUpdateCategory(editingCategoryId, payload);
        setNotice({ type: "success", text: "Category updated." });
      } else {
        await adminCreateCategory(payload);
        setNotice({ type: "success", text: "Category created." });
      }
      setEditingCategoryId(null);
      setCatForm(EMPTY_CATEGORY);
      await loadAll();
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Could not save category." });
    }
  };

  const startEditCategory = (cat) => {
    setEditingCategoryId(cat._id);
    setCatForm({
      name: cat.name || "",
      description: cat.description || "",
      image: cat.image || "",
      displayOrder: cat.displayOrder ?? 0,
      isActive: cat.isActive !== false,
    });
  };

  const handleToggleCategory = async (cat) => {
    try {
      await adminUpdateCategory(cat._id, { isActive: cat.isActive === false });
      await loadAll();
      setNotice({
        type: "success",
        text: `Category "${cat.name}" ${cat.isActive === false ? "enabled" : "disabled"}.`,
      });
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Category toggle failed." });
    }
  };

  const handleDeleteCategory = async (id) => {
    try {
      await adminDeleteCategory(id);
      if (editingCategoryId === id) {
        setEditingCategoryId(null);
        setCatForm(EMPTY_CATEGORY);
      }
      await loadAll();
      setNotice({ type: "success", text: "Category deleted." });
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Category delete failed." });
    }
  };

  /* ---- INVENTORY ---- */
  const handleSaveInv = async (row, patch) => {
    try {
      await adminUpdateInventory({
        outletId: row.outletId?._id || selectedOutletId,
        productId: row.productId?._id,
        ...patch,
      });
      const updated = await adminFetchInventory(selectedOutletId);
      setInventory(updated);
      setNotice({ type: "success", text: "Outlet inventory updated." });
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Update failed." });
    }
  };

  const filteredProducts = products
    .filter((item) => {
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const hay = `${item.name} ${item.description || ""} ${item.categoryId?.name || ""} ${item.slug || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filterCatId && String(item.categoryId?._id || item.categoryId) !== filterCatId) {
        return false;
      }
      if (filterAvail === "available" && !item.isAvailable) return false;
      if (filterAvail === "disabled" && item.isAvailable) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "name_asc") return String(a.name).localeCompare(String(b.name));
      if (sortBy === "name_desc") return String(b.name).localeCompare(String(a.name));
      if (sortBy === "price_asc") return Number(a.discountPrice ?? a.price) - Number(b.discountPrice ?? b.price);
      if (sortBy === "price_desc") return Number(b.discountPrice ?? b.price) - Number(a.discountPrice ?? a.price);
      if (sortBy === "oldest") return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });

  const handleBulkProducts = async (isAvailable) => {
    if (!selectedProdIds.length) return;
    try {
      const res = await adminBulkProductAvailability(selectedProdIds, isAvailable);
      setSelectedProdIds([]);
      await loadAll();
      setNotice({
        type: "success",
        text: `${res.modifiedCount ?? selectedProdIds.length} product(s) ${isAvailable ? "enabled" : "disabled"}.`,
      });
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Bulk update failed." });
    }
  };

  const handleExportProductsCsv = () => {
    const header = ["Name", "Category", "Price", "DiscountPrice", "Available", "Spice", "Portion"];
    const rows = filteredProducts.map((p) => [
      `"${String(p.name || "").replace(/"/g, '""')}"`,
      `"${String(p.categoryId?.name || "").replace(/"/g, '""')}"`,
      p.price ?? "",
      p.discountPrice ?? "",
      p.isAvailable ? "Yes" : "No",
      p.spiceLevel || "",
      `"${String(p.servingSize || "").replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rg-products.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkCategories = async (isActive) => {
    if (!selectedCatIds.length) return;
    try {
      const res = await adminBulkCategoryStatus(selectedCatIds, isActive);
      setSelectedCatIds([]);
      await loadAll();
      setNotice({
        type: "success",
        text: `${res.modifiedCount ?? selectedCatIds.length} category(ies) ${isActive ? "activated" : "deactivated"}.`,
      });
    } catch (err) {
      setNotice({ type: "error", text: err.userMessage || "Bulk category update failed." });
    }
  };

  const allVisibleProdsSelected =
    filteredProducts.length > 0 &&
    filteredProducts.every((p) => selectedProdIds.includes(p._id));

  const content = (
    <main className={embedded ? "space-y-4" : "mx-auto max-w-7xl px-4 pt-32 pb-24 sm:px-6 lg:px-8"}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-widest uppercase text-[#790d16]">
            Admin Catalog Manager
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-[#33221c] sm:text-3xl">
            Products, Categories & <span className="text-[#790d16]">5-Outlet Inventory</span>
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("products")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium ${
              tab === "products"
                ? "bg-[#790d16] text-white"
                : "border border-[#790d16]/15 bg-white text-[#33221c]"
            }`}
          >
            <Package className="h-3.5 w-3.5" /> Products ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("categories")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium ${
              tab === "categories"
                ? "bg-[#790d16] text-white"
                : "border border-[#790d16]/15 bg-white text-[#33221c]"
            }`}
          >
            <Layers className="h-3.5 w-3.5" /> Categories ({categories.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("inventory")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium ${
              tab === "inventory"
                ? "bg-[#790d16] text-white"
                : "border border-[#790d16]/15 bg-white text-[#33221c]"
            }`}
          >
            <Store className="h-3.5 w-3.5" /> Outlet Inventory
          </button>
        </div>
      </div>

      {notice.text && (
        <div
          className={`mb-4 flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm ${
            notice.type === "success"
              ? "border-[#15803d]/25 bg-[#f0fdf4] text-[#15803d]"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {notice.type === "success" ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* ---------------- PRODUCTS ---------------- */}
      {tab === "products" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveProduct}
            className="h-fit space-y-3 rounded-3xl border border-[#790d16]/12 bg-white/95 p-5 shadow-sm lg:col-span-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#33221c]">
                {editingProductId ? "Edit Pure Veg Dish" : "Add Pure Veg Dish"}
              </h2>
              {editingProductId ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditingProductId(null);
                    setForm({ ...EMPTY_PRODUCT, categoryId: categories[0]?._id || "" });
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700"
                >
                  <X className="h-3 w-3" /> Cancel
                </button>
              ) : (
                <PureVegBadge size="sm" showLabel />
              )}
            </div>

            <input
              required
              placeholder="Product Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm"
            />
            <select
              required
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm"
            >
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
            <textarea
              rows={2}
              placeholder="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                type="number"
                min={0}
                placeholder="Price (₹)"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                placeholder="Discount ₹"
                value={form.discountPrice}
                onChange={(e) => setForm({ ...form, discountPrice: e.target.value })}
                className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={form.spiceLevel}
                onChange={(e) => setForm({ ...form, spiceLevel: e.target.value })}
                className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm"
              >
                <option value="Mild">Mild</option>
                <option value="Medium">Medium</option>
                <option value="Spicy">Spicy</option>
                <option value="Royal Hot">Royal Hot</option>
              </select>
              <input
                placeholder="Portion (Serves 1-2)"
                value={form.servingSize}
                onChange={(e) => setForm({ ...form, servingSize: e.target.value })}
                className="rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm"
              />
            </div>
            <input
              placeholder="Ingredients (comma separated)"
              value={form.ingredientsText}
              onChange={(e) => setForm({ ...form, ingredientsText: e.target.value })}
              className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm"
            />
            {form.imageUrl && (
              <img
                src={form.imageUrl}
                alt="Preview"
                className="h-24 w-full rounded-xl border border-[#790d16]/10 object-cover"
              />
            )}
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#790d16]/30 bg-[#fff5f3] py-2.5 text-xs font-medium text-[#790d16]">
              <Upload className="h-4 w-4" />
              {uploading ? "Uploading to Cloudinary..." : form.imageUrl ? "Replace Dish Photo" : "Upload Dish Photo"}
              <input type="file" accept="image/*" onChange={(e) => handleUpload(e, "product")} className="hidden" />
            </label>
            <div className="flex items-center gap-4 text-xs">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={form.isBestseller}
                  onChange={(e) => setForm({ ...form, isBestseller: e.target.checked })}
                />
                Bestseller
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={form.isNewArrival}
                  onChange={(e) => setForm({ ...form, isNewArrival: e.target.checked })}
                />
                New Arrival
              </label>
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#790d16] py-2.5 text-sm font-medium text-white hover:bg-[#5a0a11]"
            >
              {editingProductId ? <Edit3 className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {editingProductId ? "Save Changes" : "Add Product"}
            </button>
          </form>

          <div className="min-w-0 space-y-3 lg:col-span-8">
            {/* Search, Filters, Sort & Export */}
            <div className="space-y-2.5 rounded-2xl border border-[#790d16]/12 bg-white/95 p-3.5 shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[180px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#33221c]/45" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search products..."
                    className="w-full rounded-xl border border-[#790d16]/15 py-2 pl-8 pr-8 text-xs focus:border-[#790d16] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#33221c]/50 hover:text-[#790d16]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <select
                  value={filterCatId}
                  onChange={(e) => setFilterCatId(e.target.value)}
                  className="rounded-xl border border-[#790d16]/15 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c._id} value={c._id}>{c.name}</option>
                  ))}
                </select>
                <select
                  value={filterAvail}
                  onChange={(e) => setFilterAvail(e.target.value)}
                  className="rounded-xl border border-[#790d16]/15 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="all">All Status</option>
                  <option value="available">Available</option>
                  <option value="disabled">Disabled</option>
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="rounded-xl border border-[#790d16]/15 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="newest">Newest</option>
                  <option value="oldest">Oldest</option>
                  <option value="name_asc">Name A–Z</option>
                  <option value="name_desc">Name Z–A</option>
                  <option value="price_asc">Price Low→High</option>
                  <option value="price_desc">Price High→Low</option>
                </select>
                <button
                  type="button"
                  onClick={handleExportProductsCsv}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#790d16]/20 px-3 py-2 text-xs font-medium text-[#790d16] hover:bg-[#fff5f3]"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6b5a54]">
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#33221c]">
                  <input
                    type="checkbox"
                    checked={allVisibleProdsSelected}
                    onChange={(e) =>
                      setSelectedProdIds(
                        e.target.checked ? filteredProducts.map((p) => p._id) : []
                      )
                    }
                  />
                  Select all ({filteredProducts.length})
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  {(searchQuery || filterCatId || filterAvail !== "all") && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setFilterCatId("");
                        setFilterAvail("all");
                        setSortBy("newest");
                      }}
                      className="font-semibold text-[#790d16] hover:underline"
                    >
                      Reset Filters
                    </button>
                  )}
                  {selectedProdIds.length > 0 && (
                    <>
                      <span className="font-semibold text-[#790d16]">
                        {selectedProdIds.length} selected
                      </span>
                      <button
                        type="button"
                        onClick={() => handleBulkProducts(true)}
                        className="rounded-lg bg-[#15803d] px-2.5 py-1 font-medium text-white hover:bg-[#166534]"
                      >
                        Bulk Enable
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBulkProducts(false)}
                        className="rounded-lg bg-[#790d16] px-2.5 py-1 font-medium text-white hover:bg-[#5a0a11]"
                      >
                        Bulk Disable
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {filteredProducts.map((item) => {
              const imgUrl = Array.isArray(item.images) ? item.images[0]?.url || item.images[0] : "";
              const checked = selectedProdIds.includes(item._id);
              return (
                <div
                  key={item._id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 shadow-xs transition ${
                    checked ? "border-[#790d16]/40 bg-[#fff5f3]/60" : "border-[#790d16]/10 bg-white/95"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedProdIds((prev) =>
                          e.target.checked ? [...prev, item._id] : prev.filter((id) => id !== item._id)
                        )
                      }
                      aria-label={`Select ${item.name}`}
                      className="shrink-0"
                    />
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={item.name}
                        className="h-12 w-12 shrink-0 rounded-xl border border-[#790d16]/10 object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#fff5f3] text-[#790d16]">
                        <Package className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <PureVegBadge size="sm" />
                        <h3 className="truncate text-sm font-semibold text-[#33221c]">{item.name}</h3>
                        {!item.isAvailable && (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700">
                            Disabled
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#33221c]/60">
                        {item.categoryId?.name} • ₹{item.discountPrice ?? item.price}
                        {item.discountPrice ? ` (MRP ₹${item.price})` : ""} • {item.servingSize || "Serves 1-2"}
                      </p>
                    </div>
                  </div>
                  <ActionMenu
                    label={`Actions for ${item.name}`}
                    items={[
                      {
                        id: "view",
                        label: "View on Website",
                        icon: ExternalLink,
                        hidden: !item.slug,
                        onClick: () => window.open(`/product/${item.slug}`, "_blank", "noopener"),
                      },
                      {
                        id: "edit",
                        label: "Edit Product",
                        icon: Edit3,
                        onClick: () => startEditProduct(item),
                      },
                      {
                        id: "duplicate",
                        label: "Duplicate",
                        icon: Copy,
                        onClick: () => handleDuplicateProduct(item),
                      },
                      {
                        id: "toggle",
                        label: item.isAvailable ? "Disable" : "Enable",
                        icon: Power,
                        onClick: () => handleToggle(item),
                      },
                      {
                        id: "delete",
                        label: "Delete Product",
                        icon: Trash2,
                        danger: true,
                        confirmTitle: `Delete "${item.name}"?`,
                        confirmMessage: "This permanently removes the product from all 5 outlets.",
                        confirmLabel: "Delete",
                        onClick: () => handleDelete(item._id),
                      },
                    ]}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ---------------- CATEGORIES ---------------- */}
      {tab === "categories" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveCategory}
            className="h-fit space-y-3 rounded-3xl border border-[#790d16]/12 bg-white/95 p-5 shadow-sm lg:col-span-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#33221c]">
                {editingCategoryId ? "Edit Category" : "Add Category"}
              </h2>
              {editingCategoryId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCategoryId(null);
                    setCatForm(EMPTY_CATEGORY);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700"
                >
                  <X className="h-3 w-3" /> Cancel
                </button>
              )}
            </div>
            <input
              required
              placeholder="Category Name"
              value={catForm.name}
              onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
              className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              placeholder="Description"
              value={catForm.description}
              onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
              className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm"
            />
            <input
              type="number"
              placeholder="Display Order"
              value={catForm.displayOrder}
              onChange={(e) => setCatForm({ ...catForm, displayOrder: e.target.value })}
              className="w-full rounded-xl border border-[#790d16]/15 px-3 py-2 text-sm"
            />
            {catForm.image && (
              <img
                src={catForm.image}
                alt="Category preview"
                className="h-24 w-full rounded-xl border border-[#790d16]/10 object-cover"
              />
            )}
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#790d16]/30 bg-[#fff5f3] py-2.5 text-xs font-medium text-[#790d16]">
              <Upload className="h-4 w-4" />
              {uploading ? "Uploading to Cloudinary..." : catForm.image ? "Replace Category Photo" : "Upload Category Photo"}
              <input type="file" accept="image/*" onChange={(e) => handleUpload(e, "category")} className="hidden" />
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={catForm.isActive}
                onChange={(e) => setCatForm({ ...catForm, isActive: e.target.checked })}
              />
              Active on Website
            </label>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#790d16] py-2.5 text-sm font-medium text-white hover:bg-[#5a0a11]"
            >
              {editingCategoryId ? <Edit3 className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {editingCategoryId ? "Save Category" : "Add Category"}
            </button>
          </form>

          <div className="min-w-0 space-y-3 lg:col-span-8">
            {categories.map((cat) => (
              <div
                key={cat._id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#790d16]/10 bg-white/95 p-3.5 shadow-xs"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {cat.image ? (
                    <img
                      src={cat.image}
                      alt={cat.name}
                      className="h-12 w-12 shrink-0 rounded-xl border border-[#790d16]/10 object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#fff5f3] text-[#790d16]">
                      <Layers className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-[#33221c]">{cat.name}</h3>
                      {cat.isActive === false && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700">
                          Disabled
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#33221c]/60">
                      Order: {cat.displayOrder ?? 0} • /{cat.slug}
                    </p>
                  </div>
                </div>
                <ActionMenu
                  label={`Actions for ${cat.name}`}
                  items={[
                    {
                      id: "edit",
                      label: "Edit Category",
                      icon: Edit3,
                      onClick: () => startEditCategory(cat),
                    },
                    {
                      id: "toggle",
                      label: cat.isActive === false ? "Enable" : "Disable",
                      icon: Power,
                      onClick: () => handleToggleCategory(cat),
                    },
                    {
                      id: "delete",
                      label: "Delete Category",
                      icon: Trash2,
                      danger: true,
                      confirmTitle: `Delete "${cat.name}"?`,
                      confirmMessage: "Make sure no active dishes depend on this category before deleting.",
                      confirmLabel: "Delete",
                      onClick: () => handleDeleteCategory(cat._id),
                    },
                  ]}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---------------- INVENTORY ---------------- */}
      {tab === "inventory" && (
        <div className="rounded-3xl border border-[#790d16]/12 bg-white/95 p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-[#33221c]">Select Outlet:</span>
            <select
              value={selectedOutletId}
              onChange={(e) => setSelectedOutletId(e.target.value)}
              className="rounded-xl border border-[#790d16]/20 px-3 py-2 text-sm"
            >
              {outlets.map((o) => (
                <option key={o._id} value={o._id}>
                  {o.code} — {o.area}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#790d16]/10 text-xs uppercase text-[#33221c]/60">
                <tr>
                  <th className="py-2 pr-4">Dish</th>
                  <th className="py-2 pr-4">Stock</th>
                  <th className="py-2 pr-4">Price Override (₹)</th>
                  <th className="py-2 pr-4">Available</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#790d16]/5">
                {inventory.map((row) => (
                  <tr key={row._id}>
                    <td className="py-3 pr-4 font-medium">{row.productId?.name}</td>
                    <td className="py-3 pr-4">
                      <input
                        type="number"
                        min={0}
                        defaultValue={row.stockCount}
                        onBlur={(e) => handleSaveInv(row, { stockCount: Number(e.target.value) })}
                        className="w-20 rounded-lg border border-[#790d16]/15 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="py-3 pr-4">
                      <input
                        type="number"
                        min={0}
                        defaultValue={row.priceOverride ?? ""}
                        placeholder="Default"
                        onBlur={(e) =>
                          handleSaveInv(row, {
                            priceOverride: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="w-24 rounded-lg border border-[#790d16]/15 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="py-3 pr-4">
                      <button
                        type="button"
                        onClick={() => handleSaveInv(row, { isAvailable: !row.isAvailable })}
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          row.isAvailable
                            ? "bg-[#15803d]/15 text-[#15803d]"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {row.isAvailable ? "In Stock" : "Out of Stock"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </main>
  );

  if (embedded) return content;

  return (
    <div className="min-h-screen">
      <Header />
      {content}
      <Footer />
    </div>
  );
};

export default AdminCatalog;
