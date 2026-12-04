const { processDueJobs } = require("../modules/emailDelivery/emailDelivery.service");

const INTERVAL_MS = Number(process.env.EMAIL_WORKER_INTERVAL_MS || 5000);

async function tick() {
  try {
    const results = await processDueJobs({ limit: 10 });
    if (results.length) {
      console.log(`[email-worker] processed ${results.length}: ${results.map((item) => item.status).join(", ")}`);
    }
  } catch (error) {
    console.error("[email-worker] tick failed:", error.message);
  }
}

async function main() {
  console.log(`[email-worker] started, interval ${INTERVAL_MS}ms`);
  // eslint-disable-next-line no-constant-condition
  while (true) {
    await tick();
    await new Promise((resolve) => setTimeout(resolve, INTERVAL_MS));
  }
}

main().catch((error) => {
  console.error("[email-worker] fatal:", error);
  process.exit(1);
});
