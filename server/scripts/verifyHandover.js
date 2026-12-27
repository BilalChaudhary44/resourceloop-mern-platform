const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const crypto = require("crypto");
const mailer = require("../src/utils/mailer");

const sentEmails = [];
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
process.env.MONGO_URI = get("MONGO_URI").replace(/\/([^/?]+)(\?|$)/, "/resourceloop_handover_test$2");
process.env.JWT_SECRET = get("JWT_SECRET");

const connectDB = require("../src/config/db");
const app = require("../src/server");
const User = require("../src/models/User");
const Resource = require("../src/models/Resource");
const BorrowRequest = require("../src/models/BorrowRequest");
const Notification = require("../src/models/Notification");

let pass = 0;
let fail = 0;
const failures = [];

function check(name, condition, detail = "") {
  if (condition) {
    pass += 1;
  } else {
    fail += 1;
    failures.push(`${name}${detail ? " -> " + detail : ""}`);
  }
}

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

let PORT;

(async () => {
  await connectDB();
  if (mongoose.connection.name !== "resourceloop_handover_test") {
    throw new Error("Refusing to run outside isolated test DB: " + mongoose.connection.name);
  }
  await mongoose.connection.dropDatabase();

  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => {
      PORT = s.address().port;
      resolve(s);
    });
  });

  try {
    const bilal = await User.create({ name: "Bilal", email: "bilal@test.local", password: "p", university: "U", role: "student" });
    const abdullah = await User.create({ name: "Abdullah", email: "abdullah@test.local", password: "p", university: "U", role: "student" });
    const ali = await User.create({ name: "Ali", email: "ali@test.local", password: "p", university: "U", role: "student" });
    const admin = await User.create({ name: "Admin", email: "admin@test.local", password: "p", university: "U", role: "admin" });

    const tok = (u) => jwt.sign({ id: u._id.toString() }, process.env.JWT_SECRET);
    const bTok = tok(bilal), aTok = tok(abdullah), alTok = tok(ali), admTok = tok(admin);

    const resource = await Resource.create({ title: "Test Textbook", description: "d", category: "Books", condition: "Good", availability: "available", owner: abdullah._id });

    // 1. Bilal requests Abdullah's resource
    let r = await api("POST", "/api/requests", bTok, { resourceId: resource._id.toString(), message: "hi" });
    check("1. create request 201", r.status === 201, r.status);
    const reqId = r.data.request?._id;
    check("1. request status pending", r.data.request?.status === "pending", r.data.request?.status);
    let notif = await Notification.find({ request: reqId, type: "borrow_request", user: abdullah._id });
    check("1. owner notified", notif.length === 1, notif.length);

    // 2. Abdullah approves
    r = await api("PATCH", `/api/requests/${reqId}/accept`, aTok);
    check("2. approve 200", r.status === 200, r.status);
    check("2. status approved", r.data.request?.status === "approved", r.data.request?.status);
    let resNow = await Resource.findById(resource._id);
    check("2. resource unavailable", resNow.availability === "borrowed", resNow.availability);
    notif = await Notification.find({ request: reqId, type: "borrow_accepted", user: bilal._id });
    check("3. borrower approval notification", notif.length === 1, notif.length);
    check("3. not active yet", !r.data.request?.receivedAt, String(r.data.request?.receivedAt));
    let borrowings = await api("GET", "/api/requests/borrowings", bTok);
    check("3. in my borrowings as approved", borrowings.data.requests.some((x) => x._id === reqId && x.status === "approved"));

    // Unauthorized & invalid confirmations
    r = await api("PATCH", `/api/requests/${reqId}/confirm-received`, aTok);
    check("owner cannot confirm receipt", r.status === 403, r.status);
    r = await api("PATCH", `/api/requests/${reqId}/confirm-received`, alTok);
    check("third party cannot confirm receipt", r.status === 403, r.status);
    r = await api("PATCH", `/api/requests/${reqId}/request-return`, bTok);
    check("cannot request return before handover", r.status === 409, r.status);
    r = await api("PATCH", `/api/requests/${reqId}/confirm-return`, aTok);
    check("cannot confirm return before return request", r.status === 409, r.status);
    r = await api("POST", "/api/requests", alTok, { resourceId: resource._id.toString() });
    check("unavailable resource cannot be requested", r.status === 409, r.status);

    // 5. Bilal confirms receipt
    r = await api("PATCH", `/api/requests/${reqId}/confirm-received`, bTok);
    check("5. confirm received 200", r.status === 200, r.status);
    check("6. status active", r.data.request?.status === "active", r.data.request?.status);
    check("5. receivedAt stored", Boolean(r.data.request?.receivedAt));
    notif = await Notification.find({ request: reqId, type: "handover_confirmed", user: abdullah._id });
    check("7. owner handover notification", notif.length === 1, notif.length);
    r = await api("PATCH", `/api/requests/${reqId}/confirm-received`, bTok);
    check("duplicate confirm received rejected", r.status === 409, r.status);
    check("no duplicate handover notification", (await Notification.countDocuments({ request: reqId, type: "handover_confirmed" })) === 1);
    borrowings = await api("GET", "/api/requests/borrowings", bTok);
    check("borrowing visible active to borrower", borrowings.data.requests.some((x) => x._id === reqId && x.status === "active"));
    let incoming = await api("GET", "/api/requests/incoming", aTok);
    check("borrowing visible active to owner", incoming.data.requests.some((x) => x._id === reqId && x.status === "active"));

    // 8. Bilal requests return
    r = await api("PATCH", `/api/requests/${reqId}/request-return`, bTok);
    check("8. request return 200", r.status === 200, r.status);
    check("8. status return_pending", r.data.request?.status === "return_pending", r.data.request?.status);
    check("8. returnRequestedAt stored", Boolean(r.data.request?.returnRequestedAt));
    notif = await Notification.find({ request: reqId, type: "return_requested", user: abdullah._id });
    check("9. owner return notification", notif.length === 1, notif.length);
    resNow = await Resource.findById(resource._id);
    check("return pending keeps resource unavailable", resNow.availability === "borrowed", resNow.availability);
    r = await api("PATCH", `/api/requests/${reqId}/confirm-return`, bTok);
    check("borrower cannot confirm own return", r.status === 403, r.status);

    // 10. Abdullah confirms return
    r = await api("PATCH", `/api/requests/${reqId}/confirm-return`, aTok);
    check("10. confirm return 200", r.status === 200, r.status);
    check("11. status returned", r.data.request?.status === "returned", r.data.request?.status);
    check("10. returnedAt stored", Boolean(r.data.request?.returnedAt));
    check("10. completedAt stored", Boolean(r.data.request?.completedAt));
    notif = await Notification.find({ request: reqId, type: "return_confirmed", user: bilal._id });
    check("return confirmation notification", notif.length === 1, notif.length);
    resNow = await Resource.findById(resource._id);
    check("12. resource available again", resNow.availability === "available", resNow.availability);
    r = await api("PATCH", `/api/requests/${reqId}/confirm-return`, aTok);
    check("duplicate confirm return rejected", r.status === 409, r.status);
    let completed = await api("GET", "/api/requests/completed", bTok);
    check("completed borrowing in history", completed.data.requests.some((x) => x._id === reqId));
    let outgoing = await api("GET", "/api/requests/outgoing?status=returned", bTok);
    check("outgoing returned filter works", outgoing.data.requests.some((x) => x._id === reqId));

    // Notification read/unread
    let unread = await api("GET", "/api/notifications/unread-count", bTok);
    check("unread count > 0", unread.data.unreadCount > 0, unread.data.unreadCount);
    r = await api("PATCH", `/api/notifications/${notif[0]._id}/read`, bTok);
    check("mark read 200", r.status === 200, r.status);
    let all = await api("GET", "/api/notifications", bTok);
    check("notification marked read", all.data.notifications.find((x) => x._id.toString() === notif[0]._id.toString())?.read === true);

    // Rejected request
    const res2 = await Resource.create({ title: "Reject Item", description: "d", category: "Notes", condition: "Good", availability: "available", owner: abdullah._id });
    r = await api("POST", "/api/requests", bTok, { resourceId: res2._id.toString() });
    const rejectId = r.data.request._id;
    r = await api("PATCH", `/api/requests/${rejectId}/reject`, aTok);
    check("reject 200", r.status === 200, r.status);
    check("rejected status", r.data.request?.status === "rejected");
    check("rejected notification", (await Notification.countDocuments({ request: rejectId, type: "borrow_rejected", user: bilal._id })) === 1);
    check("rejected resource still available", (await Resource.findById(res2._id)).availability === "available");
    r = await api("PATCH", `/api/requests/${rejectId}/accept`, aTok);
    check("cannot accept rejected request", r.status === 409, r.status);

    // Two borrowers requesting same resource
    const res3 = await Resource.create({ title: "Shared Item", description: "d", category: "Electronics", condition: "Good", availability: "available", owner: abdullah._id });
    let r1 = await api("POST", "/api/requests", bTok, { resourceId: res3._id.toString() });
    let r2 = await api("POST", "/api/requests", alTok, { resourceId: res3._id.toString() });
    check("both can request available resource", r1.status === 201 && r2.status === 201, `${r1.status}/${r2.status}`);
    check("two pending requests exist", (await BorrowRequest.countDocuments({ resource: res3._id, status: "pending" })) === 2);
    r = await api("PATCH", `/api/requests/${r1.data.request._id}/accept`, aTok);
    check("owner accepts first pending", r.status === 200, r.status);
    r = await api("PATCH", `/api/requests/${r2.data.request._id}/accept`, aTok);
    check("second accept blocked by availability", r.status === 409, r.status);
    check("only one approved request", (await BorrowRequest.countDocuments({ resource: res3._id, status: "approved" })) === 1);
    check("stale borrower rejected notification", (await Notification.countDocuments({ request: r2.data.request._id, type: "borrow_rejected", user: ali._id })) === 1);
    r = await api("POST", "/api/requests", alTok, { resourceId: res3._id.toString() });
    check("unavailable resource blocked for second borrower", r.status === 409, r.status);

    // Phase 4: archiving preserves history and hides from students
    const beforeHistory = await BorrowRequest.countDocuments({ resource: res2._id });
    r = await api("DELETE", `/api/admin/resources/${res2._id}`, admTok);
    check("admin archive 200", r.status === 200, r.status);
    const archived = await Resource.findById(res2._id);
    check("isArchived set", archived?.isArchived === true);
    check("archivedAt set", Boolean(archived?.archivedAt));
    check("borrowing history preserved", (await BorrowRequest.countDocuments({ resource: res2._id })) === beforeHistory && beforeHistory > 0);
    r = await api("GET", "/api/resources", bTok);
    check("archived hidden from explore", !r.data.resources.some((x) => x._id === res2._id.toString()));
    r = await api("POST", "/api/requests", bTok, { resourceId: res2._id.toString() });
    check("archived not borrowable", r.status === 404, r.status);
    r = await api("GET", "/api/admin/resources?availability=archived&q=Reject", admTok);
    check("admin archived filter works", r.status === 200 && r.data.resources.some((x) => x._id === res2._id.toString()));
    r = await api("GET", `/api/admin/students/${abdullah._id}`, admTok);
    check("admin student detail shows archived resource", r.status === 200 && r.data.resources.some((x) => x._id === res2._id.toString() && x.isArchived === true));
    r = await api("GET", "/api/admin/stats", admTok);
    check("admin stats counts archived", r.data.stats?.archivedResources === 1, r.data.stats?.archivedResources);

    // Phase 4: admin pagination, filters, error sanitization
    r = await api("GET", "/api/admin/students?limit=2&page=1", admTok);
    check("students paginated", r.status === 200 && r.data.totalItems === 3 && r.data.totalPages === 2 && r.data.items.length === 2 && r.data.currentPage === 1, `${r.status}/${r.data.totalItems}/${r.data.totalPages}/${r.data.items?.length}/${r.data.currentPage}`);
    r = await api("GET", "/api/admin/students?q=Bilal", admTok);
    check("students search preserved", r.status === 200 && r.data.totalItems === 1 && r.data.items[0]?.email === "bilal@test.local");
    r = await api("GET", "/api/admin/resources?limit=1&page=1", admTok);
    check("resources paginated", r.status === 200 && r.data.totalItems === 2 && r.data.totalPages === 2 && r.data.items.length === 1, `${r.status}/${r.data.totalItems}/${r.data.totalPages}/${r.data.items?.length}`);
    r = await api("GET", "/api/admin/borrowings?limit=1&page=1", admTok);
    check("borrowings paginated", r.status === 200 && r.data.totalItems >= 4 && r.data.items.length === 1);
    r = await api("GET", "/api/admin/reviews?limit=1&page=1", admTok);
    check("reviews paginated", r.status === 200 && r.data.totalItems >= 0 && r.data.items.length <= 1);
    r = await api("GET", "/api/reports/admin?limit=1&page=1", admTok);
    check("reports paginated", r.status === 200 && r.data.totalItems >= 0 && r.data.items.length <= 1);
    r = await api("GET", "/api/this-route-does-not-exist?secret=never-echo", bTok);
    check("404 does not echo URL", r.status === 404 && r.data.message === "Route not found", r.data.message);
    r = await api("GET", "/api/admin/analytics", admTok);
    check("analytics totals include all statuses", r.status === 200 && r.data.analytics.statusDistribution.reduce((sum, s) => sum + s.count, 0) === (await BorrowRequest.countDocuments({})));

    // Unarchive feature
    const Review = require("../src/models/Review");
    const ResourceReport = require("../src/models/ResourceReport");
    const review = await Review.create({ request: reqId, resource: res2._id, reviewer: bilal._id, reviewee: abdullah._id, rating: 5, comment: "Good item" });
    const report = await ResourceReport.create({ resource: res2._id, reporter: bilal._id, owner: abdullah._id, reason: "Other", description: "Test report" });
    const historyBefore = await BorrowRequest.countDocuments({ resource: res2._id });
    const notifBefore = await Notification.countDocuments({ user: bilal._id });

    r = await api("PATCH", `/api/admin/resources/${res2._id}/unarchive`, bTok);
    check("10. student cannot unarchive", r.status === 403, r.status);
    r = await api("PATCH", `/api/admin/resources/${res2._id}/unarchive`);
    check("10. unauthenticated cannot unarchive", r.status === 401, r.status);
    r = await api("PATCH", `/api/admin/resources/${resource._id}/unarchive`, admTok);
    check("9. already active resource cannot be unarchived", r.status === 409, r.status);
    r = await api("PATCH", "/api/admin/resources/not-an-id/unarchive", admTok);
    check("10. invalid resource ID rejected", r.status === 400, r.status);

    r = await api("PATCH", `/api/admin/resources/${res2._id}/unarchive`, admTok);
    check("1. admin can unarchive", r.status === 200, r.status);
    check("2. isArchived set to false", r.data.resource?.isArchived === false);
    check("2. archivedAt cleared", r.data.resource?.archivedAt === null);
    const restored = await Resource.findById(res2._id);
    check("2. resource ID and details preserved", String(restored._id) === String(res2._id) && restored.title === "Reject Item" && String(restored.owner) === String(abdullah._id));
    check("8. availability preserved", restored.availability === "available");

    r = await api("GET", "/api/admin/resources?availability=archived", admTok);
    check("3. disappears from archived resources", !r.data.resources.some((x) => x._id === res2._id.toString()));
    r = await api("GET", "/api/resources?category=Notes&q=Reject", bTok);
    check("4. appears in student explore with filters", r.data.resources.some((x) => x._id === res2._id.toString()));
    r = await api("POST", "/api/requests", bTok, { resourceId: res2._id.toString() });
    check("4. unarchived resource is borrowable", r.status === 201, r.status);
    check("5. borrowing history intact", (await BorrowRequest.countDocuments({ resource: res2._id })) === historyBefore + 1);
    check("6. review intact", Boolean(await Review.findById(review._id)));
    check("6. report intact", Boolean(await ResourceReport.findById(report._id)));
    check("7. notifications intact", (await Notification.countDocuments({ user: bilal._id })) >= notifBefore);

    res3.isArchived = true;
    await res3.save();
    r = await api("PATCH", `/api/admin/resources/${res3._id}/unarchive`, admTok);
    check("8. borrowed availability not changed on unarchive", r.status === 200 && r.data.resource?.availability === "borrowed" && r.data.resource?.isArchived === false, `${r.status}/${r.data.resource?.availability}`);

    // Admin report investigation and user contact
    const bcrypt = require("bcryptjs");
    abdullah.phone = "+92 300 1234567";
    abdullah.password = await bcrypt.hash("p", 4);
    await abdullah.save();
    const investigationResource = await Resource.create({ title: "Investigation Item", description: "d", category: "Books", condition: "Good", availability: "available", owner: abdullah._id });
    r = await api("POST", "/api/reports", bTok, { resourceId: investigationResource._id.toString(), reason: "Other", description: "Please clarify" });
    check("report creation 201", r.status === 201, r.status);
    const invReportId = r.data.report?._id;
    check("reported user is resource owner", String(r.data.report?.owner) === String(abdullah._id));
    check("reporter is submitting student", String(r.data.report?.reporter) === String(bilal._id));

    r = await api("GET", "/api/reports/admin?limit=10&page=1", admTok);
    const adminReport = r.data.reports.find((x) => x._id === invReportId);
    check("admin sees reported user full name", adminReport?.owner?.name === "Abdullah");
    check("admin sees registered email", adminReport?.owner?.email === "abdullah@test.local");
    check("admin sees registered mobile", adminReport?.owner?.phone === "+92 300 1234567");
    check("admin sees reported user ID", String(adminReport?.owner?._id) === String(abdullah._id));
    check("admin sees account status", adminReport?.owner?.isBlocked === false);
    check("admin sees reported resource details", adminReport?.resource?.title === "Investigation Item");
    check("reported by and reported user distinct", String(adminReport?.reporter?._id) === String(bilal._id) && String(adminReport?.owner?._id) === String(abdullah._id));
    const adminBody = JSON.stringify(r.data);
    check("no secrets in admin report response", !adminBody.includes("password") && !adminBody.includes("$2b$") && !adminBody.includes("tokenVersion"));

    r = await api("GET", "/api/reports/admin", bTok);
    check("student cannot view admin reports", r.status === 403, r.status);
    r = await api("GET", `/api/admin/students/${abdullah._id}`, bTok);
    check("student cannot view user investigation", r.status === 403, r.status);
    r = await api("GET", "/api/notifications", bTok);
    check("student endpoints omit private contact details", !JSON.stringify(r.data).includes("abdullah@test.local") && !JSON.stringify(r.data).includes("+92 300 1234567"));

    r = await api("GET", `/api/admin/students/${abdullah._id}`, admTok);
    check("investigation returns full profile", r.data.student?.phone === "+92 300 1234567" && r.data.student?.email === "abdullah@test.local");
    check("investigation returns previous listings", Array.isArray(r.data.resources) && r.data.resources.some((x) => x.title === "Investigation Item"));
    check("investigation returns borrowing history", Array.isArray(r.data.borrowings) && r.data.borrowings.length > 0);
    check("investigation returns previous reports against user", Array.isArray(r.data.reportsAgainst) && r.data.reportsAgainst.length > 0);

    r = await api("POST", `/api/reports/${invReportId}/contact`, bTok, { method: "email" });
    check("student cannot record contact", r.status === 403, r.status);
    r = await api("POST", `/api/reports/${invReportId}/contact`, admTok, { method: "phone", note: "Called for clarification" });
    check("admin records phone contact", r.status === 200 && r.data.report.contactLog.length === 1 && r.data.report.contactLog[0].method === "phone", r.status);
    abdullah.phone = "";
    await abdullah.save();
    r = await api("POST", `/api/reports/${report._id}/contact`, admTok, { method: "phone" });
    check("phone contact rejected when not provided", r.status === 400, r.status);
    abdullah.phone = "+92 300 1234567";
    await abdullah.save();

    r = await api("PATCH", `/api/reports/${invReportId}/status`, admTok, { status: "dismissed", resolutionNote: "No violation found" });
    check("admin dismisses report with note", r.status === 200 && r.data.report.status === "dismissed" && r.data.report.resolutionNote === "No violation found" && String(r.data.report.reviewedBy) === String(admin._id));
    check("dismiss does not auto-block user", (await User.findById(abdullah._id)).isBlocked === false);

    const hist = {
      resources: await Resource.countDocuments({ owner: abdullah._id }),
      requests: await BorrowRequest.countDocuments({ $or: [{ borrower: abdullah._id }, { owner: abdullah._id }] }),
      reports: await ResourceReport.countDocuments({ owner: abdullah._id }),
      notifications: await Notification.countDocuments({ user: abdullah._id })
    };
    const oldTokenVersion = abdullah.tokenVersion || 0;

    r = await api("PATCH", `/api/admin/students/${admin._id}/block`, admTok, { blocked: true });
    check("cannot block current or last active admin", r.status === 404 || r.status === 400, r.status);
    r = await api("PATCH", `/api/admin/students/${abdullah._id}/block`, bTok, { blocked: true });
    check("student cannot block users", r.status === 403, r.status);
    r = await api("PATCH", `/api/admin/students/${abdullah._id}/block`, admTok, { blocked: true, reason: "Repeated spam reports" });
    check("admin blocks user with reason", r.status === 200 && r.data.user.isBlocked === true && r.data.user.blockReason === "Repeated spam reports", r.status);
    check("block revokes sessions via tokenVersion", (await User.findById(abdullah._id)).tokenVersion === oldTokenVersion + 1);
    r = await api("GET", "/api/users/me", aTok);
    check("existing token rejected after block", r.status === 401, r.status);
    r = await api("POST", "/api/reports", aTok, { resourceId: investigationResource._id.toString(), reason: "Other", description: "blocked" });
    check("blocked user cannot perform protected actions", r.status === 401, r.status);
    r = await api("POST", "/api/users/login", undefined, { email: "abdullah@test.local", password: "p" });
    check("blocked user cannot log in", r.status === 403, r.status);
    check("resources preserved after block", (await Resource.countDocuments({ owner: abdullah._id })) === hist.resources);
    check("borrowing history preserved after block", (await BorrowRequest.countDocuments({ $or: [{ borrower: abdullah._id }, { owner: abdullah._id }] })) === hist.requests);
    check("reports preserved after block", (await ResourceReport.countDocuments({ owner: abdullah._id })) === hist.reports);
    check("notifications preserved after block", (await Notification.countDocuments({ user: abdullah._id })) === hist.notifications);

    r = await api("PATCH", `/api/admin/students/${abdullah._id}/block`, admTok, { blocked: true });
    check("duplicate block rejected", r.status === 409, r.status);
    r = await api("PATCH", `/api/admin/students/${abdullah._id}/block`, admTok, { blocked: false });
    check("admin unblocks user", r.status === 200 && r.data.user.isBlocked === false && r.data.user.blockedAt === null, r.status);
    r = await api("POST", "/api/users/login", undefined, { email: "abdullah@test.local", password: "p" });
    check("unblocked user can log in", r.status === 200 && Boolean(r.data.token), r.status);
    check("historical records preserved after unblock", (await Resource.countDocuments({ owner: abdullah._id })) === hist.resources && (await ResourceReport.countDocuments({ owner: abdullah._id })) === hist.reports);

    // Email verification and password reset (free SMTP flow)
    const verificationEmail = "verify@test.local";
    r = await api("POST", "/api/users/register", undefined, { name: "Verify User", email: verificationEmail, password: "secret123" });
    check("register unverified user 201 without token", r.status === 201 && !r.data.token, r.status);
    const verifyUser = await User.findOne({ email: verificationEmail });
    const extractToken = (message) => message?.text.match(/token=([a-f0-9]{64})/)?.[1];
    const verificationMail = sentEmails.find((m) => m.subject === "Verify your ResourceLoop email" && m.to === verificationEmail);
    const rawVerifyToken = extractToken(verificationMail);
    check("verification email sent with token", Boolean(rawVerifyToken), verificationMail?.subject);
    check("verification token stored hashed with expiry", verifyUser.verificationTokenHash === crypto.createHash("sha256").update(rawVerifyToken).digest("hex") && verifyUser.verificationExpiresAt > new Date());
    r = await api("POST", "/api/users/login", undefined, { email: verificationEmail, password: "secret123" });
    check("unverified user cannot log in", r.status === 403, r.status);
    r = await api("GET", `/api/users/verify-email?token=${rawVerifyToken}`);
    check("valid verification link verifies account", r.status === 200 && (await User.findById(verifyUser._id)).isVerified === true, r.status);
    check("verification token cleared after use", (await User.findById(verifyUser._id)).verificationTokenHash === null);
    r = await api("POST", "/api/users/login", undefined, { email: verificationEmail, password: "secret123" });
    check("verified user can log in", r.status === 200 && Boolean(r.data.token), r.status);
    r = await api("GET", `/api/users/verify-email?token=${rawVerifyToken}`);
    check("verification token cannot be reused", r.status === 400, r.status);
    await User.create({ name: "Expired User", email: "expired@test.local", password: "p", isVerified: false, verificationTokenHash: crypto.createHash("sha256").update("a".repeat(64)).digest("hex"), verificationExpiresAt: new Date(Date.now() - 1000) });
    r = await api("GET", `/api/users/verify-email?token=${"a".repeat(64)}`);
    check("expired verification token rejected", r.status === 400, r.status);

    const secondUser = await User.create({ name: "Resend User", email: "resend@test.local", password: await require("bcryptjs").hash("secret123", 4), isVerified: false });
    const beforeResend = sentEmails.length;
    r = await api("POST", "/api/users/resend-verification", undefined, { email: "resend@test.local" });
    check("resend verification returns generic 200", r.status === 200, r.status);
    const resendMail = sentEmails.slice(beforeResend).find((m) => m.subject === "Verify your ResourceLoop email" && m.to === "resend@test.local");
    const resendToken = extractToken(resendMail);
    check("resend sends fresh verification token", Boolean(resendToken) && resendToken !== rawVerifyToken, resendMail?.subject);
    r = await api("GET", `/api/users/verify-email?token=${resendToken}`);
    check("resend token verifies account", r.status === 200 && (await User.findById(secondUser._id)).isVerified === true, r.status);
    const beforeUnknown = sentEmails.length;
    r = await api("POST", "/api/users/resend-verification", undefined, { email: "unknown@test.local" });
    check("resend unknown email stays generic without sending", r.status === 200 && sentEmails.length === beforeUnknown, r.status);
    r = await api("POST", "/api/users/forgot-password", undefined, { email: "unknown@test.local" });
    check("forgot password unknown email stays generic without sending", r.status === 200 && sentEmails.length === beforeUnknown, r.status);

    const beforeForgot = sentEmails.length;
    r = await api("POST", "/api/users/forgot-password", undefined, { email: "resend@test.local" });
    check("forgot password returns generic 200", r.status === 200, r.status);
    const resetMail = sentEmails.slice(beforeForgot).find((m) => m.subject === "Reset your ResourceLoop password" && m.to === "resend@test.local");
    const resetToken = extractToken(resetMail);
    check("forgot password sends reset token", Boolean(resetToken), resetMail?.subject);
    check("reset token stored hashed with expiry", (await User.findById(secondUser._id)).passwordResetTokenHash === crypto.createHash("sha256").update(resetToken).digest("hex"));
    r = await api("POST", "/api/users/reset-password", undefined, { token: "invalid", password: "newsecret123" });
    check("invalid reset token rejected", r.status === 400, r.status);
    r = await api("POST", "/api/users/reset-password", undefined, { token: resetToken, password: "newsecret123" });
    check("valid reset token updates password", r.status === 200, r.status);
    r = await api("POST", "/api/users/login", undefined, { email: "resend@test.local", password: "newsecret123" });
    check("login with reset password works", r.status === 200 && Boolean(r.data.token), r.status);
    r = await api("POST", "/api/users/login", undefined, { email: "resend@test.local", password: "secret123" });
    check("old password rejected after reset", r.status === 401, r.status);
    r = await api("POST", "/api/users/reset-password", undefined, { token: resetToken, password: "again123" });
    check("reset token cannot be reused", r.status === 400, r.status);
    await User.findByIdAndUpdate(secondUser._id, { passwordResetTokenHash: crypto.createHash("sha256").update("b".repeat(64)).digest("hex"), passwordResetExpiresAt: new Date(Date.now() - 1000) });
    r = await api("POST", "/api/users/reset-password", undefined, { token: "b".repeat(64), password: "expired123" });
    check("expired reset token rejected", r.status === 400, r.status);
    check("legacy users remain verified", (await User.findById(admin._id)).isVerified === true && (await User.findById(bilal._id)).isVerified === true);

    // Admin/dashboard compatibility
    for (const [label, url, token] of [
      ["dashboard", "/api/dashboard", bTok],
      ["admin stats", "/api/admin/stats", admTok],
      ["admin analytics", "/api/admin/analytics", admTok],
      ["admin borrowings", "/api/admin/borrowings", admTok],
      ["admin resources", "/api/admin/resources", admTok],
      ["resources list", "/api/resources", bTok]
    ]) {
      r = await api("GET", url, token);
      check(`${label} 200`, r.status === 200, r.status);
    }

    // Admin role protection on handover endpoints
    r = await api("PATCH", `/api/requests/${r1.data.request._id}/confirm-received`, admTok);
    check("admin cannot confirm receipt for borrower", r.status === 403, r.status);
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
