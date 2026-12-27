const { OAuth2Client } = require("google-auth-library");
const { isValidEmail } = require("./validation");

const oauthClient = new OAuth2Client();

const verifyGoogleIdToken = async (idToken) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    const error = new Error("Google Sign-In is not configured");
    error.status = 503;
    throw error;
  }

  const login = await oauthClient.verifyIdToken({
    idToken,
    audience: clientId
  });

  const payload = login.getPayload();
  if (!payload || typeof payload.sub !== "string" || !payload.sub.trim()) {
    const error = new Error("Invalid Google identity");
    error.status = 401;
    throw error;
  }

  if (payload.email_verified !== true && payload.email_verified !== "true") {
    const error = new Error("Google email is not verified");
    error.status = 401;
    throw error;
  }

  if (!isValidEmail(payload.email)) {
    const error = new Error("Google account has no valid verified email");
    error.status = 401;
    throw error;
  }

  return {
    googleId: payload.sub.trim(),
    email: payload.email.trim().toLowerCase(),
    name: typeof payload.name === "string" ? payload.name.trim() : ""
  };
};

module.exports = { verifyGoogleIdToken };
