const mongoose = require("mongoose");
const BorrowRequest = require("../models/BorrowRequest");
const Resource = require("../models/Resource");
const Review = require("../models/Review");
const Notification = require("../models/Notification");
const { isValidObjectId } = require("../utils/validation");
const { createNotification } = require("../utils/notify");

const STATUSES = ["pending", "approved", "active", "return_pending", "returned", "rejected"];
const ACTIVE_BLOCKING = ["pending", "approved", "active", "return_pending"];

const requestPopulate = [
  { path: "resource", select: "title category condition availability owner image" },
  { path: "borrower", select: "name email university avatar" },
  { path: "owner", select: "name email university avatar" }
];

const sameUser = (a, b) => Boolean(a && b && a.toString() === b.toString());
const httpError = (status, message) => Object.assign(new Error(message), { status });

const createRequest = async (req, res) => {
  try {
    const { resourceId, message = "" } = req.body || {};

    if (!isValidObjectId(resourceId)) {
      return res.status(400).json({ success: false, message: "Invalid resource ID" });
    }

    if (typeof message !== "string" || message.trim().length > 500) {
      return res.status(400).json({ success: false, message: "Message must be under 500 characters" });
    }

    const resource = await Resource.findById(resourceId);
    if (!resource || resource.isArchived) {
      return res.status(404).json({ success: false, message: "Resource not found" });
    }

    if (sameUser(resource.owner, req.user._id)) {
      return res.status(400).json({ success: false, message: "You cannot borrow your own resource" });
    }

    if (resource.availability !== "available") {
      return res.status(409).json({ success: false, message: "This resource is currently not available" });
    }

    const existing = await BorrowRequest.findOne({
      resource: resource._id,
      borrower: req.user._id,
      status: { $in: ACTIVE_BLOCKING }
    });

    if (existing) {
      return res.status(409).json({ success: false, message: "You already have an active request for this resource" });
    }

    const borrowRequest = await BorrowRequest.create({
      resource: resource._id,
      borrower: req.user._id,
      owner: resource.owner,
      status: "pending",
      message: message.trim()
    });

    await borrowRequest.populate(requestPopulate);

    await createNotification({
      user: borrowRequest.owner._id,
      type: "borrow_request",
      message: `${req.user.name} requested to borrow "${borrowRequest.resource.title}"`,
      resource: borrowRequest.resource._id,
      request: borrowRequest._id
    });

    res.status(201).json({ success: true, message: "Borrow request sent successfully", request: borrowRequest });
  } catch (error) {
    console.error("Create Borrow Request Error:", error.message);
    res.status(500).json({ success: false, message: "Could not send borrow request" });
  }
};

const getIncomingRequests = async (req, res) => {
  try {
    const filter = { owner: req.user._id };
    if (STATUSES.includes(req.query.status)) filter.status = req.query.status;

    const requests = await BorrowRequest.find(filter).populate(requestPopulate).sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: requests.length, requests });
  } catch (error) {
    console.error("Get Incoming Requests Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load incoming requests" });
  }
};

const getOutgoingRequests = async (req, res) => {
  try {
    const filter = { borrower: req.user._id };
    if (STATUSES.includes(req.query.status)) filter.status = req.query.status;

    const requests = await BorrowRequest.find(filter).populate(requestPopulate).sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: requests.length, requests });
  } catch (error) {
    console.error("Get Outgoing Requests Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load outgoing requests" });
  }
};

const getMyBorrowings = async (req, res) => {
  try {
    const requests = await BorrowRequest.find({
      borrower: req.user._id,
      status: { $in: ["approved", "active", "return_pending"] }
    })
      .populate(requestPopulate)
      .sort({ updatedAt: -1 });

    res.status(200).json({ success: true, count: requests.length, requests });
  } catch (error) {
    console.error("Get My Borrowings Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load your borrowings" });
  }
};

