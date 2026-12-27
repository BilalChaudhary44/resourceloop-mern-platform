const mongoose = require("mongoose");
const { CATEGORIES, LEGACY_CATEGORIES } = require("../utils/categories");

const resourceSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000
    },

    category: {
      type: String,
      required: true,
      trim: true,
      enum: [...CATEGORIES, ...LEGACY_CATEGORIES]
    },

    condition: {
      type: String,
      required: true,
      enum: ["New", "Like New", "Good", "Fair"]
    },

    availability: {
      type: String,
      enum: ["available", "borrowed"],
      default: "available"
    },

    isArchived: {
      type: Boolean,
      default: false
    },

    archivedAt: {
      type: Date,
      default: null
    },

    image: {
      type: String,
      trim: true,
      default: ""
    },

    demoTag: {
      type: String,
      trim: true,
      default: ""
    },

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    }
  },
  {
    timestamps: true
  }
);

resourceSchema.index({ availability: 1, createdAt: -1 });

const Resource = mongoose.model("Resource", resourceSchema);

module.exports = Resource;
