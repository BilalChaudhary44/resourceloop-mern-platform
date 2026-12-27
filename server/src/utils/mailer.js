const nodemailer = require("nodemailer");

const isConfigured = () => Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);

const getTransporter = () =>
  nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });

const sendMail = async ({ to, subject, text, html }) => {
  if (!isConfigured()) {
    console.warn("SMTP is not configured; email was not sent");
    return { skipped: true };
  }

  await getTransporter().sendMail({
    from: process.env.SMTP_USER,
    to,
    subject,
    text,
    html
  });

  return { skipped: false };
};

const clientUrl = () => process.env.CLIENT_URL || "http://localhost:5173";

const sendVerificationEmail = (to, token) => {
  const link = `${clientUrl()}/?mode=verify-email&token=${encodeURIComponent(token)}`;
  return module.exports.sendMail({
    to,
    subject: "Verify your ResourceLoop email",
    text: `Verify your email by opening this link: ${link}\nThis link expires in 24 hours.`,
    html: `<p>Verify your ResourceLoop email by clicking <a href="${link}">this link</a>.</p><p>This link expires in 24 hours.</p>`
  });
};

const sendPasswordResetEmail = (to, token) => {
  const link = `${clientUrl()}/?mode=reset-password&token=${encodeURIComponent(token)}`;
  return module.exports.sendMail({
    to,
    subject: "Reset your ResourceLoop password",
    text: `Reset your password by opening this link: ${link}\nThis link expires in 1 hour.`,
    html: `<p>Reset your ResourceLoop password by clicking <a href="${link}">this link</a>.</p><p>This link expires in 1 hour.</p>`
  });
};

module.exports = {
  sendMail,
  sendVerificationEmail,
  sendPasswordResetEmail
};
