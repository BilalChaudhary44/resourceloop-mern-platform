const User = require("../models/User");
const Resource = require("../models/Resource");
const BorrowRequest = require("../models/BorrowRequest");
const Review = require("../models/Review");
const ResourceReport = require("../models/ResourceReport");
const { isValidObjectId } = require("../utils/validation");
const { parsePagination, paginationMeta } = require("../utils/pagination");
const { FILTER_CATEGORIES } = require("../utils/categories");
const STATUSES = ["pending", "approved", "active", "return_pending", "returned", "rejected"];

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getStats = async (req, res) => {
  try {
    const [
      totalStudents,
      totalResources,
      availableResources,
      unavailableResources,
      archivedResources,
      pendingRequests,
      activeBorrowings,
      completedBorrowings,
      totalReviews
    ] = await Promise.all([
      User.countDocuments({ role: "student" }),
      Resource.countDocuments({ isArchived: { $ne: true } }),
      Resource.countDocuments({ isArchived: { $ne: true }, availability: "available" }),
      Resource.countDocuments({ isArchived: { $ne: true }, availability: "borrowed" }),
      Resource.countDocuments({ isArchived: true }),
      BorrowRequest.countDocuments({ status: "pending" }),
      BorrowRequest.countDocuments({ status: { $in: ["active", "return_pending"] } }),
      BorrowRequest.countDocuments({ status: "returned" }),
      Review.countDocuments({})
    ]);

    res.status(200).json({
      success: true,
      stats: {
        totalStudents,
        totalResources,
        availableResources,
        unavailableResources,
        archivedResources,
        pendingRequests,
        activeBorrowings,
        completedBorrowings,
        totalReviews
      }
    });
  } catch (error) {
    console.error("Admin Stats Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load admin statistics" });
  }
};

const getStudents = async (req, res) => {
  try {
    const filter = { role: "student" };

    if (typeof req.query.q === "string" && req.query.q.trim()) {
      const regex = new RegExp(escapeRegex(req.query.q.trim()), "i");
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const { page, limit, skip } = parsePagination(req.query);
    const [rows, totalItems] = await Promise.all([
      User.aggregate([
        { $match: filter },
        { $sort: { createdAt: -1, _id: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: "resources",
            localField: "_id",
            foreignField: "owner",
            pipeline: [{ $match: { isArchived: { $ne: true } } }, { $count: "count" }],
            as: "resourcesAgg"
          }
        },
        {
          $lookup: {
            from: "borrowrequests",
            localField: "_id",
            foreignField: "borrower",
            pipeline: [{ $match: { status: { $in: ["active", "return_pending"] } } }, { $count: "count" }],
            as: "activeAgg"
          }
        },
        {
          $lookup: {
            from: "borrowrequests",
            localField: "_id",
            foreignField: "borrower",
            pipeline: [{ $match: { status: "returned" } }, { $count: "count" }],
            as: "completedAgg"
          }
        },
        {
          $project: {
            _id: 1,
            name: 1,
            email: 1,
            university: 1,
            role: 1,
            phone: 1,
            isBlocked: 1,
            blockedAt: 1,
            createdAt: 1,
            resourcesListed: { $ifNull: [{ $first: "$resourcesAgg.count" }, 0] },
            activeBorrowings: { $ifNull: [{ $first: "$activeAgg.count" }, 0] },
            completedBorrowings: { $ifNull: [{ $first: "$completedAgg.count" }, 0] }
          }
        }
      ]),
      User.countDocuments(filter)
    ]);

    const students = rows.map((user) => ({
      id: user._id,
      name: user.name,
      email: user.email,
      university: user.university,
      role: user.role,
      phone: user.phone || "",
      isBlocked: Boolean(user.isBlocked),
      blockedAt: user.blockedAt || null,
      createdAt: user.createdAt,
      resourcesListed: user.resourcesListed,
      activeBorrowings: user.activeBorrowings,
      completedBorrowings: user.completedBorrowings
    }));

    const meta = paginationMeta(totalItems, page, limit);
    res.status(200).json({
      success: true,
      count: students.length,
      items: students,
      ...meta,
      students
    });
  } catch (error) {
    console.error("Admin Get Students Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load students" });
  }
};

