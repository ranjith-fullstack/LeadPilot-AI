const PaymentProvider = require("./paymentProvider");
class ManualProvider extends PaymentProvider {
  constructor(config = {}) { super("manual", config); }
  async verifyWebhook() { return { verified: false, reason: "Manual provider does not accept webhooks" }; }
}
module.exports = ManualProvider;
