const Review = require("../models/Review");
const BorrowRequest = require("../models/BorrowRequest");
const { isValidObjectId, isNonEmptyString } = require("../utils/validation");
const { createNotification } = require("../utils/notify");

const reviewPopulate = [
  { path: "reviewer", select: "name university" },
  { path: "reviewee", select: "name university" },
  { path: "resource", select: "title category" },
  { path: "request", select: "status completedAt" }
];

const getReviews = async (req, res) => {
  try {
    const [written, received] = await Promise.all([
      Review.find({ reviewer: req.user._id }).populate(reviewPopulate).sort({ createdAt: -1 }),
      Review.find({ reviewee: req.user._id }).populate(reviewPopulate).sort({ createdAt: -1 })
    ]);

    res.status(200).json({ success: true, written, received });
  } catch (error) {
    console.error("Get Reviews Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load reviews" });
  }
};

const createReview = async (req, res) => {
  try {
    const { requestId, rating, comment } = req.body || {};

    if (!isValidObjectId(requestId)) {
      return res.status(400).json({ success: false, message: "Invalid request ID" });
    }

    const numericRating = Number(rating);

    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ success: false, message: "Rating must be a whole number from 1 to 5" });
    }

    if (!isNonEmptyString(comment, 1000)) {
      return res.status(400).json({
        success: false,
        message: "Feedback is required (max 1000 characters)"
      });
    }

    const borrowRequest = await BorrowRequest.findById(requestId);

    if (!borrowRequest) {
      return res.status(404).json({ success: false, message: "Borrow request not found" });
    }

    if (borrowRequest.status !== "returned") {
      return res.status(400).json({
        success: false,
        message: "Reviews are allowed only after a borrowing is completed"
      });
    }

    if (borrowRequest.borrower.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "Only the borrower can review this exchange"
      });
    }

    const existingReview = await Review.findOne({ request: borrowRequest._id });

    if (existingReview) {
      return res.status(409).json({
        success: false,
        message: "You have already reviewed this exchange"
      });
    }

    const review = await Review.create({
      request: borrowRequest._id,
      resource: borrowRequest.resource,
      reviewer: req.user._id,
      reviewee: borrowRequest.owner,
      rating: numericRating,
      comment: comment.trim()
    });

    await review.populate(reviewPopulate);

    await createNotification({
      user: borrowRequest.owner,
      type: "review_received",
      message: `${req.user.name} left a ${numericRating}-star review for "${review.resource.title}"`,
      resource: borrowRequest.resource,
      request: borrowRequest._id
    });

    res.status(201).json({
      success: true,
      message: "Review submitted successfully",
      review
    });
  } catch (error) {
    console.error("Create Review Error:", error.message);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "You have already reviewed this exchange"
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({ success: false, message: "Invalid review data" });
    }

    res.status(500).json({ success: false, message: "Could not submit review" });
  }
};

module.exports = { getReviews, createReview };