const getStudentById = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid student ID" });
    }

    const user = await User.findOne({ _id: req.params.id, role: "student" })
      .select("name email phone bio university role isBlocked blockedAt blockReason blockedBy createdAt");

    if (!user) {
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    const [resources, borrowings, reportsAgainst] = await Promise.all([
      Resource.find({ owner: user._id })
        .select("title category availability condition isArchived createdAt")
        .sort({ createdAt: -1 }),
      BorrowRequest.find({ $or: [{ borrower: user._id }, { owner: user._id }] })
        .select("resource borrower owner status createdAt completedAt")
        .populate("resource", "title")
        .populate("borrower", "name")
        .populate("owner", "name")
        .sort({ createdAt: -1 }),
      ResourceReport.find({ owner: user._id })
        .select("resource reporter reason description status resolutionNote contactLog reviewedBy createdAt updatedAt")
        .populate("resource", "title")
        .populate("reporter", "name email")
        .populate("reviewedBy", "name email")
        .populate("contactLog.by", "name email")
        .sort({ createdAt: -1 })
    ]);

    res.status(200).json({
      success: true,
      student: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone || "",
        bio: user.bio || "",
        university: user.university,
        role: user.role,
        isBlocked: Boolean(user.isBlocked),
        blockedAt: user.blockedAt || null,
        blockReason: user.blockReason || "",
        createdAt: user.createdAt
      },
      resources,
      borrowings,
      reportsAgainst
    });
  } catch (error) {
    console.error("Admin Get Student Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load student details" });
  }
};

const getResources = async (req, res) => {
  try {
    const filter = {};

    if (typeof req.query.q === "string" && req.query.q.trim()) {
      filter.title = new RegExp(escapeRegex(req.query.q.trim()), "i");
    }

    if (FILTER_CATEGORIES.includes(req.query.category)) {
      filter.category = req.query.category;
    }

    if (req.query.availability === "archived") {
      filter.isArchived = true;
    } else {
      filter.isArchived = { $ne: true };
      if (req.query.availability === "available" || req.query.availability === "borrowed") {
        filter.availability = req.query.availability;
      }
    }

    const { page, limit, skip } = parsePagination(req.query);
    const [totalItems, resources] = await Promise.all([
      Resource.countDocuments(filter),
      Resource.find(filter)
        .select("title description category condition availability isArchived archivedAt owner createdAt updatedAt")
        .populate("owner", "name email university")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
    ]);

    res.status(200).json({
      success: true,
      count: resources.length,
      items: resources,
      ...paginationMeta(totalItems, page, limit),
      resources
    });
  } catch (error) {
    console.error("Admin Get Resources Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load resources" });
  }
};

const unarchiveResource = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid resource ID" });
    }

    const resource = await Resource.findById(req.params.id);

    if (!resource) {
      return res.status(404).json({ success: false, message: "Resource not found" });
    }

    if (!resource.isArchived) {
      return res.status(409).json({ success: false, message: "Resource is already active" });
    }

    resource.isArchived = false;
    resource.archivedAt = null;
    await resource.save();

    res.status(200).json({
      success: true,
      message: "Resource unarchived successfully. Borrowing history, reviews, and reports are preserved.",
      resource
    });
  } catch (error) {
    console.error("Admin Unarchive Resource Error:", error.message);
    res.status(500).json({ success: false, message: "Could not unarchive resource" });
  }
};

