const crypto = require("crypto");

const ALGO = "aes-256-gcm";

function keyBytes() {
  const raw = process.env.APP_ENCRYPTION_KEY || process.env.AUTH_SECRET || "leadpilot-dev-insecure-key-change-me";
  return crypto.createHash("sha256").update(String(raw)).digest();
}

function encrypt(text) {
  if (text === null || text === undefined || text === "") return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, keyBytes(), iv);
  const enc = Buffer.concat([cipher.update(String(text), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

function decrypt(payload) {
  if (!payload) return null;
  const buf = Buffer.from(String(payload), "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = crypto.createDecipheriv(ALGO, keyBytes(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

module.exports = { encrypt, decrypt };
