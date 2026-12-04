/**
 * Controlled refresh of the bundled disposable-domain list.
 *
 *   cd backend
 *   npm run verification:update-domains
 *
 * The API never downloads this list at runtime. Review the diff and commit the
 * refreshed data file and metadata if your deployment manages them in source
 * control. A failed download leaves the existing snapshot untouched.
 */
require("dotenv").config();
const { downloadDisposableDomains, getDisposableListMetadata } = require("../src/modules/verification/providers/disposableDomain.provider");

async function main() {
  const metadata = await downloadDisposableDomains();
  // eslint-disable-next-line no-console
  console.log("Disposable domain list refreshed:", JSON.stringify(metadata, null, 2));
  // eslint-disable-next-line no-console
  console.log("Active metadata:", JSON.stringify(getDisposableListMetadata(), null, 2));
}

main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("Disposable domain refresh failed:", error.message);
  process.exitCode = 1;
});
