const express = require("express");
const upload = require("../middleware/uploadMiddleware");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
  getPublicSiteContent,
  uploadMedia,
  listMedia,
  deleteMedia,
  listBanners,
  createBanner,
  updateBanner,
  deleteBanner,
  listSections,
  updateSection,
  getSettings,
  updateSettings,
  listCampaigns,
  createCampaign,
  deleteCampaign,
} = require("../controllers/cmsController");

const router = express.Router();

// Public site content endpoint (for Homepage & Customer UI)
router.get("/site", getPublicSiteContent);

// Protected CMS & Media Library routes (Admin / Super Admin)
router.use(authMiddleware, authorize("admin", "super_admin"));

router.get("/media", listMedia);
router.post("/media/upload", upload.single("image"), uploadMedia);
router.delete("/media/:id", deleteMedia);

router.get("/banners", listBanners);
router.post("/banners", createBanner);
router.patch("/banners/:id", updateBanner);
router.delete("/banners/:id", deleteBanner);

router.get("/sections", listSections);
router.patch("/sections/:id", updateSection);

router.get("/settings", getSettings);
router.patch("/settings", updateSettings);

router.get("/campaigns", listCampaigns);
router.post("/campaigns", createCampaign);
router.delete("/campaigns/:id", deleteCampaign);

module.exports = router;
