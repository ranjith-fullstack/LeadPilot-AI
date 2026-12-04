/**
 * Dedicated verification worker process.
 *
 * Run with:
 *   npm run worker:verification
 *
 * The API's default in-process scheduler must be disabled when this process is
 * used, otherwise both may race for the same job. Job claiming is atomic, so a
 * race is safe, but only one should be enabled operationally:
 *   VERIFICATION_IN_PROCESS_WORKER=false
 *
 * Startup:
 *   - marks jobs left RUNNING by a previous crash as FAILED so they can be
 *     retried explicitly
 *   - polls for QUEUED jobs
 *
 * Shutdown (SIGINT/SIGTERM):
 *   - stops polling
 *   - waits for the current job to finish
 *   - disconnects Prisma
 */
require("dotenv").config();

const service = require("../modules/verification/verification.service");
const prisma = require("../lib/prisma");

const POLL_MS = Number(process.env.VERIFICATION_WORKER_POLL_MS || 2000);
const JOBS_PER_TICK = Number(process.env.VERIFICATION_WORKER_BATCH || 3);

let shuttingDown = false;
let timer = null;
let currentRun = null;

async function tick() {
  if (shuttingDown || currentRun) return;
  currentRun = service
    .processNextQueuedJobs({ take: JOBS_PER_TICK })
    .catch((error) => {
      // eslint-disable-next-line no-console
      console.error("[verification-worker] job processing error:", error.message);
    })
    .finally(() => {
      currentRun = null;
    });
  await currentRun;
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  // eslint-disable-next-line no-console
  console.log(`[verification-worker] ${signal} received, shutting down…`);
  if (timer) clearInterval(timer);
  if (currentRun) {
    try {
      await currentRun;
    } catch {
      // The current run already logs its own errors.
    }
  }
  await prisma.$disconnect().catch(() => null);
  process.exit(0);
}

async function main() {
  const recovered = await service.recoverStaleJobs().catch((error) => {
    // eslint-disable-next-line no-console
    console.error("[verification-worker] stale job recovery failed:", error.message);
    return 0;
  });

  // eslint-disable-next-line no-console
  console.log(
    `[verification-worker] ready. poll=${POLL_MS}ms batch=${JOBS_PER_TICK} recovered=${recovered}`,
  );

  timer = setInterval(tick, POLL_MS);
  tick();

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("unhandledRejection", (reason) => {
    // eslint-disable-next-line no-console
    console.error("[verification-worker] unhandled rejection:", reason);
  });
}

main().catch(async (error) => {
  // eslint-disable-next-line no-console
  console.error("[verification-worker] fatal:", error);
  await prisma.$disconnect().catch(() => null);
  process.exit(1);
});
