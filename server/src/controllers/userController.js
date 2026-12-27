const User = require("../models/User");
const Resource = require("../models/Resource");
const BorrowRequest = require("../models/BorrowRequest");
const Review = require("../models/Review");
const ResourceReport = require("../models/ResourceReport");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { generateToken, publicUser } = require("../utils/token");
const { verifyGoogleIdToken } = require("../utils/googleAuth");
const { isValidEmail, isNonEmptyString } = require("../utils/validation");
const mailer = require("../utils/mailer");

const VERIFICATION_TTL = 24 * 60 * 60 * 1000;
const RESET_TTL = 60 * 60 * 1000;
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");
const newToken = () => crypto.randomBytes(32).toString("hex");
const trySendEmail = async (send) => {
  try {
    await send();
  } catch (error) {
    console.error("Email Error:", error.message);
  }
};

const isValidAvatar = (value) => {
  if (value === "") return true;
  if (typeof value !== "string") return false;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!match) return false;
  return Math.floor((match[2].length * 3) / 4) <= 1.5 * 1024 * 1024;
};

const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    if (req.body && req.body.role !== undefined) {
      return res.status(400).json({
        success: false,
        message: "Role cannot be set during registration"
      });
    }

    if (!isNonEmptyString(name, 80)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid name (max 80 characters)"
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address"
      });
    }

    if (typeof password !== "string" || password.length < 6 || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: "Password must be between 6 and 128 characters"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email already registered"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const rawToken = newToken();

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      isVerified: false,
      verificationTokenHash: hashToken(rawToken),
      verificationExpiresAt: new Date(Date.now() + VERIFICATION_TTL)
    });

    await trySendEmail(() => mailer.sendVerificationEmail(user.email, rawToken));

    res.status(201).json({
      success: true,
      message: "Registration successful. Please verify your email before logging in.",
      user: publicUser(user)
    });
  } catch (error) {
    console.error("Registration Error:", error.message);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email already registered"
      });
    }

    res.status(500).json({
      success: false,
      message: "Registration failed"
    });
  }
};

const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (!isValidEmail(email) || typeof password !== "string" || !password) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email and password"
      });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    const isMatch = user.password
      ? await bcrypt.compare(password, user.password)
      : false;

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    if (user.isBlocked) {
      return res.status(403).json({
        success: false,
        message: "Account is blocked"
      });
    }

    if (user.isVerified === false) {
      return res.status(403).json({
        success: false,
        message: "Please verify your email before logging in"
      });
    }

    res.status(200).json({
      success: true,
      message: "Login successful",
      token: generateToken(user),
      user: publicUser(user)
    });
  } catch (error) {
    console.error("Login Error:", error.message);

    res.status(500).json({
      success: false,
      message: "Login failed"
    });
  }
};

const googleAuth = async (req, res) => {
  try {
    const idToken = req.body?.idToken;

    if (
      typeof idToken !== "string" ||
      idToken.length < 20 ||
      idToken.length > 8192 ||
      idToken.split(".").length !== 3
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid Google ID token"
      });
    }

    let identity;
    try {
      identity = await verifyGoogleIdToken(idToken);
    } catch (error) {
      if (error.status === 503) {
        return res.status(503).json({
          success: false,
          message: "Google Sign-In is not configured"
        });
      }
      return res.status(401).json({
        success: false,
        message: "Invalid or expired Google token"
      });
    }

    const userByGoogleId = await User.findOne({ googleId: identity.googleId });
    if (userByGoogleId && userByGoogleId.email !== identity.email) {
      return res.status(403).json({
        success: false,
        message: "Google account does not match an existing account"
      });
    }

    let user = userByGoogleId || (await User.findOne({ email: identity.email }));

    if (!user) {
      const fallbackName = identity.email.split("@")[0].slice(0, 80) || "Student";
      try {
        user = await User.create({
          name: (identity.name || fallbackName).slice(0, 80),
          email: identity.email,
          googleId: identity.googleId,
          isVerified: true
        });
      } catch (error) {
        if (error.code !== 11000) throw error;
        user = await User.findOne({
          $or: [{ googleId: identity.googleId }, { email: identity.email }]
        });
        if (!user) {
          return res.status(409).json({
            success: false,
            message: "Could not complete Google Sign-In"
          });
        }
      }
    }

    if (user.isBlocked) {
      return res.status(403).json({
        success: false,
        message: "Account is blocked"
      });
    }

    if (user.isVerified === false) {
      return res.status(403).json({
        success: false,
        message: "Please verify your email before using Google Sign-In"
      });
    }

    if (user.googleId !== identity.googleId) {
      await User.updateOne(
        {
          _id: user._id,
          $or: [{ googleId: null }, { googleId: { $exists: false } }]
        },
        { $set: { googleId: identity.googleId } }
      );
    }

    res.status(200).json({
      success: true,
      message: "Login successful",
      token: generateToken(user),
      user: publicUser(user)
    });
  } catch (error) {
    console.error("Google Auth Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Google authentication failed"
    });
  }
};

