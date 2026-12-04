const repo = require("./inbox.repository");
const prisma = require("../../lib/prisma");
const { createMailboxProvider } = require("./providers/mailboxProvider");
const nodemailer = require("nodemailer");

function inboxError(message, status = 400, code = null) {
  return Object.assign(new Error(message), { status, code });
}

function sanitizeHtml(value) {
  if (!value) return "";
  return String(value)
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/on\w+="[^"]*"/gi, "")
    .replace(/on\w+='[^']*'/gi, "");
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function maskSecret(value) {
  if (!value) return null;
  if (value.length <= 4) return "****";
  return `${value.slice(0, 2)}****${value.slice(-2)}`;
}

async function createMailboxAccount({ organizationId, actorId, data }) {
  const account = await repo.createMailboxAccount({
    organizationId,
    ownerId: actorId,
    name: String(data.name || "").trim() || "Mailbox",
    emailAddress: normalizeEmail(data.emailAddress),
    imapHost: data.imapHost ? String(data.imapHost).trim() : null,
    imapPort: Number.isInteger(data.imapPort) ? data.imapPort : null,
    imapSecure: data.imapSecure !== false,
    smtpHost: data.smtpHost ? String(data.smtpHost).trim() : null,
    smtpPort: Number.isInteger(data.smtpPort) ? data.smtpPort : null,
    smtpSecure: data.smtpSecure !== false,
    username: data.username ? String(data.username).trim() : null,
    secret: data.secret ? String(data.secret) : null,
    settings: data.settings || null,
    isActive: data.isActive !== false,
  });
  return maskAccount(account);
}

function maskAccount(account) {
  if (!account) return null;
  const { secret, ...rest } = account;
  return { ...rest, secret: secret ? maskSecret(secret) : null, hasSecret: Boolean(secret) };
}

async function listMailboxAccounts(organizationId) {
  const accounts = await repo.listMailboxAccounts(organizationId);
  return accounts.map(maskAccount);
}

async function testMailboxAccount({ organizationId, id }) {
  const account = await repo.findMailboxAccount(organizationId, id);
  if (!account) throw inboxError("Mailbox account not found", 404, "MAILBOX_NOT_FOUND");
  const provider = createMailboxProvider(account);
  return provider.testConnection();
}

async function syncMailbox({ organizationId, id }) {
  const account = await repo.findMailboxAccount(organizationId, id);
  if (!account) throw inboxError("Mailbox account not found", 404, "MAILBOX_NOT_FOUND");

  const history = await repo.createSyncHistory({
    organizationId,
    mailboxAccountId: id,
    status: "RUNNING",
    startedAt: new Date(),
  });

  const provider = createMailboxProvider(account);
  let messagesFound = 0;
  let messagesAdded = 0;

  try {
    const result = await provider.sync({ cursor: account.syncCursor });
    const messages = result.messages || [];
    messagesFound = messages.length;

    for (const message of messages) {
      const existing = await repo.findMessageByProvider(id, message.providerMessageId);
      if (existing) continue;

      const lead = await repo.findLeadByEmail(organizationId, message.sender);
      let conversation = null;
      if (message.threadId) {
        conversation = await prisma.emailConversation.findFirst({ where: { organizationId, threadId: message.threadId } });
      }
      if (!conversation) {
        conversation = await repo.createConversation({
          organizationId,
          mailboxAccountId: id,
          leadId: lead ? lead.id : null,
          subject: message.subject || "(no subject)",
          threadId: message.threadId || null,
          status: "OPEN",
          priority: "NORMAL",
          unreadCount: 1,
          lastMessageAt: message.receivedAt ? new Date(message.receivedAt) : new Date(),
        });
        await repo.createParticipant({ organizationId, conversationId: conversation.id, email: message.sender, role: "FROM", leadId: lead ? lead.id : null });
        for (const recipient of message.recipients || []) {
          await repo.createParticipant({ organizationId, conversationId: conversation.id, email: recipient, role: "TO" });
        }
      } else {
        await repo.updateConversation(conversation.id, {
          unreadCount: { increment: 1 },
          lastMessageAt: message.receivedAt ? new Date(message.receivedAt) : new Date(),
        });
      }

      await repo.createMessage({
        organizationId,
        conversationId: conversation.id,
        mailboxAccountId: id,
        providerMessageId: message.providerMessageId,
        threadId: message.threadId || null,
        direction: "INBOUND",
        status: "RECEIVED",
        sender: message.sender,
        recipients: message.recipients || [],
        subject: message.subject || "(no subject)",
        textBody: message.textBody || null,
        htmlBody: sanitizeHtml(message.htmlBody),
        isRead: false,
        receivedAt: message.receivedAt ? new Date(message.receivedAt) : new Date(),
      });
      messagesAdded += 1;
    }

    await repo.updateMailboxAccount(id, { lastSyncedAt: new Date(), syncCursor: result.nextCursor || account.syncCursor });
    await repo.updateSyncHistory(history.id, {
      status: "COMPLETED",
      completedAt: new Date(),
      messagesFound,
      messagesAdded,
      cursor: result.nextCursor || account.syncCursor,
    });

    return { messagesFound, messagesAdded, cursor: result.nextCursor || account.syncCursor };
  } catch (error) {
    await repo.updateSyncHistory(history.id, { status: "FAILED", completedAt: new Date(), error: error.message });
    throw inboxError(`Mailbox sync failed: ${error.message}`, 502, "SYNC_FAILED");
  }
}

