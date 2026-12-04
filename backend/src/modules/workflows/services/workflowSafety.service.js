const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /\.localhost$/i,
  /^127\./,
  /^0\.0\.0\.0$/,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^169\.254\./,
  /^\[?::1\]?$/i,
  /^\[?::ffff:/i,
  /^\[?f[cd][0-9a-f]{2}:/i,
  /\.local$/i,
  /\.internal$/i,
];

/**
 * Returns true only for public http(s) URLs. Loopback, private, link-local
 * and internal hostnames are rejected to reduce SSRF risk in webhook nodes.
 */
function isPrivateUrl(value) {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) return false;
    const host = String(url.hostname || "").toLowerCase();
    if (!host) return false;
    if (PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(host))) return false;
    return true;
  } catch {
    return false;
  }
}

module.exports = { isPrivateUrl };
