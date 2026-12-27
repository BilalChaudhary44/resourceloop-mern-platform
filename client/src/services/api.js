export const API_BASE_URL = import.meta.env.VITE_API_URL;

export const TOKEN_KEY = "resourceloop_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

const request = async (path, options = {}) => {
  const token = getToken();
  const headers = { ...(options.headers || {}) };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers
  });

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("Could not reach the server");
  }

  if (!response.ok) {
    throw new Error(data.message || "Request failed");
  }

  return data;
};

const buildQuery = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.append(key, value);
  });
  const str = query.toString();
  return str ? `?${str}` : "";
};

export const checkBackend = async () => {
  const data = await request("/");
  return data;
};

export const registerUser = (body) =>
  request("/api/users/register", { method: "POST", body: JSON.stringify(body) });

export const loginUser = (body) =>
  request("/api/users/login", { method: "POST", body: JSON.stringify(body) });

export const googleAuth = (body) =>
  request("/api/users/google-auth", { method: "POST", body: JSON.stringify(body) });

export const verifyEmail = (token) =>
  request(`/api/users/verify-email?token=${encodeURIComponent(token)}`);

export const resendVerification = (body) =>
  request("/api/users/resend-verification", { method: "POST", body: JSON.stringify(body) });

export const forgotPassword = (body) =>
  request("/api/users/forgot-password", { method: "POST", body: JSON.stringify(body) });

export const resetPassword = (body) =>
  request("/api/users/reset-password", { method: "POST", body: JSON.stringify(body) });

export const getMe = () => request("/api/users/me");

export const logoutUser = () => request("/api/users/logout", { method: "POST" });

export const getDashboard = () => request("/api/dashboard");

export const getResources = (params) => request(`/api/resources${buildQuery(params)}`);
export const getMyResources = () => request("/api/resources/mine");
export const getResourceById = (id) => request(`/api/resources/${id}`);
export const createResource = (body) =>
  request("/api/resources", { method: "POST", body: JSON.stringify(body) });
export const updateResource = (id, body) =>
  request(`/api/resources/${id}`, { method: "PUT", body: JSON.stringify(body) });
export const deleteResource = (id) =>
  request(`/api/resources/${id}`, { method: "DELETE" });

export const createBorrowRequest = (body) =>
  request("/api/requests", { method: "POST", body: JSON.stringify(body) });
export const getIncomingRequests = (status) =>
  request(`/api/requests/incoming${buildQuery({ status })}`);
export const getOutgoingRequests = (status) =>
  request(`/api/requests/outgoing${buildQuery({ status })}`);
export const getMyBorrowings = () => request("/api/requests/borrowings");
export const getCompletedBorrowings = () => request("/api/requests/completed");
export const acceptRequest = (id) => request(`/api/requests/${id}/accept`, { method: "PATCH" });
export const rejectRequest = (id) => request(`/api/requests/${id}/reject`, { method: "PATCH" });
export const confirmReceived = (id) => request(`/api/requests/${id}/confirm-received`, { method: "PATCH" });
export const requestReturn = (id) => request(`/api/requests/${id}/request-return`, { method: "PATCH" });
export const confirmReturn = (id) => request(`/api/requests/${id}/confirm-return`, { method: "PATCH" });

export const getReviews = () => request("/api/reviews");
export const createReview = (body) =>
  request("/api/reviews", { method: "POST", body: JSON.stringify(body) });

export const getAdminStats = () => request("/api/admin/stats");
export const getAdminAnalytics = () => request("/api/admin/analytics");
export const getAdminStudents = (params) => request(`/api/admin/students${buildQuery(params)}`);
export const getAdminStudent = (id) => request(`/api/admin/students/${id}`);
export const setStudentBlock = (id, body) =>
  request(`/api/admin/students/${id}/block`, { method: "PATCH", body: JSON.stringify(body) });
export const getAdminResources = (params) => request(`/api/admin/resources${buildQuery(params)}`);
export const deleteAdminResource = (id) =>
  request(`/api/admin/resources/${id}`, { method: "DELETE" });
export const unarchiveAdminResource = (id) =>
  request(`/api/admin/resources/${id}/unarchive`, { method: "PATCH" });
export const getAdminBorrowings = (params) =>
  request(`/api/admin/borrowings${buildQuery(params)}`);
export const getAdminReviews = (params) => request(`/api/admin/reviews${buildQuery(params)}`);
export const deleteAdminReview = (id) =>
  request(`/api/admin/reviews/${id}`, { method: "DELETE" });

export const getProfile = () => request("/api/users/profile");
export const updateProfile = (body) =>
  request("/api/users/profile", { method: "PUT", body: JSON.stringify(body) });
export const changePassword = (body) =>
  request("/api/users/password", { method: "PUT", body: JSON.stringify(body) });

export const getNotifications = () => request("/api/notifications");
export const getUnreadNotificationCount = () => request("/api/notifications/unread-count");
export const markNotificationRead = (id) =>
  request(`/api/notifications/${id}/read`, { method: "PATCH" });
export const markAllNotificationsRead = () =>
  request("/api/notifications/read-all", { method: "PATCH" });
export const deleteNotification = (id) =>
  request(`/api/notifications/${id}`, { method: "DELETE" });

export const createReport = (body) =>
  request("/api/reports", { method: "POST", body: JSON.stringify(body) });
export const getMyReports = () => request("/api/reports/mine");
export const getAdminReports = (params) =>
  request(`/api/reports/admin${buildQuery(params)}`);
export const updateReportStatus = (id, body) =>
  request(`/api/reports/${id}/status`, { method: "PATCH", body: JSON.stringify(body) });
export const recordReportContact = (id, body) =>
  request(`/api/reports/${id}/contact`, { method: "POST", body: JSON.stringify(body) });
