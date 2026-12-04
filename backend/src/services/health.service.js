/**
 * Platform monitoring.
 *
 * Health checks are best-effort and must never throw or leak secrets. Only
 * status, latency and coarse metadata are returned; connection strings,
 * passwords and customer content are never included.
 */

const prisma = require("../lib/prisma");

const ERROR_STATUSES = new Set(["ERROR", "CRITICAL", "DOWN"]);

async function recordHealthEvent({ component, status, message = null, latencyMs = null, metadata = null }) {
  try {
    return await prisma.platformHealthEvent.create({
      data: { component, status, message, latencyMs, metadata },
    });
  } catch {
    return null;
  }
}

async function timed(label, fn) {
  const started = Date.now();
  try {
    const value = await fn();
    return { label, ok: true, latencyMs: Date.now() - started, value };
  } catch (error) {
    return {
      label,
      ok: false,
      latencyMs: Date.now() - started,
      error: error && error.message ? String(error.message).slice(0, 200) : "unknown error",
    };
  }
}

async function checkDatabase() {
  return timed("database", async () => {
    await prisma.$queryRawUnsafe("SELECT 1");
    return true;
  });
}

async function checkOllama() {
  if (process.env.HEALTH_SKIP_EXTERNAL === "true") {
    return { label: "ollama", ok: null, skipped: true, latencyMs: null, detail: "External checks disabled" };
  }
  const baseUrl = (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/+$/, "");
  const timeoutMs = Math.min(Number(process.env.HEALTH_TIMEOUT_MS || 1200), 5000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const response = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal });
    const latencyMs = Date.now() - started;
    if (!response.ok) {
      return { label: "ollama", ok: false, latencyMs, detail: `HTTP ${response.status}` };
    }
    const payload = await response.json().catch(() => ({}));
    const models = Array.isArray(payload?.models) ? payload.models.length : null;
    return { label: "ollama", ok: true, latencyMs, detail: models === null ? "available" : `${models} model(s) available` };
  } catch (error) {
    return {
      label: "ollama",
      ok: false,
      latencyMs: Date.now() - started,
      detail: error?.name === "AbortError" ? "Timed out" : "Unreachable",
    };
  } finally {
    clearTimeout(timer);
  }
}

function checkEmailProvider() {
  const provider = process.env.EMAIL_PROVIDER || "console";
  const configured =
    provider === "console" ||
    (provider === "smtp" && Boolean(process.env.SMTP_HOST)) ||
    Boolean(process.env.EMAIL_API_KEY);
  return {
    label: "email",
    ok: provider === "console" ? null : configured,
    provider,
    detail: provider === "console" ? "Development console transport" : configured ? "Configured" : "Not configured",
  };
}

async function jobStatus() {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [workflowsQueued, workflowsRunning, workflowsFailed, emailQueued, emailProcessing, emailFailed] =
    await Promise.all([
      prisma.workflowExecution.count({ where: { status: "PENDING" } }),
      prisma.workflowExecution.count({ where: { status: { in: ["RUNNING", "WAITING"] } } }),
      prisma.workflowExecution.count({ where: { status: "FAILED", createdAt: { gte: since } } }),
      prisma.emailJob.count({ where: { status: { in: ["PENDING", "QUEUED"] } } }),
      prisma.emailJob.count({ where: { status: "PROCESSING" } }),
      prisma.emailJob.count({ where: { status: "FAILED", createdAt: { gte: since } } }),
    ]);
  return {
    workflows: { queued: workflowsQueued, running: workflowsRunning, failed24h: workflowsFailed },
    email: { queued: emailQueued, processing: emailProcessing, failed24h: emailFailed },
  };
}

async function getSystemHealth() {
  const startedAt = process.hrtime.bigint();
  const [database, ollama, jobs, errorCount, recentErrors, recentEvents] = await Promise.all([
    checkDatabase(),
    checkOllama(),
    jobStatus().catch(() => ({ workflows: {}, email: {} })),
    prisma.platformHealthEvent.count({ where: { status: { in: [...ERROR_STATUSES] }, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } }).catch(() => 0),
    prisma.platformHealthEvent.findMany({
      where: { status: { in: [...ERROR_STATUSES] } },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, component: true, status: true, message: true, createdAt: true },
    }).catch(() => []),
    prisma.platformHealthEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 15,
      select: { id: true, component: true, status: true, message: true, latencyMs: true, createdAt: true },
    }).catch(() => []),
  ]);

  const email = checkEmailProvider();
  const workflowFailures = await prisma.workflowExecution.count({
    where: { status: "FAILED", createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
  }).catch(() => 0);

  const components = [
    { key: "api", label: "API server", status: "operational", detail: "Responding" },
    {
      key: "database",
      label: "Database",
      status: database.ok ? "operational" : "down",
      latencyMs: database.latencyMs,
      detail: database.ok ? "Connected" : database.error,
    },
    {
      key: "email",
      label: "Email provider",
      status: email.ok === false ? "degraded" : "operational",
      detail: email.detail,
    },
    {
      key: "ollama",
      label: "Ollama (local AI)",
      status: ollama.skipped ? "unknown" : ollama.ok ? "operational" : "degraded",
      latencyMs: ollama.latencyMs,
      detail: ollama.detail,
    },
    {
      key: "jobs",
      label: "Background jobs",
      status: jobs.email?.failed24h || jobs.workflows?.failed24h ? "degraded" : "operational",
      detail: `${jobs.workflows?.running ?? 0} workflow / ${jobs.email?.processing ?? 0} email job(s) running`,
    },
  ];

  const uptimeSeconds = Math.round(Number(process.hrtime.bigint() - startedAt) / 1e6) / 1000;
  return {
    generatedAt: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
    api: {
      status: "operational",
      uptimeSeconds,
      nodeVersion: process.version,
      responseTimeMs: database.latencyMs,
    },
    components,
    jobs,
    workflowFailures,
    platformErrors24h: errorCount,
    recentErrors,
    recentEvents,
    totals: {
      errors: errorCount,
    },
  };
}

module.exports = {
  ERROR_STATUSES,
  recordHealthEvent,
  checkDatabase,
  checkOllama,
  checkEmailProvider,
  jobStatus,
  getSystemHealth,
};
