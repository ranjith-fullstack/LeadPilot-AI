const prisma = require("../../lib/prisma");
const crypto = require("crypto");

const inboxRepository = {
  prisma,

  findMailboxAccount: (organizationId, id) =>
    prisma.mailboxAccount.findFirst({ where: { id, organizationId } }),

  listMailboxAccounts: (organizationId) =>
    prisma.mailboxAccount.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" } }),

  createMailboxAccount: (data) => prisma.mailboxAccount.create({ data }),
  updateMailboxAccount: (id, data) => prisma.mailboxAccount.update({ where: { id }, data }),
  deleteMailboxAccount: (id) => prisma.mailboxAccount.delete({ where: { id } }),

  findConversation: (organizationId, id) =>
    prisma.emailConversation.findFirst({
      where: { id, organizationId },
      include: {
        messages: { include: { attachments: true }, orderBy: { createdAt: "asc" } },
        participants: true,
        assignments: true,
        lead: true,
        campaign: true,
        mailboxAccount: true,
      },
    }),

  listConversations: ({ organizationId, status, assignedUserId, unread, leadId, campaignId, search, skip, take }) => {
    const where = { organizationId };
    if (status) where.status = status;
    if (assignedUserId) where.assignedUserId = assignedUserId;
    if (unread) where.unreadCount = { gt: 0 };
    if (leadId) where.leadId = leadId;
    if (campaignId) where.campaignId = campaignId;
    if (search) {
      where.OR = [
        { subject: { contains: search, mode: "insensitive" } },
        { messages: { some: { textBody: { contains: search, mode: "insensitive" } } } },
        { messages: { some: { sender: { contains: search, mode: "insensitive" } } } },
      ];
    }
    return prisma.emailConversation.findMany({ where, orderBy: { lastMessageAt: "desc" }, skip, take, include: { messages: { take: 1, orderBy: { createdAt: "desc" } }, lead: true } });
  },

  countConversations: ({ organizationId, status, assignedUserId, unread, leadId, campaignId, search }) => {
    const where = { organizationId };
    if (status) where.status = status;
    if (assignedUserId) where.assignedUserId = assignedUserId;
    if (unread) where.unreadCount = { gt: 0 };
    if (leadId) where.leadId = leadId;
    if (campaignId) where.campaignId = campaignId;
    if (search) {
      where.OR = [
        { subject: { contains: search, mode: "insensitive" } },
        { messages: { some: { textBody: { contains: search, mode: "insensitive" } } } },
      ];
    }
    return prisma.emailConversation.count({ where });
  },

  createConversation: (data) => prisma.emailConversation.create({ data }),
  updateConversation: (id, data) => prisma.emailConversation.update({ where: { id }, data }),

  findMessageByProvider: (mailboxAccountId, providerMessageId) =>
    prisma.emailMessage.findUnique({ where: { mailboxAccountId_providerMessageId: { mailboxAccountId, providerMessageId } } }),

  createMessage: (data) => prisma.emailMessage.create({ data }),

  createAttachment: (data) => prisma.emailAttachment.create({ data }),

  createSyncHistory: (data) => prisma.mailboxSyncHistory.create({ data }),
  updateSyncHistory: (id, data) => prisma.mailboxSyncHistory.update({ where: { id }, data }),

  createParticipant: (data) => prisma.conversationParticipant.create({ data }),

  createAssignment: (data) => prisma.conversationAssignment.create({ data }),

  findLeadByEmail: (organizationId, email) =>
    prisma.lead.findFirst({ where: { organizationId, email: { equals: email, mode: "insensitive" }, deletedAt: null } }),

  generateToken: () => crypto.randomBytes(24).toString("hex"),
};

module.exports = inboxRepository;
module.exports.prisma = prisma;
