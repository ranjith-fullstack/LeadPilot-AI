const prisma = require("../../lib/prisma");

const authRepository = {
  findUserByEmail: (email) => prisma.user.findUnique({ where: { email } }),
  findUserById: (id) => prisma.user.findUnique({ where: { id } }),
  createUser: (data) => prisma.user.create({ data }),
  updateUser: (id, data) => prisma.user.update({ where: { id }, data }),

  createSession: (data) => prisma.session.create({ data }),
  findSessionByHash: (hash) => prisma.session.findFirst({ where: { refreshTokenHash: hash } }),
  revokeSession: (id) => prisma.session.update({ where: { id }, data: { revokedAt: new Date() } }),
  revokeAllSessions: (userId) => prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  updateSession: (id, data) => prisma.session.update({ where: { id }, data }),
  listActiveSessions: (userId) => prisma.session.findMany({ where: { userId, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } }),

  createPasswordResetToken: (data) => prisma.passwordResetToken.create({ data }),
  findPasswordResetTokenByHash: (hash) => prisma.passwordResetToken.findFirst({ where: { tokenHash: hash } }),
  markPasswordResetTokenUsed: (id) => prisma.passwordResetToken.update({ where: { id }, data: { usedAt: new Date() } }),

  createEmailVerificationToken: (data) => prisma.emailVerificationToken.create({ data }),
  findEmailVerificationTokenByHash: (hash) => prisma.emailVerificationToken.findFirst({ where: { tokenHash: hash } }),
  markEmailVerificationTokenUsed: (id) => prisma.emailVerificationToken.update({ where: { id }, data: { usedAt: new Date() } }),
};

module.exports = authRepository;
module.exports.prisma = prisma;