const acceptRequest = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid request ID" });
    }

    const borrowRequest = await BorrowRequest.findById(req.params.id);
    if (!borrowRequest) return res.status(404).json({ success: false, message: "Borrow request not found" });

    if (!sameUser(borrowRequest.owner, req.user._id)) {
      return res.status(403).json({ success: false, message: "Only the resource owner can accept this request" });
    }

    if (borrowRequest.status !== "pending") {
      return res.status(409).json({ success: false, message: "Only pending requests can be accepted" });
    }

    const session = await mongoose.startSession();
    let updated;
    let resourceTitle = "";
    let staleBorrowers = [];

    try {
      await session.withTransaction(async () => {
        const resource = await Resource.findOneAndUpdate(
          { _id: borrowRequest.resource, availability: "available", isArchived: { $ne: true } },
          { $set: { availability: "borrowed" } },
          { returnDocument: "after", session }
        );

        if (!resource) {
          const exists = await Resource.exists({ _id: borrowRequest.resource }).session(session);
          if (!exists) throw httpError(404, "Resource not found");
          throw httpError(409, "This resource is already borrowed");
        }

        const accepted = await BorrowRequest.findOneAndUpdate(
          { _id: borrowRequest._id, status: "pending" },
          { $set: { status: "approved", approvedAt: new Date() } },
          { returnDocument: "after", session }
        );

        if (!accepted) {
          throw httpError(409, "Only pending requests can be accepted");
        }

        const stalePending = await BorrowRequest.find(
          { resource: borrowRequest.resource, status: "pending", _id: { $ne: borrowRequest._id } },
          { borrower: 1, _id: 1 },
          { session }
        );
        staleBorrowers = stalePending.map((item) => ({ borrower: item.borrower, requestId: item._id }));

        await BorrowRequest.updateMany(
          { resource: borrowRequest.resource, status: "pending", _id: { $ne: borrowRequest._id } },
          { $set: { status: "rejected" } },
          { session }
        );

        updated = accepted;
        resourceTitle = resource.title;
      });
    } finally {
      await session.endSession();
    }

    await updated.populate(requestPopulate);

    await createNotification({
      user: updated.borrower._id,
      type: "borrow_accepted",
      message: `Your request to borrow "${resourceTitle}" was approved. Confirm when you receive the item.`,
      resource: updated.resource._id,
      request: updated._id
    });

    if (staleBorrowers.length > 0) {
      try {
        await Notification.insertMany(
          staleBorrowers.map((item) => ({
            user: item.borrower,
            type: "borrow_rejected",
            message: `Your request to borrow "${resourceTitle}" was rejected because the resource is no longer available`.slice(0, 300),
            resource: updated.resource._id,
            request: item.requestId
          }))
        );
      } catch (error) {
        console.error("Notification Error:", error.message);
      }
    }

    res.status(200).json({ success: true, message: "Borrow request approved. Waiting for handover confirmation.", request: updated });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error("Accept Request Error:", error.message);
    res.status(500).json({ success: false, message: "Could not accept request" });
  }
};

const rejectRequest = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid request ID" });
    }

    const borrowRequest = await BorrowRequest.findById(req.params.id);
    if (!borrowRequest) return res.status(404).json({ success: false, message: "Borrow request not found" });

    if (!sameUser(borrowRequest.owner, req.user._id)) {
      return res.status(403).json({ success: false, message: "Only the resource owner can reject this request" });
    }

    if (borrowRequest.status !== "pending") {
      return res.status(409).json({ success: false, message: "Only pending requests can be rejected" });
    }

    const updated = await BorrowRequest.findOneAndUpdate(
      { _id: borrowRequest._id, status: "pending" },
      { $set: { status: "rejected" } },
      { returnDocument: "after" }
    ).populate(requestPopulate);

    if (!updated) {
      return res.status(409).json({ success: false, message: "Only pending requests can be rejected" });
    }

    await createNotification({
      user: updated.borrower._id,
      type: "borrow_rejected",
      message: `Your request to borrow "${updated.resource.title}" was rejected`,
      resource: updated.resource._id,
      request: updated._id
    });

    res.status(200).json({ success: true, message: "Borrow request rejected", request: updated });
  } catch (error) {
    console.error("Reject Request Error:", error.message);
    res.status(500).json({ success: false, message: "Could not reject request" });
  }
};

const confirmReceived = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid request ID" });
    }

    const borrowRequest = await BorrowRequest.findById(req.params.id);
    if (!borrowRequest) return res.status(404).json({ success: false, message: "Borrow request not found" });

    if (!sameUser(borrowRequest.borrower, req.user._id)) {
      return res.status(403).json({ success: false, message: "Only the borrower can confirm receiving this item" });
    }

    if (borrowRequest.status !== "approved") {
      return res.status(409).json({ success: false, message: "Only approved requests awaiting handover can be confirmed as received" });
    }

    const updated = await BorrowRequest.findOneAndUpdate(
      { _id: borrowRequest._id, status: "approved" },
      { $set: { status: "active", receivedAt: new Date() } },
      { returnDocument: "after" }
    ).populate(requestPopulate);

    if (!updated) {
      return res.status(409).json({ success: false, message: "This borrowing is no longer awaiting handover confirmation" });
    }

    await createNotification({
      user: updated.owner._id,
      type: "handover_confirmed",
      message: `${updated.borrower.name} confirmed receiving "${updated.resource.title}".`,
      resource: updated.resource._id,
      request: updated._id
    });

    res.status(200).json({ success: true, message: "Handover confirmed. Borrowing is now active.", request: updated });
  } catch (error) {
    console.error("Confirm Received Error:", error.message);
    res.status(500).json({ success: false, message: "Could not confirm handover" });
  }
};

