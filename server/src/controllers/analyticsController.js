const User = require("../models/User");
const Resource = require("../models/Resource");
const BorrowRequest = require("../models/BorrowRequest");
const { isValidObjectId } = require("../utils/validation");
const { CATEGORIES } = require("../utils/categories");
const STATUSES = ["pending", "approved", "active", "return_pending", "returned", "rejected"];

const monthWindowStart = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
};

const monthKey = (date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
const monthLabel = (key) => {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
};

const lastMonths = () => {
  const start = monthWindowStart();
  const keys = [];
  for (let i = 0; i < 6; i += 1) {
    keys.push(monthKey(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1))));
  }
  return keys;
};

const monthlySeries = async (Model, match) => {
  const start = monthWindowStart();
  const rows = await Model.aggregate([
    { $match: { ...match, createdAt: { $gte: start } } },
    { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" } }, count: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  ]);
  const map = new Map(rows.map((row) => [row._id, row.count]));
  return lastMonths().map((key) => ({ month: monthLabel(key), count: map.get(key) || 0 }));
};

const getAnalytics = async (req, res) => {
  try {
    const [monthlyRegistrations, monthlyBorrowing, categoryRows, availabilityRows, statusRows, utilization] = await Promise.all([
      monthlySeries(User, { role: "student" }),
      monthlySeries(BorrowRequest, {}),
      Resource.aggregate([{ $match: { isArchived: { $ne: true } } }, { $group: { _id: "$category", count: { $sum: 1 } } }]),
      Resource.aggregate([{ $match: { isArchived: { $ne: true } } }, { $group: { _id: "$availability", count: { $sum: 1 } } }]),
      BorrowRequest.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Resource.aggregate([
        { $match: { isArchived: { $ne: true } } },
        { $lookup: { from: "borrowrequests", localField: "_id", foreignField: "resource", as: "requests" } },
        {
          $project: {
            title: 1,
            requestCount: { $size: "$requests" },
            completedCount: {
              $size: {
                $filter: {
                  input: "$requests",
                  as: "request",
                  cond: { $eq: ["$$request.status", "returned"] }
                }
              }
            }
          }
        },
        { $match: { requestCount: { $gt: 0 } } },
        { $sort: { requestCount: -1, completedCount: -1 } },
        { $limit: 5 }
      ])
    ]);

    const categoryMap = new Map(categoryRows.map((row) => [row._id, row.count]));
    const availabilityMap = new Map(availabilityRows.map((row) => [row._id, row.count]));
    const statusMap = new Map(statusRows.map((row) => [row._id, row.count]));

    res.status(200).json({
      success: true,
      analytics: {
        monthlyRegistrations,
        monthlyBorrowing,
        popularCategories: [...new Set([...CATEGORIES, ...categoryRows.map((row) => row._id).filter(Boolean)])]
          .map((category) => ({ category, count: categoryMap.get(category) || 0 })),
        availability: [
          { name: "Available", value: availabilityMap.get("available") || 0 },
          { name: "Unavailable", value: availabilityMap.get("borrowed") || 0 }
        ],
        statusDistribution: STATUSES.map((status) => ({ status, count: statusMap.get(status) || 0 })),
        utilization: utilization.map((row) => ({
          title: row.title,
          requestCount: row.requestCount,
          completedCount: row.completedCount
        }))
      }
    });
  } catch (error) {
    console.error("Admin Analytics Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load analytics" });
  }
};

module.exports = { getAnalytics };
