const crypto = require("crypto");

const authConfig = {
  jwtSecret: process.env.JWT_SECRET || "dev-secret-change-me",
  jwtAccessExpires: process.env.JWT_ACCESS_EXPIRES || "15m",
  jwtRefreshExpires: process.env.JWT_REFRESH_EXPIRES || "7d",
  cookieSecure: process.env.COOKIE_SECURE === "true",
  cookieSameSite: process.env.COOKIE_SAME_SITE || "lax",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
  bcryptRounds: 12,
  accessTokenExpiresMs: 15 * 60 * 1000,
  refreshTokenExpiresMs: 7 * 24 * 60 * 60 * 1000,
  emailVerificationExpiresMs: 24 * 60 * 60 * 1000,
  passwordResetExpiresMs: 60 * 60 * 1000,
  csrfEnabled: process.env.CSRF_ENABLED !== "false",
};

function parseDuration(str) {
  const m = /^(\d+)([smhd])$/.exec(str.trim());
  if (!m) return 15 * 60 * 1000;
  const n = parseInt(m[1], 10);
  const unit = { s: 1000, m: 60000, h: 3600000, d: 86400000 }[m[2]];
  return n * unit;
}

authConfig.accessTokenExpiresMs = parseDuration(authConfig.jwtAccessExpires);
authConfig.refreshTokenExpiresMs = parseDuration(authConfig.jwtRefreshExpires);

module.exports = { authConfig };
