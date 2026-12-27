const mongoose = require("mongoose");

const resourceReportSchema = new mongoose.Schema(
  {
    resource: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Resource",
      required: true,
      index: true
    },

    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    reason: {
      type: String,
      required: true,
      enum: [
        "Inappropriate content",
        "Misleading information",
        "Spam or duplicate",
        "Damaged or unsafe item",
        "Other"
      ]
    },

    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    },

    status: {
      type: String,
      enum: ["pending", "reviewed", "resolved", "dismissed"],
      default: "pending"
    },

    resolutionNote: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ""
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    contactLog: {
      type: [
        {
          method: {
            type: String,
            enum: ["email", "phone"],
            required: true
          },
          note: {
            type: String,
            trim: true,
            maxlength: 500,
            default: ""
          },
          by: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
          },
          at: {
            type: Date,
            default: Date.now
          }
        }
      ],
      default: []
    }
  },
  { timestamps: true }
);

resourceReportSchema.index({ resource: 1, reporter: 1, status: 1 });

const ResourceReport = mongoose.model("ResourceReport", resourceReportSchema);

module.exports = ResourceReport;
