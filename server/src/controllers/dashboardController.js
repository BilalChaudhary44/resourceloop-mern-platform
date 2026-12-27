const Resource = require("../models/Resource");
const BorrowRequest = require("../models/BorrowRequest");

const getDashboard = async (req, res) => {
  try {
    const userId = req.user._id;

    const [
      totalResources,
      availableResources,
      pendingRequests,
      activeBorrowings,
      completedExchanges,
      myListings,
      recentRequests,
      myRecentResources
    ] = await Promise.all([
      Resource.countDocuments({ isArchived: { $ne: true } }),
      Resource.countDocuments({ isArchived: { $ne: true }, availability: "available" }),
      BorrowRequest.countDocuments({ owner: userId, status: "pending" }),
      BorrowRequest.countDocuments({ borrower: userId, status: { $in: ["active", "return_pending"] } }),
      BorrowRequest.countDocuments({
        $or: [{ owner: userId }, { borrower: userId }],
        status: "returned"
      }),
      Resource.countDocuments({ owner: userId, isArchived: { $ne: true } }),
      BorrowRequest.find({ $or: [{ owner: userId }, { borrower: userId }] })
        .populate("resource", "title")
        .populate("borrower", "name")
        .populate("owner", "name")
        .sort({ updatedAt: -1 })
        .limit(8),
      Resource.find({ owner: userId, isArchived: { $ne: true } }).sort({ createdAt: -1 }).limit(5)
    ]);

    const requestActivity = recentRequests.map((item) => {
      const incoming = item.owner._id.toString() === userId.toString();
      const title = item.resource ? item.resource.title : "a resource";
      const person = incoming ? item.borrower?.name : item.owner?.name;
      const action = incoming
        ? `${person} requested to borrow "${title}"`
        : `You requested to borrow "${title}"`;

      return {
        type: "request",
        status: item.status,
        message: `${action} (${item.status})`,
        date: item.updatedAt
      };
    });

    const listingActivity = myRecentResources.map((item) => ({
      type: "listing",
      status: item.availability,
      message: `You listed "${item.title}"`,
      date: item.createdAt
    }));

    const recentActivity = [...requestActivity, ...listingActivity]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 8);

    res.status(200).json({
      success: true,
      stats: {
        totalResources,
        availableResources,
        pendingRequests,
        activeBorrowings,
        completedExchanges,
        myListings
      },
      recentActivity
    });
  } catch (error) {
    console.error("Dashboard Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load dashboard" });
  }
};

module.exports = { getDashboard };
