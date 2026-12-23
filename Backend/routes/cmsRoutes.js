const express = require("express");
const upload = require("../middleware/uploadMiddleware");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
  getPublicSiteContent,
  getPublicPolicyBySlug,
  submitContactInquiry,
  subscribeNewsletter,
  uploadMedia,
  listMedia,
  deleteMedia,
  listBanners,
  createBanner,
  duplicateBanner,
  updateBanner,
  deleteBanner,
  listSections,
  updateSection,
  getSettings,
  updateSettings,
  listCampaigns,
  createCampaign,
  deleteCampaign,
  listPolicyDocuments,
  savePolicyDraft,
  publishPolicyVersion,
  listContactInquiries,
  updateContactInquiry,
  deleteContactInquiry,
} = require("../controllers/cmsController");

const router = express.Router();

// Public site content endpoints (for Homepage, Legal Policies, Contact Form & Newsletter)
router.get("/site", getPublicSiteContent);
router.get("/policies/:slug", getPublicPolicyBySlug);
router.post("/contact", submitContactInquiry);
router.post("/newsletter", subscribeNewsletter);

// Protected CMS & Media Library routes (Admin / Super Admin)
router.use(authMiddleware, authorize("admin", "super_admin"));

router.get("/media", listMedia);
router.post("/media/upload", upload.single("image"), uploadMedia);
router.delete("/media/:id", deleteMedia);

router.get("/banners", listBanners);
router.post("/banners", createBanner);
router.post("/banners/:id/duplicate", duplicateBanner);
router.patch("/banners/:id", updateBanner);
router.delete("/banners/:id", deleteBanner);

router.get("/sections", listSections);
router.patch("/sections/:id", updateSection);

router.get("/settings", getSettings);
router.patch("/settings", updateSettings);

router.get("/campaigns", listCampaigns);
router.post("/campaigns", createCampaign);
router.delete("/campaigns/:id", deleteCampaign);

// Policy Version Management (Draft / Publish / Audit History)
router.get("/policies-admin", listPolicyDocuments);
router.post("/policies-admin/:slug", savePolicyDraft);
router.patch("/policies-admin/:id/publish", publishPolicyVersion);

// Contact Us submissions inside Central Admin
router.get("/inquiries", listContactInquiries);
router.patch("/inquiries/:id", updateContactInquiry);
router.delete("/inquiries/:id", deleteContactInquiry);

module.exports = router;
