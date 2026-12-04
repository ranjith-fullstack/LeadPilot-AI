class PaymentProvider {
  constructor(name, config = {}) { this.name = name; this.config = config; }
  async createPaymentIntent() { throw new Error("Not implemented"); }
  async verifyWebhook() { return { verified: false }; }
  normalizeWebhook() { return null; }
}
module.exports = PaymentProvider;
