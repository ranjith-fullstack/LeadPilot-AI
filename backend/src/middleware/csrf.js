const crypto = require("crypto");
const { authConfig } = require("../config/auth.config");

function csrfProtection(req, res, next) {
  if (!authConfig.csrfEnabled) return next();
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  // Webhooks are authenticated by signature, not by browser CSRF tokens.
  if (req.path.includes("/webhooks/") || (req.originalUrl && req.originalUrl.includes("/webhooks/"))) return next();
  // Only protect cookie-based flows; if no refresh cookie present and no csrf cookie, skip? We'll enforce if csrf cookie exists.
  const cookieToken = req.cookies && req.cookies.csrfToken;
  const headerToken = req.headers["x-csrf-token"];
  const cookieTokens = Array.isArray(cookieToken) ? cookieToken : [cookieToken].filter(Boolean);
  if (cookieTokens.length === 0) {
    return res.status(403).json({ success: false, message: "CSRF token missing", data: null, errors: null, timestamp: new Date().toISOString() });
  }
  if (!headerToken || !cookieTokens.includes(String(headerToken))) {
    return res.status(403).json({ success: false, message: "CSRF token invalid", data: null, errors: null, timestamp: new Date().toISOString() });
  }
  next();
}

module.exports = csrfProtection;
module.exports.issueCsrf = (res) => {
  const token = crypto.randomBytes(32).toString("hex");
  res.cookie("csrfToken", token, {
    httpOnly: false,
    secure: authConfig.cookieSecure,
    sameSite: authConfig.cookieSameSite,
    path: "/",
    maxAge: 24 * 60 * 60 * 1000,
  });
  return token;
};
