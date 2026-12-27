const mongoose = require("mongoose");

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const isNonEmptyString = (value, maxLength = 2000) =>
  typeof value === "string" && value.trim().length > 0 && value.trim().length <= maxLength;

const isValidEmail = (email) =>
  typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

module.exports = { isValidObjectId, isNonEmptyString, isValidEmail };
