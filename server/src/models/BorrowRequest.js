const mongoose = require("mongoose");

const borrowRequestSchema = new mongoose.Schema(
  {
    resource: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Resource",
      required: true,
      index: true
    },

    borrower: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    status: {
      type: String,
      enum: ["pending", "approved", "active", "return_pending", "returned", "rejected"],
      default: "pending"
    },

    message: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ""
    },

    approvedAt: {
      type: Date,
      default: null
    },

    receivedAt: {
      type: Date,
      default: null
    },

    returnRequestedAt: {
      type: Date,
      default: null
    },

    returnedAt: {
      type: Date,
      default: null
    },

    completedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

borrowRequestSchema.index({ resource: 1, status: 1 });
borrowRequestSchema.index({ borrower: 1, status: 1 });
borrowRequestSchema.index({ owner: 1, status: 1 });
borrowRequestSchema.index({ resource: 1, borrower: 1, status: 1 });

const BorrowRequest = mongoose.model("BorrowRequest", borrowRequestSchema);

module.exports = BorrowRequest;
