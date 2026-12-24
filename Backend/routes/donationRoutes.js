const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
  listPackages,
  createDonation,
  verifyDonationPayment,
  getMyDonations,
  adminListDonations,
  adminCreatePackage,
  adminUpdateDonationStatus,
  adminSaveDonationProof,
} = require("../controllers/donationController");

const router = express.Router();

// Public catalog of donation parcel options
router.get("/packages", listPackages);

router.use(authMiddleware);

// Customer donation endpoints
router.post("/", createDonation);
router.post("/verify-payment", verifyDonationPayment);
router.get("/my", getMyDonations);

// Admin & Super Admin donation management
router.get("/admin/all", authorize("admin", "super_admin"), adminListDonations);
router.post("/admin/packages", authorize("super_admin"), adminCreatePackage);
router.patch("/admin/:id/status", authorize("admin", "super_admin"), adminUpdateDonationStatus);
router.post("/admin/:id/proof", authorize("admin", "super_admin"), adminSaveDonationProof);

module.exports = router;
