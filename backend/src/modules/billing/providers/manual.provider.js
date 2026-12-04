const crypto = require("crypto");
const SubscriptionProvider = require("./provider");

/**
 * Manual / test billing adapter.
 *
 * No real money moves. It still verifies webhook signatures with a shared
 * secret so the same code path is exercised in test mode.
 */
class ManualSubscriptionProvider extends SubscriptionProvider {
  constructor(config = {}) {
    super("manual", config);
  }

  supportsAutoCharge() {
    return false;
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

  // Manual provider events use the normalized body already; this exists so
  // the webhook endpoint still produces a stable shape.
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

module.exports = ManualSubscriptionProvider;
