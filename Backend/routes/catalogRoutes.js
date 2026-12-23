const express = require("express");
const {
  getHomeData,
  getProducts,
  getProductDetail,
  searchCatalog,
  getCategories,
  getOutlets,
} = require("../controllers/catalogController");

const router = express.Router();

router.get("/home", getHomeData);
router.get("/products", getProducts);
router.get("/products/:slugOrId", getProductDetail);
router.get("/search", searchCatalog);
router.get("/categories", getCategories);
router.get("/outlets", getOutlets);

module.exports = router;
