const ManualSubscriptionProvider = require("./manual.provider");
const GenericSubscriptionProvider = require("./generic.provider");

const KNOWN = ["manual", "generic", "rasorpay", "razorpay", "stripe", "paddle"];

function createSubscriptionProvider(providerName, config = {}) {
  const key = String(providerName || "manual").toLowerCase();
  if (key === "manual") return new ManualSubscriptionProvider(config);
  // All other named gateways share the HMAC adapter until a dedicated
  // implementation is added.
  return new GenericSubscriptionProvider(key, config);
}

module.exports = { createSubscriptionProvider, KNOWN };
