const Resource = require("../models/Resource");
const BorrowRequest = require("../models/BorrowRequest");
const { isValidObjectId, isNonEmptyString } = require("../utils/validation");
const { CATEGORIES, LEGACY_CATEGORIES, FILTER_CATEGORIES } = require("../utils/categories");

const CONDITIONS = ["New", "Like New", "Good", "Fair"];

const validateResourceFields = (body, partial = false, allowedCategories = CATEGORIES) => {
  const updates = {};

  if (!partial || body.title !== undefined) {
    if (!isNonEmptyString(body.title, 120)) {
      return { error: "Title is required (max 120 characters)" };
    }
    updates.title = body.title.trim();
  }

  if (!partial || body.description !== undefined) {
    if (!isNonEmptyString(body.description, 2000)) {
      return { error: "Description is required (max 2000 characters)" };
    }
    updates.description = body.description.trim();
  }

  if (!partial || body.category !== undefined) {
    if (!allowedCategories.includes(body.category)) {
      return { error: `Category must be one of: ${CATEGORIES.join(", ")}` };
    }
    updates.category = body.category;
  }

  if (!partial || body.condition !== undefined) {
    if (!CONDITIONS.includes(body.condition)) {
      return { error: `Condition must be one of: ${CONDITIONS.join(", ")}` };
    }
    updates.condition = body.condition;
  }

  return { updates };
};

const getResources = async (req, res) => {
  try {
    const filter = { isArchived: { $ne: true } };

    if (req.query.availability === "available" || req.query.availability === "borrowed") {
      filter.availability = req.query.availability;
    }

    if (req.query.category && FILTER_CATEGORIES.includes(req.query.category)) {
      filter.category = req.query.category;
    }

    if (req.query.condition && CONDITIONS.includes(req.query.condition)) {
      filter.condition = req.query.condition;
    }

    if (typeof req.query.q === "string" && req.query.q.trim()) {
      const escaped = req.query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.title = new RegExp(escaped, "i");
    }

    const sort = req.query.sort === "oldest"
      ? { createdAt: 1 }
      : req.query.sort === "az"
        ? { title: 1, createdAt: -1 }
        : { createdAt: -1 };

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 9, 1), 24);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const total = await Resource.countDocuments(filter);
    const totalPages = Math.max(Math.ceil(total / limit), 1);
    const safePage = Math.min(page, totalPages);

    const resources = await Resource.find(filter)
      .populate("owner", "name university avatar")
      .sort(sort)
      .skip((safePage - 1) * limit)
      .limit(limit);

    res.status(200).json({
      success: true,
      count: resources.length,
      total,
      page: safePage,
      totalPages,
      limit,
      resources
    });
  } catch (error) {
    console.error("Get Resources Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load resources" });
  }
};

const getMyResources = async (req, res) => {
  try {
    const resources = await Resource.find({ owner: req.user._id, isArchived: { $ne: true } })
      .populate("owner", "name university")
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, count: resources.length, resources });
  } catch (error) {
    console.error("Get My Resources Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load your listings" });
  }
};

const getResourceById = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid resource ID" });
    }

    const resource = await Resource.findById(req.params.id).populate("owner", "name university");

    if (!resource || resource.isArchived) {
      return res.status(404).json({ success: false, message: "Resource not found" });
    }

    res.status(200).json({ success: true, resource });
  } catch (error) {
    console.error("Get Resource Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load resource" });
  }
};

const createResource = async (req, res) => {
  try {
    const { updates, error } = validateResourceFields(req.body || {});
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const resource = await Resource.create({
      ...updates,
      owner: req.user._id,
      availability: "available"
    });

    await resource.populate("owner", "name university");

    res.status(201).json({
      success: true,
      message: "Resource added successfully",
      resource
    });
  } catch (error) {
    console.error("Create Resource Error:", error.message);
    res.status(500).json({ success: false, message: "Could not create resource" });
  }
};

const updateResource = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid resource ID" });
    }

    const resource = await Resource.findById(req.params.id);

    if (!resource || resource.isArchived) {
      return res.status(404).json({ success: false, message: "Resource not found" });
    }

    if (resource.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You can only edit your own resources"
      });
    }

    const allowedCategories = LEGACY_CATEGORIES.includes(resource.category) ? FILTER_CATEGORIES : CATEGORIES;
    const { updates, error } = validateResourceFields(req.body || {}, true, allowedCategories);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    Object.assign(resource, updates);
    await resource.save();
    await resource.populate("owner", "name university");

    res.status(200).json({
      success: true,
      message: "Resource updated successfully",
      resource
    });
  } catch (error) {
    console.error("Update Resource Error:", error.message);
    res.status(500).json({ success: false, message: "Could not update resource" });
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

    if (resource.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You can only archive your own resources"
      });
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
    console.error("Delete Resource Error:", error.message);
    res.status(500).json({ success: false, message: "Could not delete resource" });
  }
};

module.exports = {
  getResources,
  getMyResources,
  getResourceById,
  createResource,
  updateResource,
  deleteResource
};
