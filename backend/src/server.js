require("dotenv").config();
const app = require("./app");
const port = process.env.PORT || 4000;
app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`LeadPilot API listening on http://localhost:${port}`);
  // Mirror the static permission catalogue into the database for inspection.
  // Best-effort: authorization never depends on this table.
  const { syncPermissionCatalog } = require("./services/permissionCatalog.service");
  syncPermissionCatalog().catch(() => {});
});
