/**
 * Platform-level (super admin) access.
 *
 * A user is a super admin when `User.isSuperAdmin` is true, or when their
 * email is listed in the `SUPER_ADMIN_EMAILS` environment variable. The env
 * bootstrap lets an operator create the first platform administrator without
 * a manual database edit; the flag is persisted on first successful login.
 */

function bootstrapEmails() {
  return String(process.env.SUPER_ADMIN_EMAILS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

function isBootstrapSuperAdmin(email) {
  if (!email) return false;
  return bootstrapEmails().includes(String(email).trim().toLowerCase());
}

function isSuperAdmin(user) {
  if (!user) return false;
  return Boolean(user.isSuperAdmin) || isBootstrapSuperAdmin(user.email);
}

/**
 * Persist the env bootstrap flag so subsequent requests do not depend on the
 * environment variable. Safe to call on every login; only writes once.
 */
async function syncSuperAdmin(prisma, user) {
  if (!user || user.isSuperAdmin || !isBootstrapSuperAdmin(user.email)) return user;
  try {
    return await prisma.user.update({
      where: { id: user.id },
      data: { isSuperAdmin: true },
    });
  } catch {
    return user;
  }
}

module.exports = {
  bootstrapEmails,
  isBootstrapSuperAdmin,
  isSuperAdmin,
  syncSuperAdmin,
};