async function listConversations({ organizationId, filters }) {
  const skip = ((filters.page || 1) - 1) * (filters.limit || 25);
  const [items, total] = await Promise.all([
    repo.listConversations({ organizationId, status: filters.status, assignedUserId: filters.assignedUserId, unread: filters.unread, leadId: filters.leadId, campaignId: filters.campaignId, search: filters.search, skip, take: filters.limit || 25 }),
    repo.countConversations({ organizationId, status: filters.status, assignedUserId: filters.assignedUserId, unread: filters.unread, leadId: filters.leadId, campaignId: filters.campaignId, search: filters.search }),
  ]);
  return { items, pagination: { page: filters.page || 1, limit: filters.limit || 25, total, totalPages: Math.ceil(total / (filters.limit || 25)) } };
}

async function getConversation({ organizationId, id }) {
  const conversation = await repo.findConversation(organizationId, id);
  if (!conversation) throw inboxError("Conversation not found", 404, "CONVERSATION_NOT_FOUND");
  return conversation;
}

async function updateConversation({ organizationId, id, data }) {
  const conversation = await getConversation({ organizationId, id });
  const updated = await repo.updateConversation(id, {
    subject: data.subject !== undefined ? data.subject : conversation.subject,
    status: data.status || conversation.status,
    priority: data.priority || conversation.priority,
    labels: data.labels || conversation.labels,
    assignedUserId: data.assignedUserId !== undefined ? data.assignedUserId : conversation.assignedUserId,
    leadId: data.leadId !== undefined ? data.leadId : conversation.leadId,
    campaignId: data.campaignId !== undefined ? data.campaignId : conversation.campaignId,
  });
  if (data.assignedUserId && data.assignedUserId !== conversation.assignedUserId) {
    await repo.createAssignment({ organizationId, conversationId: id, assignedUserId: data.assignedUserId, assignedById: data.actorId || null });
  }
  return repo.findConversation(organizationId, updated.id);
}

async function markRead({ organizationId, id }) {
  const conversation = await getConversation({ organizationId, id });
  await prisma.emailMessage.updateMany({ where: { conversationId: id, isRead: false }, data: { isRead: true, readAt: new Date() } });
  await repo.updateConversation(id, { unreadCount: 0 });
  return repo.findConversation(organizationId, id);
}

async function archiveConversation({ organizationId, id }) {
  const updated = await repo.updateConversation(id, { status: "ARCHIVED" });
  return repo.findConversation(organizationId, updated.id);
}

async function assignConversation({ organizationId, id, assignedUserId, actorId }) {
  return updateConversation({ organizationId, id, data: { assignedUserId, actorId } });
}

async function sendReply({ organizationId, conversationId, actorId, data }) {
  const conversation = await getConversation({ organizationId, conversationId });
  const account = conversation.mailboxAccount;
  if (!account || !account.smtpHost) throw inboxError("Mailbox SMTP is not configured", 400, "SMTP_NOT_CONFIGURED");

  const transporter = nodemailer.createTransport({
    host: account.smtpHost,
    port: account.smtpPort || 587,
    secure: account.smtpSecure !== false,
    auth: account.username ? { user: account.username, pass: account.secret } : undefined,
  });

  const to = data.to || conversation.messages[0]?.sender;
  const subject = data.subject || (conversation.subject.startsWith("Re:") ? conversation.subject : `Re: ${conversation.subject}`);
  const text = data.textBody || "";
  const html = sanitizeHtml(data.htmlBody || "");

  let info;
  try {
    info = await transporter.sendMail({ from: account.emailAddress, to, cc: data.cc, bcc: data.bcc, subject, text, html });
  } catch (error) {
    throw inboxError(`Failed to send reply: ${error.message}`, 502, "SEND_FAILED");
  }

  const message = await repo.createMessage({
    organizationId,
    conversationId,
    mailboxAccountId: account.id,
    providerMessageId: info.messageId,
    threadId: conversation.threadId,
    direction: "OUTBOUND",
    status: "SENT",
    sender: account.emailAddress,
    recipients: Array.isArray(to) ? to : [to],
    cc: data.cc || [],
    bcc: data.bcc || [],
    subject,
    textBody: text,
    htmlBody: html,
    isRead: true,
    sentAt: new Date(),
  });

  await repo.updateConversation(conversationId, { lastMessageAt: new Date(), unreadCount: conversation.unreadCount });

  await prisma.emailDeliveryEvent.create({
    data: { organizationId, jobId: null, eventType: "SENT", payload: { inbox: true, messageId: message.id } },
  }).catch(() => null);

  return message;
}

async function forwardMessage({ organizationId, conversationId, actorId, data }) {
  const conversation = await getConversation({ organizationId, conversationId });
  const latest = conversation.messages[conversation.messages.length - 1];
  const forwardedBody = `Forwarded message:\n\n${latest ? latest.textBody || "" : ""}`;
  return sendReply({
    organizationId,
    conversationId,
    actorId,
    data: {
      to: data.to,
      subject: data.subject || `Fwd: ${conversation.subject}`,
      textBody: `${data.textBody || ""}\n\n${forwardedBody}`,
      htmlBody: data.htmlBody || null,
      cc: data.cc,
      bcc: data.bcc,
    },
  });
}

async function searchConversations({ organizationId, query }) {
  return listConversations({ organizationId, filters: { search: query, limit: 50, page: 1 } });
}

module.exports = {
  createMailboxAccount,
  listMailboxAccounts,
  testMailboxAccount,
  syncMailbox,
  listConversations,
  getConversation,
  updateConversation,
  markRead,
  archiveConversation,
  assignConversation,
  sendReply,
  forwardMessage,
  searchConversations,
};
