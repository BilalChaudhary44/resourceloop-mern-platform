const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/auth");
const { getReviews, createReview } = require("../controllers/reviewController");

router.use(protect);

router.get("/", getReviews);
router.post("/", createReview);

module.exports = router;
