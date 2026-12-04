/**
 * Audit helpers for platform and tenant activity. Audit writes must never
 * break the business operation they describe, so failures are swallowed.
 */

const prisma = require("../lib/prisma");

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordHash",
  "token",
  "tokenHash",
  "refreshToken",
  "accessToken",
  "secret",
  "mfaSecret",
  "authorization",
  "cookie",
]);

/** Recursively strip obvious secrets before persisting audit metadata. */
function sanitize(value, depth = 0) {
  if (value == null || depth > 6) return value;
  if (Array.isArray(value)) return value.map((entry) => sanitize(entry, depth + 1));
  if (typeof value !== "object") return value;
  const out = {};
  for (const [key, entry] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(key)) {
      out[key] = "[redacted]";
    } else {
      out[key] = sanitize(entry, depth + 1);
    }
  }
  return out;
}

function requestMeta(req) {
  if (!req) return { ipAddress: null, userAgent: null };
  return {
    ipAddress: req.ip || req.headers?.["x-forwarded-for"] || null,
    userAgent: req.headers?.["user-agent"] || null,
  };
}

async function platformAudit({
  actorUserId = null,
  action,
  resourceType,
  resourceId = null,
  organizationId = null,
  metadata = null,
  req = null,
}) {
  if (!action || !resourceType) return null;
  try {
    const { ipAddress, userAgent } = requestMeta(req);
    return await prisma.platformAuditLog.create({
      data: {
        actorUserId,
        action,
        resourceType,
        resourceId,
        organizationId,
        ipAddress,
        userAgent,
        metadata: metadata ? sanitize(metadata) : null,
      },
    });
  } catch {
    return null;
  }
}

async function orgAudit({
  organizationId,
  actorUserId = null,
  action,
  resourceType,
  resourceId = null,
  metadata = null,
}) {
  if (!organizationId || !action || !resourceType) return null;
  try {
    return await prisma.auditLog.create({
      data: {
        organizationId,
        actorUserId,
        action,
        resourceType,
        resourceId,
        metadata: metadata ? sanitize(metadata) : null,
      },
    });
  } catch {
    return null;
  }
}

async function recordLogin({ userId = null, email, success, reason = null, req = null }) {
  try {
    const { ipAddress, userAgent } = requestMeta(req);
    return await prisma.loginHistory.create({
      data: { userId, email, success, reason, ipAddress, userAgent },
    });
  } catch {
    return null;
  }
}

module.exports = {
  sanitize,
  requestMeta,
  platformAudit,
  orgAudit,
  recordLogin,
};
