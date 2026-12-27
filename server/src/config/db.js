const dns = require("dns").promises;
const mongoose = require("mongoose");

const atlasResolver = new dns.Resolver();
atlasResolver.setServers(["8.8.8.8", "8.8.4.4"]);

const defaultResolve = dns.resolve;
dns.resolve = (hostname, rrtype, ...args) => {
  if (
    typeof rrtype === "string" &&
    (rrtype === "SRV" || rrtype === "TXT") &&
    hostname.toLowerCase().endsWith(".mongodb.net")
  ) {
    return atlasResolver.resolve(hostname, rrtype, ...args);
  }
  return defaultResolve(hostname, rrtype, ...args);
};

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 20000 });

    console.log("MongoDB Connected Successfully!");
    console.log(`Database: ${mongoose.connection.name}`);
  } catch (error) {
    console.error("MongoDB Connection Failed:", error.message);
    throw error;
  }
};

module.exports = connectDB;