const deleteResource = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid resource ID" });
    }

    const resource = await Resource.findById(req.params.id);

    if (!resource || resource.isArchived) {
      return res.status(404).json({ success: false, message: "Resource not found" });
    }

    const activeRequests = await BorrowRequest.countDocuments({
      resource: resource._id,
      status: { $in: ["pending", "approved", "active", "return_pending"] }
    });

    if (activeRequests > 0) {
      return res.status(409).json({
        success: false,
        message: "Cannot archive a resource with pending or active borrow requests"
      });
    }

    resource.isArchived = true;
    resource.archivedAt = new Date();
    await resource.save();

    res.status(200).json({
      success: true,
      message: "Resource archived successfully. Borrowing history, reviews, and reports are preserved."
    });
  } catch (error) {
    console.error("Admin Archive Resource Error:", error.message);
    res.status(500).json({ success: false, message: "Could not archive resource" });
  }
};

const getBorrowings = async (req, res) => {
  try {
    const filter = {};

    if (STATUSES.includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const { page, limit, skip } = parsePagination(req.query);
    const [totalItems, requests] = await Promise.all([
      BorrowRequest.countDocuments(filter),
      BorrowRequest.find(filter)
        .select("resource borrower owner status message createdAt updatedAt approvedAt receivedAt returnRequestedAt returnedAt completedAt")
        .populate("resource", "title category availability isArchived")
        .populate("borrower", "name email")
        .populate("owner", "name email")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
    ]);

    res.status(200).json({
      success: true,
      count: requests.length,
      items: requests,
      ...paginationMeta(totalItems, page, limit),
      requests
    });
  } catch (error) {
    console.error("Admin Get Borrowings Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load borrow requests" });
  }
};

const getReviews = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const [totalItems, reviews] = await Promise.all([
      Review.countDocuments(),
      Review.find()
        .select("request resource reviewer reviewee rating comment createdAt")
        .populate("reviewer", "name email")
        .populate("reviewee", "name email")
        .populate("resource", "title isArchived")
        .populate("request", "status completedAt")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
    ]);

    res.status(200).json({
      success: true,
      count: reviews.length,
      items: reviews,
      ...paginationMeta(totalItems, page, limit),
      reviews
    });
  } catch (error) {
    console.error("Admin Get Reviews Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load reviews" });
  }
};

const deleteReview = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid review ID" });
    }

    const review = await Review.findById(req.params.id);

    if (!review) {
      return res.status(404).json({ success: false, message: "Review not found" });
    }

    await review.deleteOne();

    res.status(200).json({ success: true, message: "Review removed successfully" });
  } catch (error) {
    console.error("Admin Delete Review Error:", error.message);
    res.status(500).json({ success: false, message: "Could not remove review" });
  }
};

const setStudentBlock = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid student ID" });
    }

    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: "You cannot change your own account status" });
    }

    const { blocked, reason = "" } = req.body || {};

    if (typeof blocked !== "boolean") {
      return res.status(400).json({ success: false, message: "Blocked must be true or false" });
    }

    if (typeof reason !== "string" || reason.trim().length > 500) {
      return res.status(400).json({ success: false, message: "Reason must be under 500 characters" });
    }

    const user = await User.findById(req.params.id);

    if (!user || user.role !== "student") {
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    if (blocked && user.isBlocked) {
      return res.status(409).json({ success: false, message: "Account is already blocked" });
    }

    if (!blocked && !user.isBlocked) {
      return res.status(409).json({ success: false, message: "Account is not blocked" });
    }

    user.isBlocked = blocked;
    user.blockedAt = blocked ? new Date() : null;
    user.blockReason = blocked ? reason.trim() : "";
    user.blockedBy = blocked ? req.user._id : null;

    if (blocked) {
      user.tokenVersion = (user.tokenVersion || 0) + 1;
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: blocked ? "Student account blocked and sessions revoked" : "Student account unblocked",
      user: {
        id: user._id,
        isBlocked: user.isBlocked,
        blockedAt: user.blockedAt,
        blockReason: user.blockReason
      }
    });
  } catch (error) {
    console.error("Admin Set Student Block Error:", error.message);
    res.status(500).json({ success: false, message: "Could not update account status" });
  }
};

module.exports = {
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
};
