const ManualProvider = require("./manual.provider");
const RazorpayProvider = require("./razorpay.provider");

function createProvider(providerName, config = {}) {
  const key = String(providerName || "manual").toLowerCase();
  if (key === "razorpay") return new RazorpayProvider(config);
  return new ManualProvider(config);
}

module.exports = { createProvider };
