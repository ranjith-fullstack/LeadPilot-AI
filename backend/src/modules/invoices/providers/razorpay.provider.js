const crypto = require("crypto");
const PaymentProvider = require("./paymentProvider");

class RazorpayProvider extends PaymentProvider {
  constructor(config = {}) { super("razorpay", config); }
  async verifyWebhook({ rawBody, signature, secret }) {
    const webhookSecret = secret || this.config.webhookSecret;
    if (!webhookSecret || !signature) return { verified: false, reason: "Missing webhook signature or secret" };
    const expected = crypto.createHmac("sha256", String(webhookSecret)).update(rawBody).digest("hex");
    const a = Buffer.from(String(signature));
    const b = Buffer.from(expected);
    const verified = a.length === b.length && crypto.timingSafeEqual(a, b);
    return { verified, reason: verified ? null : "Invalid signature" };
  }
  normalizeWebhook(payload = {}) {
    const event = payload.event || payload.type || "unknown";
    const entity = payload.payload?.payment?.entity || payload.payload?.refund?.entity || payload.payload?.order?.entity || {};
    return {
      webhookEventId: payload.id || payload.event_id || null,
      providerRef: entity.id || payload.payment_id || null,
      status: String(entity.status || "").toLowerCase(),
      amount: entity.amount != null ? Number(entity.amount) / 100 : undefined,
      currency: entity.currency ? String(entity.currency).toUpperCase() : undefined,
      invoiceId: entity.notes?.invoiceId || entity.notes?.invoice_id || null,
      event,
      metadata: { event },
    };
  }
}
module.exports = RazorpayProvider;
