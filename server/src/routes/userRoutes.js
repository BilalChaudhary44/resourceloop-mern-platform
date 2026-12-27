const express = require("express");
const { protect } = require("../middleware/auth");

const router = express.Router();

const {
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
} = require("../controllers/userController");

router.get("/test", (req, res) => {
  res.status(200).json({
    success: true,
    message: "User API is working!"
  });
});

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/google-auth", googleAuth);
router.get("/verify-email", verifyEmail);
router.post("/verify-email", verifyEmail);
router.post("/resend-verification", resendVerification);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);
router.get("/me", protect, getMe);
router.post("/logout", protect, logoutUser);
router.get("/profile", protect, getProfile);
router.put("/profile", protect, updateProfile);
router.put("/password", protect, changePassword);

module.exports = router;
