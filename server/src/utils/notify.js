const Notification = require("../models/Notification");

const createNotification = async ({ user, type, message, resource = null, request = null }) => {
  if (!user) return;
  try {
    await Notification.create({ user, type, message: message.slice(0, 300), resource, request });
  } catch (error) {
    console.error("Notification Error:", error.message);
  }
};

module.exports = { createNotification };
