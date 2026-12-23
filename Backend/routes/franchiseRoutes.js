const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const { franchiseLimiter } = require("../middleware/securityMiddleware");
const {
  getPublicPackages,
  submitEnquiry,
  adminListPackages,
  adminCreatePackage,
  adminUpdatePackage,
  adminDeletePackage,
  adminListEnquiries,
  adminUpdateEnquiry,
} = require("../controllers/franchiseController");

const router = express.Router();

// Public Franchise routes
router.get("/packages", getPublicPackages);
router.post("/enquiries", franchiseLimiter, submitEnquiry);

// Protected Admin / Super Admin routes
router.use(authMiddleware, authorize("admin", "super_admin"));

router.get("/admin/packages", adminListPackages);
router.post("/admin/packages", adminCreatePackage);
router.patch("/admin/packages/:id", adminUpdatePackage);
router.delete("/admin/packages/:id", adminDeletePackage);

router.get("/admin/enquiries", adminListEnquiries);
router.patch("/admin/enquiries/:id", adminUpdateEnquiry);

module.exports = router;
