const jwt = require("jsonwebtoken");
const { authConfig } = require("../config/auth.config");
const prisma = require("../lib/prisma");

async function customerAuthenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ success: false, message: "Authentication required", data: null, errors: null, timestamp: new Date().toISOString() });
  try {
    const payload = jwt.verify(token, authConfig.jwtSecret);
    if (payload.type !== "customer_portal") {
      return res.status(401).json({ success: false, message: "Invalid portal token", data: null, errors: null, timestamp: new Date().toISOString() });
    }
    const account = await prisma.customerAccount.findUnique({ where: { id: payload.sub }, include: { organization: { select: { id: true, name: true } } } });
    if (!account || account.organizationId !== payload.orgId) {
      return res.status(401).json({ success: false, message: "Authentication required", data: null, errors: null, timestamp: new Date().toISOString() });
    }
    if (account.status !== "ACTIVE") {
      return res.status(403).json({ success: false, message: "Account disabled", data: null, errors: null, timestamp: new Date().toISOString() });
    }
    req.customer = account;
    req.customerAccountId = account.id;
    req.organizationId = account.organizationId;
    next();
  } catch {
    return res.status(401).json({ success: false, message: "Invalid or expired token", data: null, errors: null, timestamp: new Date().toISOString() });
  }
}

module.exports = customerAuthenticate;
