const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    type: {
      type: String,
      required: true,
      enum: [
        "borrow_request",
        "borrow_accepted",
        "borrow_rejected",
        "resource_returned",
        "review_received",
        "handover_confirmed",
        "return_requested",
        "return_confirmed"
      ]
    },

    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300
    },

    resource: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Resource",
      default: null
    },

    request: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BorrowRequest",
      default: null
    },

    read: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, read: 1 });

const Notification = mongoose.model("Notification", notificationSchema);

module.exports = Notification;
