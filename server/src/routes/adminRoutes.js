const express = require("express");
const router = express.Router();
const { protect, admin } = require("../middleware/auth");
const {
  getStats,
  getStudents,
  getStudentById,
  setStudentBlock,
  getResources,
  unarchiveResource,
  deleteResource,
  getBorrowings,
  getReviews,
  deleteReview
} = require("../controllers/adminController");
const { getAnalytics } = require("../controllers/analyticsController");

router.use(protect, admin);

router.get("/stats", getStats);
router.get("/analytics", getAnalytics);
router.get("/students", getStudents);
router.get("/students/:id", getStudentById);
router.patch("/students/:id/block", setStudentBlock);
router.get("/resources", getResources);
router.delete("/resources/:id", deleteResource);
router.patch("/resources/:id/unarchive", unarchiveResource);
router.get("/borrowings", getBorrowings);
router.get("/reviews", getReviews);
router.delete("/reviews/:id", deleteReview);

module.exports = router;
