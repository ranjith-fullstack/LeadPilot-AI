function requireVerifiedEmail(req, res, next) {
  if (!req.user || !req.user.emailVerifiedAt) {
    return res.status(403).json({ success: false, message: "Email verification required", data: null, errors: null, timestamp: new Date().toISOString() });
  }
  next();
}

module.exports = requireVerifiedEmail;
