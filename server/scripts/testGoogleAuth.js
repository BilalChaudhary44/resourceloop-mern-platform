const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { OAuth2Client } = require("google-auth-library");

const sentEmails = [];
const mailer = require("../src/utils/mailer");
mailer.sendMail = async (message) => {
  sentEmails.push(message);
  return { skipped: false };
};

const envPath = path.join(__dirname, "..", ".env");
const env = fs.readFileSync(envPath, "utf8");
const get = (k) => {
  const m = env.match(new RegExp("^" + k + "=(.*)$", "m"));
  return m ? m[1].trim() : "";
};

process.env.NODE_ENV = "test";
process.env.MONGO_URI = get("MONGO_URI").replace(/\/([^/?]+)(\?|$)/, "/resourceloop_handover_test$2");
process.env.JWT_SECRET = get("JWT_SECRET");
process.env.GOOGLE_CLIENT_ID = "resourceloop-test-client.apps.googleusercontent.com";

const connectDB = require("../src/config/db");
const app = require("../src/server");
const User = require("../src/models/User");
const Resource = require("../src/models/Resource");

const TEST_KID = "resourceloop-test-key";
const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const otherKeys = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });

OAuth2Client.prototype.getFederatedSignonCertsAsync = async () => ({
  certs: { [TEST_KID]: publicKey.export({ type: "spki", format: "pem" }) }
});

const makeGoogleToken = (claims = {}, signingKey = privateKey) => {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign(
    {
      iss: "https://accounts.google.com",
      aud: process.env.GOOGLE_CLIENT_ID,
      sub: "google-sub-default",
      email: "google.default@test.local",
      email_verified: true,
      name: "Google Default",
      iat: now,
      exp: now + 3600,
      ...claims
    },
    signingKey,
    { algorithm: "RS256", keyid: TEST_KID }
  );
};

let pass = 0;
let fail = 0;
const failures = [];
const check = (name, condition, detail = "") => {
  if (condition) pass += 1;
  else {
    fail += 1;
    failures.push(`${name}${detail ? " -> " + detail : ""}`);
  }
};

