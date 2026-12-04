const crypto = require("crypto");

// In-memory dev outbox (development only). Never used in production.
const devOutbox = [];

function sendEmail({ to, subject, text, html }) {
  const record = { id: crypto.randomUUID(), to, subject, text, html, createdAt: new Date().toISOString() };
  devOutbox.push(record);
  // Keep last 50
  while (devOutbox.length > 50) devOutbox.shift();
  if (process.env.NODE_ENV !== "test") {
    // eslint-disable-next-line no-console
    console.log(`[email:console] to=${to} subject="${subject}"`);
    if (text) console.log(text);
  }
  return Promise.resolve(record);
}

function getDevOutbox() {
  return devOutbox.slice();
}

function clearDevOutbox() {
  devOutbox.length = 0;
}

module.exports = { sendEmail, getDevOutbox, clearDevOutbox };
