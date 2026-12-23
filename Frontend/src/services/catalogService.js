import api from "./api";

export const fetchHomeCatalog = async () => {
  const { data } = await api.get("/api/catalog/home");
  return data.data;
};

export const fetchCategories = async () => {
  const { data } = await api.get("/api/catalog/categories");
  return data.data?.categories || [];
};

export const fetchProducts = async (params = {}, signal) => {
  const { data } = await api.get("/api/catalog/products", { params, signal });
  return data.data;
};

export const fetchProductDetail = async (slugOrId, coords = null) => {
  const params =
    coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lng)
      ? { lat: coords.lat, lng: coords.lng }
      : undefined;
  const { data } = await api.get(`/api/catalog/products/${slugOrId}`, { params });
  return data.data;
};

export const searchCatalogItems = async (query, signal) => {
  const { data } = await api.get("/api/catalog/search", {
    params: { q: query },
    signal,
  });
  return data.data;
};

export const fetchOutlets = async (coords = null) => {
  const params =
    coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lng)
      ? { lat: coords.lat, lng: coords.lng }
      : undefined;
  const { data } = await api.get("/api/catalog/outlets", { params });
  return data.data;
};

/* ---- ADMIN CATALOG & INVENTORY ---- */
export const adminListProducts = async () => {
  const { data } = await api.get("/api/admin/products");
  return data.products || [];
};

export const adminCreateProduct = async (payload) => {
  const { data } = await api.post("/api/admin/products", payload);
  return data.product;
};

export const adminUpdateProduct = async (id, payload) => {
  const { data } = await api.patch(`/api/admin/products/${id}`, payload);
  return data.product;
};

export const adminToggleProduct = async (id, isAvailable) => {
  const { data } = await api.patch(`/api/admin/products/${id}/toggle`, { isAvailable });
  return data.product;
};

export const adminDeleteProduct = async (id) => {
  await api.delete(`/api/admin/products/${id}`);
};

export const adminCreateCategory = async (payload) => {
  const { data } = await api.post("/api/admin/categories", payload);
  return data.category;
};

export const adminUpdateCategory = async (id, payload) => {
  const { data } = await api.patch(`/api/admin/categories/${id}`, payload);
  return data.category;
};

export const adminDeleteCategory = async (id) => {
  await api.delete(`/api/admin/categories/${id}`);
};

export const adminBulkProductAvailability = async (ids, isAvailable) => {
  const { data } = await api.patch("/api/admin/products/bulk-availability", {
    ids,
    isAvailable,
  });
  return data;
};

export const adminBulkCategoryStatus = async (ids, isActive) => {
  const { data } = await api.patch("/api/admin/categories/bulk-status", {
    ids,
    isActive,
  });
  return data;
};

export const adminUploadImage = async (file) => {
  const formData = new FormData();
  formData.append("image", file);
  const { data } = await api.post("/api/upload/image", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data.url || data.imageUrl || data.data?.url;
};

export const adminFetchInventory = async (outletId = "") => {
  const { data } = await api.get("/api/admin/inventory", {
    params: outletId ? { outletId } : undefined,
  });
  return data.inventory || [];
};

export const adminUpdateInventory = async (payload) => {
  const { data } = await api.patch("/api/admin/inventory", payload);
  return data.inventory;
};
