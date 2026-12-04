class BaseMailboxProvider {
  constructor(account) {
    this.account = account;
  }
  async testConnection() {
    return { success: true, message: "Connection available." };
  }
  async sync({ cursor } = {}) {
    return { messages: [], nextCursor: cursor || null };
  }
}

class LocalMailboxProvider extends BaseMailboxProvider {
  async testConnection() {
    return { success: true, message: "Local simulation mailbox is available." };
  }
  async sync() {
    const now = new Date();
    return {
      messages: [
        {
          providerMessageId: `local-${now.getTime()}`,
          threadId: `thread-${now.getTime()}`,
          direction: "INBOUND",
          sender: "customer@example.com",
          recipients: ["inbox@example.com"],
          subject: "Question about your services",
          textBody: "Hello, I would like to learn more about your website services.",
          htmlBody: "<p>Hello, I would like to learn more about your website services.</p>",
          receivedAt: now.toISOString(),
        },
      ],
      nextCursor: now.toISOString(),
    };
  }
}

class ImapMailboxProvider extends BaseMailboxProvider {
  async testConnection() {
    try {
      const { ImapFlow } = require("imapflow");
      const client = new ImapFlow({
        host: this.account.imapHost,
        port: this.account.imapPort || 993,
        secure: this.account.imapSecure !== false,
        auth: { user: this.account.username, pass: this.account.secret },
      });
      await client.connect();
      await client.logout();
      return { success: true, message: "IMAP connection verified." };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  async sync({ cursor } = {}) {
    const { ImapFlow } = require("imapflow");
    const client = new ImapFlow({
      host: this.account.imapHost,
      port: this.account.imapPort || 993,
      secure: this.account.imapSecure !== false,
      auth: { user: this.account.username, pass: this.account.secret },
    });
    await client.connect();
    const messages = [];
    const lock = await client.getMailboxLock("INBOX");
    try {
      const search = cursor ? { since: new Date(cursor) } : { all: true };
      for await (const message of client.fetch(search, { envelope: true, source: true })) {
        messages.push({
          providerMessageId: message.envelope.messageId || String(message.uid),
          threadId: message.envelope.inReplyTo || message.envelope.messageId || String(message.uid),
          direction: "INBOUND",
          sender: (message.envelope.from && message.envelope.from[0] && message.envelope.from[0].address) || "unknown@example.com",
          recipients: (message.envelope.to || []).map((entry) => entry.address).filter(Boolean),
          subject: message.envelope.subject || "(no subject)",
          textBody: message.source ? message.source.toString("utf8") : "",
          htmlBody: null,
          receivedAt: message.envelope.date ? message.envelope.date.toISOString() : new Date().toISOString(),
        });
      }
    } finally {
      lock.release();
    }
    await client.logout();
    return { messages, nextCursor: new Date().toISOString() };
  }
}

function createMailboxProvider(account) {
  if (account.imapHost && account.type !== "LOCAL") {
    return new ImapMailboxProvider(account);
  }
  return new LocalMailboxProvider(account);
}

module.exports = { BaseMailboxProvider, LocalMailboxProvider, ImapMailboxProvider, createMailboxProvider };
