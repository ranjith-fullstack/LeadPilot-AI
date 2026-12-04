class BaseEmailProvider {
  constructor(config = {}) {
    this.config = config;
  }

  async send({ to, subject, html, text }) {
    throw new Error("send must be implemented");
  }

  async verify() {
    return { success: true, message: "Provider is available." };
  }
}

class LocalEmailProvider extends BaseEmailProvider {
  async send({ to, subject }) {
    return {
      messageId: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      accepted: true,
      simulated: true,
      provider: "local",
      response: { to, subject, simulated: true },
    };
  }

  async verify() {
    return { success: true, message: "Local simulation provider is available." };
  }
}

class SmtpEmailProvider extends BaseEmailProvider {
  async send({ to, subject, html, text }) {
    const nodemailer = require("nodemailer");
    const transporter = nodemailer.createTransport({
      host: this.config.host,
      port: this.config.port || 587,
      secure: Boolean(this.config.secure),
      auth: this.config.username
        ? { user: this.config.username, pass: this.config.secret }
        : undefined,
    });
    const info = await transporter.sendMail({
      from: this.config.from || this.config.username,
      to,
      subject,
      html,
      text,
    });
    return {
      messageId: info.messageId,
      accepted: true,
      simulated: false,
      provider: "smtp",
      response: { accepted: info.accepted, rejected: info.rejected },
    };
  }

  async verify() {
    const nodemailer = require("nodemailer");
    const transporter = nodemailer.createTransport({
      host: this.config.host,
      port: this.config.port || 587,
      secure: Boolean(this.config.secure),
      auth: this.config.username
        ? { user: this.config.username, pass: this.config.secret }
        : undefined,
    });
    await transporter.verify();
    return { success: true, message: "SMTP connection verified." };
  }
}

class ExternalEmailProvider extends BaseEmailProvider {
  async send({ to, subject, html, text }) {
    const endpoint = this.config.endpoint;
    if (!endpoint) throw new Error("External provider endpoint is not configured.");
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(this.config.secret ? { Authorization: `Bearer ${this.config.secret}` } : {}),
      },
      body: JSON.stringify({ to, subject, html, text, from: this.config.from }),
    });
    if (!response.ok) {
      throw new Error(`External provider failed with HTTP ${response.status}`);
    }
    const body = await response.json().catch(() => ({}));
    return {
      messageId: body.messageId || body.id || `external-${Date.now()}`,
      accepted: true,
      simulated: false,
      provider: "external",
      response: body,
    };
  }

  async verify() {
    const endpoint = this.config.healthUrl || this.config.endpoint;
    if (!endpoint) return { success: false, message: "External provider endpoint is not configured." };
    const response = await fetch(endpoint, { method: "GET" });
    return { success: response.ok, message: response.ok ? "External provider reachable." : `HTTP ${response.status}` };
  }
}

function createProvider(config) {
  switch (config.type) {
    case "SMTP":
      return new SmtpEmailProvider(config);
    case "EXTERNAL":
      return new ExternalEmailProvider(config);
    case "LOCAL":
    default:
      return new LocalEmailProvider(config);
  }
}

module.exports = {
  BaseEmailProvider,
  LocalEmailProvider,
  SmtpEmailProvider,
  ExternalEmailProvider,
  createProvider,
};
