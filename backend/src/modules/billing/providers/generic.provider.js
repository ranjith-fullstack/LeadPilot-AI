const crypto = require("crypto");
const SubscriptionProvider = require("./provider");

/**
 * Generic HMAC-signed gateway adapter.
 *
 * This is the seam for a future real gateway. It accepts a configurable
 * signature header and a normalized event payload, so a concrete adapter
 * (Stripe, Razorpay, Paddle, ...) can be added without touching billing core.
 */
class GenericSubscriptionProvider extends SubscriptionProvider {
  constructor(name, config = {}) {
    super(name || "generic", config);
  }

  supportsAutoCharge() {
    return this.config.autoCharge === true;
  }

  async createPaymentIntent({ amount, currency, reference, idempotencyKey }) {
    return {
      provider: this.name,
      status: "PENDING",
      amount: Number(amount || 0),
      currency: currency || "USD",
      reference: reference || null,
      idempotencyKey: idempotencyKey || null,
      clientSecret: null,
      testMode: this.testMode,
      checkoutUrl: null,
    };
  }

  async verifyWebhook({ rawBody, signature, secret }) {
    const webhookSecret = secret || this.config.webhookSecret;
    if (!webhookSecret || !signature) {
      return { verified: false, reason: "Missing webhook signature or secret" };
    }
    const expected = crypto.createHmac("sha256", String(webhookSecret)).update(rawBody).digest("hex");
    const a = Buffer.from(String(signature));
    const b = Buffer.from(expected);
    const verified = a.length === b.length && crypto.timingSafeEqual(a, b);
    return { verified, reason: verified ? null : "Signature mismatch" };
  }

  normalizeWebhook(body) {
    return {
      eventId: body?.eventId || body?.id || null,
      type: body?.type || null,
      subscriptionId: body?.subscriptionId || null,
      organizationId: body?.organizationId || null,
      amount: body?.amount ?? null,
      currency: body?.currency || null,
      periodStart: body?.periodStart || null,
      periodEnd: body?.periodEnd || null,
      status: body?.status || null,
      raw: body || {},
    };
  }
}

module.exports = GenericSubscriptionProvider;
