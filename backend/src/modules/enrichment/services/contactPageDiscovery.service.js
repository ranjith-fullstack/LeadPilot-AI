const { extractMetadata } = require("./metadataExtraction.service");

/**
 * Finds ordinary navigation links that point at contact/about pages on the
 * same hostname. Only a small ranked list is returned; callers decide which
 * pages are permitted and cap how many are fetched.
 */
function discoverContactPages(html, baseUrl) {
  return extractMetadata(html, baseUrl).contactCandidates;
}

function selectContactCandidate(candidates, isAllowed) {
  for (const candidate of candidates) {
    if (!isAllowed || isAllowed(candidate.url)) return candidate;
  }
  return null;
}

module.exports = {
  discoverContactPages,
  selectContactCandidate,
};
