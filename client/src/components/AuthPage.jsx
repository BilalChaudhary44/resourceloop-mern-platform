import { useState } from "react";
import {
  forgotPassword,
  loginUser,
  registerUser,
  resendVerification,
  resetPassword,
  setToken,
  verifyEmail
} from "../services/api";
import { parseAuthLink } from "../utils/authLink";
import GoogleSignInButton from "./GoogleSignInButton";

const clearUrl = () => window.history.replaceState({}, "", window.location.pathname);

const AuthPage = ({ onAuthenticated, onAuthLinkComplete, notify, backendStatus }) => {
  const [initial] = useState(() => parseAuthLink(window.location.search));
  const [mode, setMode] = useState(initial.mode);
  const [token, setUrlToken] = useState(initial.token);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [verificationEmail, setVerificationEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setForm({ name: "", email: "", password: "" });
    setUrlToken("");
    clearUrl();
    onAuthLinkComplete();
  };

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);

    try {
      if (mode === "login") {
        const data = await loginUser({ email: form.email, password: form.password });
        setToken(data.token);
        onAuthenticated(data.user);
        notify("success", data.message);
      } else if (mode === "register") {
        const data = await registerUser(form);
        setVerificationEmail(form.email.trim());
        setForm({ name: "", email: "", password: "" });
        setMode("awaiting-verification");
        notify("success", data.message);
      } else if (mode === "forgot") {
        const data = await forgotPassword({ email: form.email });
        switchMode("login");
        notify("success", data.message);
      } else if (mode === "reset") {
        const data = await resetPassword({ token, password: form.password });
        clearUrl();
        onAuthLinkComplete();
        setUrlToken("");
        setForm({ name: "", email: "", password: "" });
        setMode("reset-success");
        notify("success", data.message);
      } else if (mode === "verify-email") {
        const data = await verifyEmail(token);
        switchMode("login");
        notify("success", data.message);
      }
    } catch (error) {
      notify("error", error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    try {
      const data = await resendVerification({ email: verificationEmail });
      notify("success", data.message);
    } catch (error) {
      notify("error", error.message);
    } finally {
      setResending(false);
    }
  };

  const headings = {
    login: ["Welcome back", "Pick up right where you left off — your campus resources are waiting."],
    register: ["Join your campus circle", "Create a free student account to share and borrow resources."],
    "awaiting-verification": ["One quick check", "We sent a verification link to your inbox. Open it to activate your account."],
    "verify-email": ["Almost there", "Confirming your email so you can start exploring."],
    forgot: ["Forgot your password?", "No worries — enter your email and we'll send a secure reset link."],
    reset: ["Set a new password", "Choose something strong and memorable to keep your account safe."],
    "reset-success": ["All set", "Your password has been updated. Sign in with your new credentials."]
  };

  const [title, subtitle] = headings[mode] || headings.login;

  return (
    <div className="auth-page">
      <div className="auth-layout">
        <aside className="auth-hero">
          <div className="auth-hero-content">
            <span className="auth-hero-badge">Your campus, one shared shelf</span>
            <h2>Share what you know.<br />Borrow what you need.</h2>
            <p>Textbooks, handwritten notes, past papers and study gear — passed between students on your campus, with trust built in.</p>
            <ul className="auth-hero-list">
              <li>Find real resources from real classmates</li>
              <li>Request, borrow and return with zero hassle</li>
              <li>Rate each exchange to keep the circle reliable</li>
            </ul>
          </div>
          <p className="auth-hero-footer">Built for COMSATS University Sahiwal · Free for students</p>
        </aside>
        <div className={`auth-card ${mode === "login" ? "auth-card-login" : ""}`}>
        <div className="brand auth-brand">
          <div className="brand-icon">R</div>
          <div>
            <h2>ResourceLoop</h2>
            <span className="auth-eyebrow">STUDENT PORTAL</span>
          </div>
        </div>
        <h1>{title}</h1>
        <p className="auth-subtitle">{subtitle}</p>

        {(mode === "login" || mode === "register") && (
          <div className="auth-tabs">
            <button
              type="button"
              className={mode === "login" ? "active" : ""}
              onClick={() => switchMode("login")}
            >
              Login
            </button>
            <button
              type="button"
              className={mode === "register" ? "active" : ""}
              onClick={() => switchMode("register")}
            >
              Register
            </button>
          </div>
        )}

        {(mode === "awaiting-verification" || mode === "reset-success") ? (
          <div className="form">
            {mode === "awaiting-verification" ? (
              <>
                <p className="auth-subtitle">{verificationEmail}</p>
                <button type="button" className="primary-button form-submit" onClick={handleResend} disabled={resending}>
                  {resending ? "Sending..." : "Resend verification email"}
                </button>
              </>
            ) : (
              <p className="auth-subtitle">You can now sign in with your new password.</p>
            )}
            <button type="button" className="secondary-button form-submit" onClick={() => switchMode("login")}>
              Continue to login
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={`form ${mode === "login" ? "auth-form-centered" : ""}`}>
            {mode === "register" && (
              <label className="field">
                <span>Full Name</span>
                <input
                  type="text"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Your name"
                  required
                  maxLength={80}
                />
              </label>
            )}

            {(mode === "login" || mode === "register" || mode === "forgot") && (
              <label className="field">
                <span>Email</span>
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="you@university.edu"
                  autoComplete="email"
                  required
                />
              </label>
            )}

            {(mode === "login" || mode === "register" || mode === "reset") && (
              <label className="field">
                <span>Password</span>
                <input
                  type="password"
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder={mode === "register" || mode === "reset" ? "At least 6 characters" : "Your password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  minLength={mode === "register" || mode === "reset" ? 6 : undefined}
                />
              </label>
            )}

            {(mode === "login" || mode === "register" || mode === "verify-email" || mode === "forgot" || mode === "reset") && (
              <button type="submit" className="primary-button form-submit" disabled={submitting || ((mode === "verify-email" || mode === "reset") && !token)}>
                {submitting
                  ? "Please wait..."
                  : mode === "login"
                  ? "Sign in"
                  : mode === "register"
                  ? "Register"
                  : mode === "verify-email"
                  ? "Verify Email"
                  : mode === "forgot"
                  ? "Send Reset Link"
                  : "Reset Password"}
              </button>
            )}

            {(mode === "forgot" || mode === "reset" || mode === "verify-email") && (
              <button type="button" className="secondary-button form-submit" onClick={() => switchMode("login")}>
                Back to login
              </button>
            )}

            {mode === "login" && (
              <button type="button" className="auth-link-button" onClick={() => switchMode("forgot")}>
                Forgot your password?
              </button>
            )}
          </form>
        )}

        {(mode === "login" || mode === "register") && (
          <div className="auth-google-section">
            <div className="auth-divider"><span>or</span></div>
            <GoogleSignInButton onAuthenticated={onAuthenticated} notify={notify} />
          </div>
        )}

        <p className="backend-note">
          Backend: <span className={backendStatus === "Backend Disconnected" ? "text-error" : "text-success"}>{backendStatus}</span>
        </p>
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
