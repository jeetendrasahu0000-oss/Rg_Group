const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
  getOverview,
  listOrders,
  exportOrdersCsv,
  updateOrderStatus,
  listOutlets,
  createOutlet,
  updateOutlet,
  listUsers,
  updateUserStatus,
  updateUserRole,
  listCoupons,
  createCoupon,
  updateCoupon,
  deleteCoupon,
  getAuditLogs,
  getAdminAlerts,
  markAlertsRead,
} = require("../controllers/superAdminController");

const router = express.Router();

router.use(authMiddleware);

// Overview, Orders & Reports (Admin, Super Admin, Outlet Manager)
router.get("/overview", authorize("admin", "super_admin", "outlet_manager"), getOverview);
router.get("/orders", authorize("admin", "super_admin", "outlet_manager", "support_staff"), listOrders);
router.get("/orders/export", authorize("admin", "super_admin", "outlet_manager"), exportOrdersCsv);
router.patch("/orders/:id/status", authorize("admin", "super_admin", "outlet_manager"), updateOrderStatus);

// Five Outlet Management
router.get("/outlets", authorize("admin", "super_admin", "outlet_manager"), listOutlets);
router.post("/outlets", authorize("super_admin"), createOutlet);
router.patch("/outlets/:id", authorize("admin", "super_admin"), updateOutlet);

// Coupons Management
router.get("/coupons", authorize("admin", "super_admin"), listCoupons);
router.post("/coupons", authorize("admin", "super_admin"), createCoupon);
router.patch("/coupons/:id", authorize("admin", "super_admin"), updateCoupon);
router.delete("/coupons/:id", authorize("admin", "super_admin"), deleteCoupon);

// Admin Alerts
router.get("/alerts", authorize("admin", "super_admin", "outlet_manager"), getAdminAlerts);
router.patch("/alerts/read", authorize("admin", "super_admin", "outlet_manager"), markAlertsRead);

// SENSITIVE: Users, Roles & Audit Logs (STRICTLY super_admin ONLY)
router.get("/users", authorize("super_admin"), listUsers);
router.patch("/users/:id/status", authorize("super_admin"), updateUserStatus);
router.patch("/users/:id/role", authorize("super_admin"), updateUserRole);
router.get("/audit-logs", authorize("super_admin"), getAuditLogs);

module.exports = router;