const getMe = (req, res) => {
  res.status(200).json({
    success: true,
    user: publicUser(req.user)
  });
};

const logoutUser = async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { $inc: { tokenVersion: 1 } });

    res.status(200).json({
      success: true,
      message: "Logged out successfully"
    });
  } catch (error) {
    console.error("Logout Error:", error.message);
    res.status(500).json({ success: false, message: "Could not log out" });
  }
};

const getProfile = async (req, res) => {
  try {
    const [resources, borrowings, written, received, reports] = await Promise.all([
      Resource.find({ owner: req.user._id }).sort({ createdAt: -1 }),
      BorrowRequest.find({ borrower: req.user._id })
        .populate("resource", "title category availability")
        .populate("owner", "name university")
        .sort({ createdAt: -1 }),
      Review.find({ reviewer: req.user._id })
        .populate("resource", "title")
        .populate("reviewee", "name")
        .sort({ createdAt: -1 }),
      Review.find({ reviewee: req.user._id })
        .populate("resource", "title")
        .populate("reviewer", "name")
        .sort({ createdAt: -1 }),
      ResourceReport.find({ reporter: req.user._id })
        .populate("resource", "title category availability")
        .sort({ createdAt: -1 })
    ]);

    res.status(200).json({
      success: true,
      user: publicUser(req.user),
      resources,
      borrowings,
      reviews: { written, received },
      reports
    });
  } catch (error) {
    console.error("Get Profile Error:", error.message);
    res.status(500).json({ success: false, message: "Could not load profile" });
  }
};

const updateProfile = async (req, res) => {
  try {
    const body = req.body || {};
    const allowed = ["name", "bio", "phone", "avatar"];

    if (Object.keys(body).some((key) => !allowed.includes(key))) {
      return res.status(400).json({
        success: false,
        message: "Only name, bio, phone and avatar can be updated"
      });
    }

    const updates = {};

    if (body.name !== undefined) {
      if (!isNonEmptyString(body.name, 80)) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid name (max 80 characters)"
        });
      }
      updates.name = body.name.trim();
    }

    if (body.bio !== undefined) {
      if (typeof body.bio !== "string" || body.bio.trim().length > 300) {
        return res.status(400).json({
          success: false,
          message: "Bio must be under 300 characters"
        });
      }
      updates.bio = body.bio.trim();
    }

    if (body.phone !== undefined) {
      if (typeof body.phone !== "string" || body.phone.trim().length > 30) {
        return res.status(400).json({
          success: false,
          message: "Phone must be under 30 characters"
        });
      }
      updates.phone = body.phone.trim();
    }

    if (body.avatar !== undefined) {
      if (!isValidAvatar(body.avatar)) {
        return res.status(400).json({
          success: false,
          message: "Profile picture must be a PNG, JPEG or WebP image under 1.5 MB"
        });
      }
      updates.avatar = body.avatar;
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    Object.assign(user, updates);
    await user.save();

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user: publicUser(user)
    });
  } catch (error) {
    console.error("Update Profile Error:", error.message);
    res.status(500).json({ success: false, message: "Could not update profile" });
  }
};

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (typeof currentPassword !== "string" || !currentPassword) {
      return res.status(400).json({
        success: false,
        message: "Current password is required"
      });
    }

    if (typeof newPassword !== "string" || newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({
        success: false,
        message: "New password must be between 6 and 128 characters"
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password must be different from current password"
      });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const isMatch = user.password
      ? await bcrypt.compare(currentPassword, user.password)
      : false;

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Current password is incorrect"
      });
    }

    user.password = await bcrypt.hash(newPassword, 12);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    res.status(200).json({
      success: true,
      message: "Password changed successfully"
    });
  } catch (error) {
    console.error("Change Password Error:", error.message);
    res.status(500).json({ success: false, message: "Could not change password" });
  }
};