let PORT;
const api = async (method, url, token, body) => {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`http://127.0.0.1:${PORT}${url}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};
const google = (idToken, extra = {}) =>
  api("POST", "/api/users/google-auth", undefined, { idToken, ...extra });

(async () => {
  await connectDB();
  if (mongoose.connection.name !== "resourceloop_handover_test") {
    throw new Error("Refusing to run outside isolated test DB: " + mongoose.connection.name);
  }
  await mongoose.connection.dropDatabase();
  await User.init();

  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => {
      PORT = s.address().port;
      resolve(s);
    });
  });

  try {
    const indexes = await User.collection.indexes();
    check("partial unique googleId index exists", indexes.some(
      (idx) => idx.unique && idx.key?.googleId === 1 && idx.partialFilterExpression?.googleId?.$type === "string"
    ));

    // 1. New student account creation through Google
    const newToken = makeGoogleToken({
      sub: "google-sub-new",
      email: "Google.New@Test.Local",
      name: "Google New Student"
    });
    let r = await google(newToken, { role: "admin", name: "Spoofed", email: "spoof@test.local", googleId: "spoof" });
    check("successful Google auth 200", r.status === 200, r.status);
    check("response structure matches login", r.data.success === true && r.data.message === "Login successful" && typeof r.data.token === "string" && r.data.user?.email === "google.new@test.local", JSON.stringify(r.data));
    check("new Google user has student role", r.data.user?.role === "student", r.data.user?.role);
    check("name comes from verified token not request body", r.data.user?.name === "Google New Student", r.data.user?.name);
    const createdUser = await User.findOne({ email: "google.new@test.local" });
    check("googleId stored safely", createdUser?.googleId === "google-sub-new", createdUser?.googleId);
    check("new Google user verified via Google email", createdUser?.isVerified === true);
    check("no password or raw Google token stored", !createdUser.password && !JSON.stringify(createdUser.toObject()).includes(newToken));
    check("response exposes no credentials", !JSON.stringify(r.data).includes("password") && !JSON.stringify(r.data).includes(newToken));

    // 2. JWT generation and subsequent authentication
    const googleJwt = r.data.token;
    r = await api("GET", "/api/users/me", googleJwt);
    check("Google JWT authenticates /api/users/me", r.status === 200 && r.data.user?.id === String(createdUser._id), r.status);
    r = await api("GET", "/api/admin/stats", googleJwt);
    check("student Google user denied admin access", r.status === 403, r.status);

    // 3. Duplicate account prevention
    r = await google(newToken);
    check("repeat Google auth 200", r.status === 200, r.status);
    check("no duplicate user created", (await User.countDocuments({ email: "google.new@test.local" })) === 1);
    check("same user ID returned", r.data.user?.id === String(createdUser._id));

    // 4. Logout / tokenVersion invalidation and re-auth
    r = await api("POST", "/api/users/logout", googleJwt);
    check("logout 200", r.status === 200, r.status);
    r = await api("GET", "/api/users/me", googleJwt);
    check("tokenVersion revokes Google JWT", r.status === 401, r.status);
    r = await google(newToken);
    check("fresh Google auth after logout 200", r.status === 200 && Boolean(r.data.token), r.status);
    r = await api("GET", "/api/users/me", r.data.token);
    check("fresh JWT works after logout", r.status === 200, r.status);

    // 5. Invalid, malformed, expired, wrong audience, bad signature, unverified email
    r = await google("not-a-jwt");
    check("malformed token rejected", r.status === 400, r.status);
    r = await google(newToken, { idToken: 12345 });
    check("non-string token rejected", r.status === 400, r.status);

    const originalError = console.error;
    const errorLogs = [];
    console.error = (...args) => errorLogs.push(args.join(" "));
    try {
      r = await google(makeGoogleToken({}, otherKeys.privateKey));
    } finally {
      console.error = originalError;
    }
    check("invalid signature rejected", r.status === 401, r.status);
    check("raw token not logged on verification error", !errorLogs.some((line) => line.includes("eyJ")) && errorLogs.length === 0);

    r = await google(makeGoogleToken({ exp: Math.floor(Date.now() / 1000) - 600 }));
    check("expired token rejected", r.status === 401, r.status);
    r = await google(makeGoogleToken({ aud: "some-other-client-id" }));
    check("incorrect audience rejected", r.status === 401, r.status);
    r = await google(makeGoogleToken({ iss: "https://evil.example" }));
    check("incorrect issuer rejected", r.status === 401, r.status);
    r = await google(makeGoogleToken({ email_verified: false }));
    check("unverified Google email rejected", r.status === 401, r.status);
    r = await google(makeGoogleToken({ email_verified: undefined }));
    check("missing email_verified claim rejected", r.status === 401, r.status);
    r = await google(makeGoogleToken({ email: "not-an-email" }));
    check("invalid email claim rejected", r.status === 401, r.status);
    r = await google(makeGoogleToken({ sub: "" }));
    check("missing sub claim rejected", r.status === 401, r.status);

    const savedClientId = process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_ID;
    r = await google(newToken);
    check("missing server configuration returns 503", r.status === 503, r.status);
    process.env.GOOGLE_CLIENT_ID = savedClientId;

    // 6. Existing password account: secure linking, password & history preserved
    const bcrypt = require("bcryptjs");
    const existingHash = await bcrypt.hash("password123", 4);
    const existing = await User.create({
      name: "Existing Student",
      email: "existing@test.local",
      password: existingHash,
      role: "student"
    });
    const ownedResource = await Resource.create({
      title: "Existing Textbook",
      description: "d",
      category: "Books",
      condition: "Good",
      availability: "available",
      owner: existing._id
    });
    const existingGoogleToken = makeGoogleToken({
      sub: "google-sub-existing",
      email: "existing@test.local",
      name: "Different Google Name"
    });
    r = await google(existingGoogleToken);
    check("existing account Google auth 200", r.status === 200, r.status);
    check("existing user ID reused", r.data.user?.id === String(existing._id), r.data.user?.id);
    const afterLink = await User.findById(existing._id);
    check("existing password hash not overwritten", afterLink.password === existingHash);
    check("existing name not overwritten", afterLink.name === "Existing Student");
    check("role preserved", afterLink.role === "student");
    check("googleId linked", afterLink.googleId === "google-sub-existing");
    check("resource preserved", Boolean(await Resource.findById(ownedResource._id)));
    r = await api("POST", "/api/users/login", undefined, { email: "existing@test.local", password: "password123" });
    check("existing password login still works after Google link", r.status === 200 && Boolean(r.data.token), r.status);
    r = await google(existingGoogleToken);
    check("existing account Google auth idempotent", r.status === 200 && r.data.user?.id === String(existing._id), r.status);
    check("still only one existing account", (await User.countDocuments({ email: "existing@test.local" })) === 1);

    // 7. Admin role preservation
    const admin = await User.create({
      name: "Campus Admin",
      email: "admin.google@test.local",
      password: await bcrypt.hash("adminpass123", 4),
      role: "admin"
    });
    const adminGoogleToken = makeGoogleToken({
      sub: "google-sub-admin",
      email: "admin.google@test.local",
      name: "Google Admin Name"
    });
    r = await google(adminGoogleToken);
    check("admin Google auth 200", r.status === 200, r.status);
    check("admin role preserved in response", r.data.user?.role === "admin", r.data.user?.role);
    check("admin role preserved in DB", (await User.findById(admin._id)).role === "admin");
    r = await api("GET", "/api/admin/stats", r.data.token);
    check("admin JWT passes admin middleware", r.status === 200, r.status);

    // 8. Blocked-user rejection
    const blocked = await User.create({
      name: "Blocked Student",
      email: "blocked.google@test.local",
      password: await bcrypt.hash("password123", 4),
      isBlocked: true,
      tokenVersion: 3
    });
    const blockedToken = makeGoogleToken({
      sub: "google-sub-blocked",
      email: "blocked.google@test.local"
    });
    r = await google(blockedToken);
    check("blocked user rejected via Google", r.status === 403 && !r.data.token, r.status);
    check("blocked user not linked or modified", (await User.findById(blocked._id)).googleId === undefined && (await User.findById(blocked._id)).tokenVersion === 3);

    // 9. Unverified existing account cannot be taken over
    const unverified = await User.create({
      name: "Pending Student",
      email: "unverified.google@test.local",
      password: await bcrypt.hash("password123", 4),
      isVerified: false
    });
    r = await google(makeGoogleToken({
      sub: "google-sub-unverified",
      email: "unverified.google@test.local"
    }));
    check("unverified existing account rejected", r.status === 403 && !r.data.token, r.status);
    check("unverified account untouched", (await User.findById(unverified._id)).isVerified === false && (await User.findById(unverified._id)).googleId === undefined);

    // 10. Google identity collision with another email
    r = await google(makeGoogleToken({
      sub: "google-sub-existing",
      email: "another@test.local"
    }));
    check("googleId/email mismatch rejected", r.status === 403, r.status);

    // 11. Existing registration, verification and password login compatibility
    const beforeEmails = sentEmails.length;
    r = await api("POST", "/api/users/register", undefined, {
      name: "Regular Student",
      email: "regular@test.local",
      password: "secret123"
    });
    check("existing registration still 201", r.status === 201 && !r.data.token, r.status);
    const rawVerifyToken = sentEmails.slice(beforeEmails).find((m) => m.to === "regular@test.local")?.text.match(/token=([a-f0-9]{64})/)?.[1];
    check("verification email still sent", Boolean(rawVerifyToken));
    r = await api("GET", `/api/users/verify-email?token=${rawVerifyToken}`);
    check("email verification still works", r.status === 200, r.status);
    r = await api("POST", "/api/users/login", undefined, { email: "regular@test.local", password: "secret123" });
    check("password login still works", r.status === 200 && Boolean(r.data.token), r.status);
    r = await api("GET", "/api/users/me", r.data.token);
    check("password JWT still authenticates", r.status === 200, r.status);

    // 12. Google-only user cannot use password login or changePassword without a password
    r = await api("POST", "/api/users/login", undefined, { email: "google.new@test.local", password: "anything" });
    check("Google-only user rejected on password login", r.status === 401, r.status);
    const freshGoogle = await google(newToken);
    r = await api("PUT", "/api/users/password", freshGoogle.data.token, { currentPassword: "nope", newPassword: "newpass123" });
    check("changePassword safely rejects Google-only user", r.status === 400, r.status);
    r = await api("POST", "/api/users/forgot-password", undefined, { email: "google.new@test.local" });
    check("forgot password works for Google-only user", r.status === 200, r.status);
    const resetToken = sentEmails.slice(beforeEmails).find((m) => m.subject === "Reset your ResourceLoop password" && m.to === "google.new@test.local")?.text.match(/token=([a-f0-9]{64})/)?.[1];
    r = await api("POST", "/api/users/reset-password", undefined, { token: resetToken, password: "newpass123" });
    check("password reset works for Google-only user", r.status === 200, r.status);
    r = await api("POST", "/api/users/login", undefined, { email: "google.new@test.local", password: "newpass123" });
    check("password login works after Google user sets a password", r.status === 200 && Boolean(r.data.token), r.status);
    r = await google(newToken);
    check("Google sign-in still works after password set", r.status === 200, r.status);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.dropDatabase();
    console.log(`SUMMARY|${pass}|${fail}|resourceloop_handover_test`);
    if (failures.length) console.log("FAILURES:\n" + failures.join("\n"));
    console.log("CLEANUP|dropped test db");
    await mongoose.disconnect();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
