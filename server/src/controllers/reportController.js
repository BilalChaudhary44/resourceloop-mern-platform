const Resource = require("../models/Resource");
const ResourceReport = require("../models/ResourceReport");
const { isValidObjectId, isNonEmptyString } = require("../utils/validation");
const { parsePagination, paginationMeta } = require("../utils/pagination");

const REASONS = [
  "Inappropriate content",
  "Misleading information",
  "Spam or duplicate",
  "Damaged or unsafe item",
  "Other"
];
const STATUSES = ["pending", "reviewed", "resolved", "dismissed"];

const createReport = async (req, res) => {
  try {
    const { resourceId, reason, description = "" } = req.body || {};

    if (!isValidObjectId(resourceId)) {
      return res.status(400).json({ success: false, message: "Invalid resource ID" });
    }

    if (!REASONS.includes(reason)) {
      return res.status(400).json({ success: false, message: "A valid report reason is required" });
    }

    if (typeof description !== "string" || description.trim().length > 1000) {
      return res.status(400).json({ success: false, message: "Description must be under 1000 characters" });
    }

    if (reason === "Other" && !isNonEmptyString(description, 1000)) {
      return res.status(400).json({ success: false, message: "Please describe the issue for 'Other'" });
    }

    const resource = await Resource.findById(resourceId).select("title owner isArchived");

    if (!resource || resource.isArchived) {
      return res.status(404).json({ success: false, message: "Resource not found" });
    }

    if (resource.owner.toString() === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: "You cannot report your own resource" });
    }

    const existing = await ResourceReport.findOne({
      resource: resource._id,
      reporter: req.user._id,
      status: { $in: ["pending", "reviewed"] }
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "You already have an active report for this resource"
      });
    }

    const report = await ResourceReport.create({
      resource: resource._id,
      reporter: req.user._id,
      owner: resource.owner,
      reason,
      description: description.trim()
    });

    res.status(201).json({
      success: true,
      message: "Report submitted successfully",
      report
    });
  } catch (error) {
    console.error("Create Report Error:", error.message);
    res.status(500).json({ success: false, message: "Could not submit report" });
  }
};

const getMyReports = async (req, res) => {
  try {
    const reports = await ResourceReport.find({ reporter: req.user._id })
      .populate("resource", "title category availability")
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, count: reports.length, reports });
  } catch (error) {
    console.error("Get My Reports Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load your reports" });
  }
};

const getAdminReports = async (req, res) => {
  try {
    const filter = {};
    if (STATUSES.includes(req.query.status)) filter.status = req.query.status;

    const { page, limit, skip } = parsePagination(req.query);
    const [totalItems, reports] = await Promise.all([
      ResourceReport.countDocuments(filter),
      ResourceReport.find(filter)
        .populate("resource", "title category condition availability isArchived description owner")
        .populate("reporter", "name email phone university isBlocked")
        .populate("owner", "name email phone university role isBlocked blockedAt")
        .populate("reviewedBy", "name email")
        .populate("contactLog.by", "name email")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
    ]);

    res.status(200).json({
      success: true,
      count: reports.length,
      items: reports,
      ...paginationMeta(totalItems, page, limit),
      reports
    });
  } catch (error) {
    console.error("Admin Get Reports Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load reports" });
  }
};

const updateReportStatus = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid report ID" });
    }

    const { status, resolutionNote = "" } = req.body || {};

    if (!["reviewed", "resolved", "dismissed"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be reviewed, resolved, or dismissed"
      });
    }

    if (typeof resolutionNote !== "string" || resolutionNote.trim().length > 500) {
      return res.status(400).json({ success: false, message: "Resolution note must be under 500 characters" });
    }

    const report = await ResourceReport.findById(req.params.id);

    if (!report) {
      return res.status(404).json({ success: false, message: "Report not found" });
    }

    report.status = status;
    report.resolutionNote = resolutionNote.trim();
    report.reviewedBy = req.user._id;
    await report.save();

    res.status(200).json({ success: true, message: "Report updated successfully", report });
  } catch (error) {
    console.error("Update Report Error:", error.message);
    res.status(500).json({ success: false, message: "Could not update report" });
  }
};

const recordReportContact = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid report ID" });
    }

    const { method, note = "" } = req.body || {};

    if (!["email", "phone"].includes(method)) {
      return res.status(400).json({ success: false, message: "Contact method must be email or phone" });
    }

    if (typeof note !== "string" || note.trim().length > 500) {
      return res.status(400).json({ success: false, message: "Note must be under 500 characters" });
    }

    const report = await ResourceReport.findById(req.params.id).populate("owner", "name email phone");

    if (!report) {
      return res.status(404).json({ success: false, message: "Report not found" });
    }

    if (method === "email" && !report.owner?.email) {
      return res.status(400).json({ success: false, message: "No registered email available for this user" });
    }

    if (method === "phone" && !report.owner?.phone) {
      return res.status(400).json({ success: false, message: "No mobile number provided for this user" });
    }

    report.contactLog.push({
      method,
      note: note.trim(),
      by: req.user._id,
      at: new Date()
    });
    await report.save();
    await report.populate("contactLog.by", "name email");

    res.status(200).json({ success: true, message: "Clarification contact recorded", report });
  } catch (error) {
    console.error("Record Report Contact Error:", error.message);
    res.status(500).json({ success: false, message: "Could not record contact" });
  }
};

module.exports = {
  REASONS,
  createReport,
  getMyReports,
  getAdminReports,
  updateReportStatus,
  recordReportContact
};
