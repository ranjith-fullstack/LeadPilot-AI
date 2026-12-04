const rateLimit = require("express-rate-limit");

const testMode = process.env.NODE_ENV === "test";
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: testMode ? 1000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many requests, please try again later." },
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: testMode ? 1000 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many registration attempts." },
});

const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: testMode ? 1000 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many password reset requests." },
});

const discoveryLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: testMode ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many discovery requests, please try again shortly." },
});

const enrichmentLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: testMode ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many enrichment requests, please try again shortly." },
});

const verificationLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: testMode ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many verification requests, please try again shortly." },
});

const scoringLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: testMode ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many scoring requests, please try again shortly." },
});

module.exports = { authLimiter, registerLimiter, passwordResetLimiter, discoveryLimiter, enrichmentLimiter, verificationLimiter, scoringLimiter };
