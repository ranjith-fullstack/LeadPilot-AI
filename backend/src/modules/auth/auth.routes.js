const express = require("express");
const { authLimiter, registerLimiter, passwordResetLimiter } = require("../../middleware/rateLimiter");
const validateRequest = require("../../middleware/validateRequest");
const authenticate = require("../../middleware/authenticate");
const { registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema, verifyEmailSchema, resendVerificationSchema, mfaEnableSchema, mfaDisableSchema } = require("./auth.validation");
const ctrl = require("./auth.controller");

const router = express.Router();

router.get("/csrf", ctrl.csrfToken);
router.post("/register", registerLimiter, validateRequest(registerSchema), ctrl.register);
router.post("/login", authLimiter, validateRequest(loginSchema), ctrl.login);
router.post("/refresh", ctrl.refresh);
router.post("/logout", ctrl.logout);
router.post("/logout-all", authenticate, ctrl.logoutAll);
router.post("/forgot-password", passwordResetLimiter, validateRequest(forgotPasswordSchema), ctrl.forgotPassword);
router.post("/reset-password", validateRequest(resetPasswordSchema), ctrl.resetPassword);
router.post("/verify-email", validateRequest(verifyEmailSchema), ctrl.verifyEmail);
router.post("/resend-verification", passwordResetLimiter, validateRequest(resendVerificationSchema), ctrl.resendVerification);
router.get("/me", authenticate, ctrl.me);
router.get("/mfa/status", authenticate, ctrl.mfaStatus);
router.post("/mfa/setup", authenticate, ctrl.mfaSetup);
router.post("/mfa/enable", authenticate, validateRequest(mfaEnableSchema), ctrl.mfaEnable);
router.post("/mfa/disable", authenticate, validateRequest(mfaDisableSchema), ctrl.mfaDisable);
router.get("/sessions", authenticate, ctrl.sessions);
router.delete("/sessions/:sessionId", authenticate, ctrl.revokeSession);

// Dev-only
router.get("/dev/emails", ctrl.devEmails);

module.exports = router;
