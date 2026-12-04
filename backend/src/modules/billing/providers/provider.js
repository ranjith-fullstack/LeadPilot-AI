/**
 * Provider-independent subscription billing interface.
 *
 * Adapters implement the same contract so the subscription engine never
 * imports a gateway SDK directly. The manual adapter is the default and is
 * the only one enabled unless a gateway is explicitly configured.
 */
class SubscriptionProvider {
  constructor(name, config = {}) {
    this.name = name;
    this.config = config;
    this.testMode = config.testMode !== false;
  }

  /** Begin a checkout/charge. Returns a normalized payment intent. */
  async createPaymentIntent() {
    throw new Error("createPaymentIntent() not implemented");
  }

  /** Verify the authenticity of an inbound webhook payload. */
  async verifyWebhook() {
    return { verified: false, reason: "Webhook verification not implemented" };
  }

  /** Turn a provider payload into the normalized billing event shape. */
  normalizeWebhook() {
    return null;
  }

  /** Whether this provider can charge automatically. */
  supportsAutoCharge() {
    return false;
  }
}

module.exports = SubscriptionProvider;
