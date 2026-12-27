
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    password: {
      type: String,
      validate: {
        validator: function (value) {
          return Boolean(value) || Boolean(this.googleId);
        },
        message: "Password is required for email accounts"
      }
    },

    googleId: {
      type: String,
      trim: true
    },

    university: {
      type: String,
      default: "COMSATS University Sahiwal"
    },

    bio: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ""
    },

    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: ""
    },

    avatar: {
      type: String,
      default: ""
    },

    role: {
      type: String,
      enum: ["student", "admin"],
      default: "student"
    },

    isVerified: {
      type: Boolean,
      default: true
    },

    verificationTokenHash: {
      type: String,
      default: null
    },

    verificationExpiresAt: {
      type: Date,
      default: null
    },

    passwordResetTokenHash: {
      type: String,
      default: null
    },

    passwordResetExpiresAt: {
      type: Date,
      default: null
    },

    tokenVersion: {
      type: Number,
      default: 0
    },

    isBlocked: {
      type: Boolean,
      default: false
    },

    blockedAt: {
      type: Date,
      default: null
    },

    blockReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ""
    },

    blockedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    }
  },
  {
    timestamps: true
  }
);

userSchema.index(
  { googleId: 1 },
  { unique: true, partialFilterExpression: { googleId: { $type: "string" } } }
);

const User = mongoose.model("User", userSchema);

module.exports = User;
