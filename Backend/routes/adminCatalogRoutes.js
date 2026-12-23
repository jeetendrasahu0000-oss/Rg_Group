const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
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
} = require("../controllers/adminCatalogController");

const router = express.Router();

// All admin catalog routes require Admin / Super Admin / Outlet Manager
router.use(authMiddleware);

router.post("/categories", authorize("admin", "super_admin"), createCategory);
router.patch("/categories/bulk-status", authorize("admin", "super_admin"), bulkUpdateCategoryStatus);
router.patch("/categories/:id", authorize("admin", "super_admin"), updateCategory);
router.delete("/categories/:id", authorize("admin", "super_admin"), deleteCategory);

router.get("/products", authorize("admin", "super_admin", "outlet_manager"), listAdminProducts);
router.post("/products", authorize("admin", "super_admin"), createProduct);
router.patch(
  "/products/bulk-availability",
  authorize("admin", "super_admin", "outlet_manager"),
  bulkUpdateProductAvailability
);
router.patch("/products/:id", authorize("admin", "super_admin"), updateProduct);
router.patch(
  "/products/:id/toggle",
  authorize("admin", "super_admin", "outlet_manager"),
  toggleProductAvailability
);
router.delete("/products/:id", authorize("admin", "super_admin"), deleteProduct);

router.get(
  "/inventory",
  authorize("admin", "super_admin", "outlet_manager"),
  getOutletInventory
);
router.patch(
  "/inventory",
  authorize("admin", "super_admin", "outlet_manager"),
  updateOutletInventory
);

module.exports = router;