const requestReturn = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid request ID" });
    }

    const borrowRequest = await BorrowRequest.findById(req.params.id);
    if (!borrowRequest) return res.status(404).json({ success: false, message: "Borrow request not found" });

    if (!sameUser(borrowRequest.borrower, req.user._id)) {
      return res.status(403).json({ success: false, message: "Only the borrower can request a return" });
    }

    if (borrowRequest.status !== "active") {
      return res.status(409).json({ success: false, message: "Only active borrowings can be marked for return" });
    }

    const updated = await BorrowRequest.findOneAndUpdate(
      { _id: borrowRequest._id, status: "active" },
      { $set: { status: "return_pending", returnRequestedAt: new Date() } },
      { returnDocument: "after" }
    ).populate(requestPopulate);

    if (!updated) {
      return res.status(409).json({ success: false, message: "This borrowing is no longer active" });
    }

    await createNotification({
      user: updated.owner._id,
      type: "return_requested",
      message: `${updated.borrower.name} requested to return "${updated.resource.title}". Please confirm when you receive it.`,
      resource: updated.resource._id,
      request: updated._id
    });

    res.status(200).json({ success: true, message: "Return requested. Waiting for owner confirmation.", request: updated });
  } catch (error) {
    console.error("Request Return Error:", error.message);
    res.status(500).json({ success: false, message: "Could not request return" });
  }
};

const confirmReturn = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid request ID" });
    }

    const borrowRequest = await BorrowRequest.findById(req.params.id);
    if (!borrowRequest) return res.status(404).json({ success: false, message: "Borrow request not found" });

    if (!sameUser(borrowRequest.owner, req.user._id)) {
      return res.status(403).json({ success: false, message: "Only the resource owner can confirm the physical return" });
    }

    if (borrowRequest.status !== "return_pending") {
      return res.status(409).json({ success: false, message: "Only return-pending borrowings can be confirmed as returned" });
    }

    const session = await mongoose.startSession();
    let updated;

    try {
      await session.withTransaction(async () => {
        const now = new Date();
        const returned = await BorrowRequest.findOneAndUpdate(
          { _id: borrowRequest._id, status: "return_pending" },
          { $set: { status: "returned", returnedAt: now, completedAt: now } },
          { returnDocument: "after", session }
        );

        if (!returned) {
          throw httpError(409, "This borrowing is no longer return-pending");
        }

        const resource = await Resource.findOneAndUpdate(
          { _id: borrowRequest.resource },
          { $set: { availability: "available" } },
          { session }
        );

        if (!resource) {
          throw httpError(404, "Resource not found");
        }

        updated = returned;
      });
    } finally {
      await session.endSession();
    }

    await updated.populate(requestPopulate);

    await createNotification({
      user: updated.borrower._id,
      type: "return_confirmed",
      message: `${updated.owner.name} confirmed the return of "${updated.resource.title}".`,
      resource: updated.resource._id,
      request: updated._id
    });

    res.status(200).json({ success: true, message: "Return confirmed. Borrowing completed.", request: updated });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error("Confirm Return Error:", error.message);
    res.status(500).json({ success: false, message: "Could not confirm return" });
  }
};

const getCompletedBorrowings = async (req, res) => {
  try {
    const requests = await BorrowRequest.find({ borrower: req.user._id, status: "returned" })
      .populate(requestPopulate)
      .sort({ completedAt: -1, updatedAt: -1 });

    const reviews = await Review.find({ reviewer: req.user._id }).select("request");
    const reviewedIds = new Set(reviews.map((review) => review.request.toString()));
    const eligible = requests.filter((item) => item.resource && !reviewedIds.has(item._id.toString()));

    res.status(200).json({ success: true, count: eligible.length, requests: eligible });
  } catch (error) {
    console.error("Get Completed Borrowings Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load completed borrowings" });
  }
};

module.exports = {
  createRequest,
  getIncomingRequests,
  getOutgoingRequests,
  getMyBorrowings,
  getCompletedBorrowings,
  acceptRequest,
  rejectRequest,
  confirmReceived,
  requestReturn,
  confirmReturn
};

