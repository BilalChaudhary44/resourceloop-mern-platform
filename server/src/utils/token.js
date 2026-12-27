const jwt = require("jsonwebtoken");

const generateToken = (user) =>
  jwt.sign({ id: user._id, tokenVersion: user.tokenVersion || 0 }, process.env.JWT_SECRET, { expiresIn: "7d" });

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  university: user.university,
  bio: user.bio || "",
  phone: user.phone || "",
  avatar: user.avatar || "",
  role: user.role
});

module.exports = { generateToken, publicUser };
