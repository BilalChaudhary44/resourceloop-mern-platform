const express = require("express");
const router = express.Router();
const { protect, admin } = require("../middleware/auth");
const {
  createReport,
  getMyReports,
  getAdminReports,
  updateReportStatus,
  recordReportContact
} = require("../controllers/reportController");

router.post("/", protect, createReport);
router.get("/mine", protect, getMyReports);
router.get("/admin", protect, admin, getAdminReports);
router.patch("/:id/status", protect, admin, updateReportStatus);
router.post("/:id/contact", protect, admin, recordReportContact);

module.exports = router;
