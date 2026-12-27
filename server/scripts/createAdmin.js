const dotenv = require("dotenv");
const path = require("path");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const connectDB = require("../src/config/db");
const User = require("../src/models/User");
const { isValidEmail, isNonEmptyString } = require("../src/utils/validation");

dotenv.config({ path: path.join(__dirname, "..", ".env") });

const createAdmin = async () => {
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

  if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error(
      "Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD in server/.env before running this script"
    );
  }

  if (!isNonEmptyString(ADMIN_NAME, 80)) {
    throw new Error("ADMIN_NAME must be a valid name (max 80 characters)");
  }

  if (!isValidEmail(ADMIN_EMAIL)) {
    throw new Error("ADMIN_EMAIL must be a valid email address");
  }

  if (typeof ADMIN_PASSWORD !== "string" || ADMIN_PASSWORD.length < 12) {
    throw new Error("ADMIN_PASSWORD must be at least 12 characters long");
  }

  await connectDB();

  const existingAdmin = await User.countDocuments({ role: "admin" });
  if (existingAdmin > 0) {
    throw new Error("An admin account already exists; one-time setup cannot be repeated");
  }

  const email = ADMIN_EMAIL.trim().toLowerCase();
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new Error("This email is already registered as a student");
  }

  const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 12);

  const admin = await User.create({
    name: ADMIN_NAME.trim(),
    email,
    password: hashedPassword,
    role: "admin"
  });

  console.log(`Admin account created successfully for ${admin.email}`);
};

createAdmin()
  .catch((error) => {
    console.error("Admin setup failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await mongoose.disconnect();
    } catch {}
  });
