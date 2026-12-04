const jwt = require("jsonwebtoken");
const { authConfig } = require("../config/auth.config");
const prisma = require("../lib/prisma");
const { isSuperAdmin } = require("../services/platformAccess");

async function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ success: false, message: "Authentication required", data: null, errors: null, timestamp: new Date().toISOString() });
  }
  try {
    const payload = jwt.verify(token, authConfig.jwtSecret);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      return res.status(401).json({ success: false, message: "Authentication required", data: null, errors: null, timestamp: new Date().toISOString() });
    }
    if (user.status === "SUSPENDED") {
      return res.status(403).json({ success: false, message: "Account suspended", data: null, errors: [{ code: "ACCOUNT_SUSPENDED" }], timestamp: new Date().toISOString() });
    }
    req.user = user;
    req.userId = user.id;
    req.isSuperAdmin = isSuperAdmin(user);
    next();
  } catch (e) {
    return res.status(401).json({ success: false, message: "Invalid or expired token", data: null, errors: null, timestamp: new Date().toISOString() });
  }
}

module.exports = authenticate;