const verifyEmail = async (req, res) => {
  try {
    const token = req.query.token || req.body?.token;

    if (typeof token !== "string" || token.length !== 64) {
      return res.status(400).json({
        success: false,
        message: "Verification link is invalid or has expired"
      });
    }

    const user = await User.findOne({
      verificationTokenHash: hashToken(token),
      verificationExpiresAt: { $gt: new Date() }
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Verification link is invalid or has expired"
      });
    }

    user.isVerified = true;
    user.verificationTokenHash = null;
    user.verificationExpiresAt = null;
    await user.save();

    res.status(200).json({
      success: true,
      message: "Email verified successfully. You can now log in.",
      user: publicUser(user)
    });
  } catch (error) {
    console.error("Verify Email Error:", error.message);
    res.status(500).json({ success: false, message: "Could not verify email" });
  }
};

const resendVerification = async (req, res) => {
  try {
    const { email } = req.body || {};

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address"
      });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });

    if (user && user.isVerified === false) {
      const rawToken = newToken();
      user.verificationTokenHash = hashToken(rawToken);
      user.verificationExpiresAt = new Date(Date.now() + VERIFICATION_TTL);
      await user.save();
      await trySendEmail(() => mailer.sendVerificationEmail(user.email, rawToken));
    }

    res.status(200).json({
      success: true,
      message: "If your account needs verification, a new email has been sent"
    });
  } catch (error) {
    console.error("Resend Verification Error:", error.message);
    res.status(500).json({ success: false, message: "Could not resend verification email" });
  }
};

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body || {};

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address"
      });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });

    if (user) {
      const rawToken = newToken();
      user.passwordResetTokenHash = hashToken(rawToken);
      user.passwordResetExpiresAt = new Date(Date.now() + RESET_TTL);
      await user.save();
      await trySendEmail(() => mailer.sendPasswordResetEmail(user.email, rawToken));
    }

    res.status(200).json({
      success: true,
      message: "If an account exists, a password reset email has been sent"
    });
  } catch (error) {
    console.error("Forgot Password Error:", error.message);
    res.status(500).json({ success: false, message: "Could not process password reset request" });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body || {};

    if (typeof token !== "string" || token.length !== 64) {
      return res.status(400).json({
        success: false,
        message: "Password reset link is invalid or has expired"
      });
    }

    if (typeof password !== "string" || password.length < 6 || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: "New password must be between 6 and 128 characters"
      });
    }

    const user = await User.findOne({
      passwordResetTokenHash: hashToken(token),
      passwordResetExpiresAt: { $gt: new Date() }
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Password reset link is invalid or has expired"
      });
    }

    user.password = await bcrypt.hash(password, 12);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;
    await user.save();

    res.status(200).json({
      success: true,
      message: "Password reset successfully. You can now log in."
    });
  } catch (error) {
    console.error("Reset Password Error:", error.message);
    res.status(500).json({ success: false, message: "Could not reset password" });
  }
};

module.exports = {
  registerUser,
  loginUser,
  googleAuth,
  getMe,
  logoutUser,
  getProfile,
  updateProfile,
  changePassword,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword
};
