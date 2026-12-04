const repo = require("./emailDelivery.repository");
const prisma = require("../../lib/prisma");
const { createProvider } = require("./providers/emailProvider");

function emailDeliveryError(message, status = 400, code = null) {
  return Object.assign(new Error(message), { status, code });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function maskSecret(value) {
  if (!value) return null;
  if (value.length <= 4) return "****";
  return `${value.slice(0, 2)}****${value.slice(-2)}`;
}

function maskProviderConfig(config) {
  if (!config) return null;
  const { secret, ...rest } = config;
  return { ...rest, secret: secret ? maskSecret(secret) : null, hasSecret: Boolean(secret) };
}

function classifyError(error) {
  const message = String((error && error.message) || "").toLowerCase();
  if (message.includes("invalid") || message.includes("not found") || message.includes("suppressed") || message.includes("unsubscribe")) {
    return "permanent";
  }
  if (message.includes("timeout") || message.includes("network") || message.includes("econn") || message.includes("rate") || message.includes("429") || message.includes("5")) {
    return "retryable";
  }
  return "retryable";
}

function isSuppressed(email, suppressions) {
  const normalized = String(email || "").toLowerCase();
  return suppressions.some((item) => item.email === normalized);
}

async function enqueueEmails({ organizationId, actorId, input }) {
  const providerConfig = input.providerConfigId
    ? await repo.findProviderConfig(organizationId, input.providerConfigId)
    : (await repo.listProviderConfigs(organizationId)).find((config) => config.isDefault && config.isActive) ||
      (await repo.listProviderConfigs(organizationId)).find((config) => config.isActive);

  if (!providerConfig) {
    // Fall back to local simulation provider configuration stored in memory only.
  }

  const suppressions = await repo.listSuppressions({ organizationId, skip: 0, take: 10000 });
  const unsubscribes = await repo.listUnsubscribes({ organizationId, skip: 0, take: 10000 });
  const allSuppressions = [
    ...suppressions,
    ...unsubscribes.map((item) => ({ email: item.email, reason: "UNSUBSCRIBE" })),
  ];

  const jobs = [];
  const recipients = Array.isArray(input.recipients) ? input.recipients : [];

  for (const recipient of recipients) {
    const email = String(recipient.email || "").trim().toLowerCase();
    if (!email) continue;

    if (isSuppressed(email, allSuppressions)) {
      const job = await repo.createJob({
        organizationId,
        campaignId: input.campaignId || null,
        recipientId: recipient.recipientId || null,
        leadId: recipient.leadId || null,
        providerConfigId: providerConfig ? providerConfig.id : null,
        toEmail: email,
        subject: recipient.subject || input.subject || "",
        htmlBody: recipient.htmlBody || input.htmlBody || "",
        textBody: recipient.textBody || input.textBody || "",
        status: "SUPPRESSED",
        scheduledAt: new Date(),
        lastError: "Recipient is suppressed or unsubscribed.",
        idempotencyKey: recipient.idempotencyKey || null,
      });
      await repo.createEvent({ organizationId, jobId: job.id, eventType: "SUPPRESSED", payload: { reason: "suppression_list" } });
      jobs.push(job);
      continue;
    }

    const job = await repo.createJob({
      organizationId,
      campaignId: input.campaignId || null,
      recipientId: recipient.recipientId || null,
      leadId: recipient.leadId || null,
      providerConfigId: providerConfig ? providerConfig.id : null,
      toEmail: email,
      subject: recipient.subject || input.subject || "",
      htmlBody: recipient.htmlBody || input.htmlBody || "",
      textBody: recipient.textBody || input.textBody || "",
      status: "QUEUED",
      scheduledAt: recipient.scheduledAt ? new Date(recipient.scheduledAt) : new Date(),
      idempotencyKey: recipient.idempotencyKey || null,
    });
    await repo.createEvent({ organizationId, jobId: job.id, eventType: "QUEUED", payload: { provider: providerConfig ? providerConfig.type : "LOCAL" } });
    jobs.push(job);
  }

  return { queued: jobs.filter((job) => job.status === "QUEUED").length, suppressed: jobs.filter((job) => job.status === "SUPPRESSED").length, jobs };
}

async function enqueueCampaign({ organizationId, actorId, campaignId }) {
  const campaign = await (async () => {
    const { getCampaign } = require("../campaigns/campaigns.service");
    return getCampaign({ organizationId, campaignId });
  })();

  if (campaign.status !== "APPROVED" && campaign.status !== "SCHEDULED") {
    throw emailDeliveryError("Campaign must be approved before queueing", 400, "CAMPAIGN_NOT_APPROVED");
  }

  const recipients = campaign.recipients.filter((recipient) => recipient.status === "READY");
  const jobs = await enqueueEmails({
    organizationId,
    actorId,
    input: {
      campaignId,
      subject: campaign.template ? campaign.template.subject : `Campaign: ${campaign.name}`,
      htmlBody: campaign.template ? campaign.template.body : "",
      textBody: campaign.template ? campaign.template.body : "",
      recipients: recipients.map((recipient) => ({
        email: recipient.lead.email,
        leadId: recipient.leadId,
        recipientId: recipient.id,
        subject: campaign.template ? campaign.template.subject : undefined,
      })),
    },
  });

  return jobs;
}

async function processDueJobs({ limit = 5 } = {}) {
  const jobs = await repo.claimDueJobs({ limit });
  const results = [];

  for (const job of jobs) {
    const providerConfig = job.providerConfigId ? await repo.findProviderConfig(job.organizationId, job.providerConfigId) : null;
    const config = providerConfig || { type: "LOCAL", name: "local-simulation", settings: {} };
    const provider = createProvider(config);

    // Rate limits.
    if (providerConfig && providerConfig.rateLimitPerMinute) {
      const since = new Date(Date.now() - 60 * 1000);
      const recent = await repo.countRecentJobsForProvider(providerConfig.id, since);
      if (recent >= providerConfig.rateLimitPerMinute) {
        await repo.updateJob(job.id, { status: "QUEUED", scheduledAt: new Date(Date.now() + 60 * 1000), lastError: "Provider rate limit reached." });
        results.push({ id: job.id, status: "rate_limited" });
        continue;
      }
    }

    if (job.toEmail.includes("@")) {
      const domain = job.toEmail.split("@")[1];
      const since = new Date(Date.now() - 60 * 60 * 1000);
      const domainCount = await repo.countRecentJobsToDomain(domain, since);
      if (domainCount >= 100) {
        await repo.updateJob(job.id, { status: "QUEUED", scheduledAt: new Date(Date.now() + 5 * 60 * 1000), lastError: "Domain sending limit reached." });
        results.push({ id: job.id, status: "domain_limited" });
        continue;
      }
    }

    // Configurable delay.
    await sleep(25);

    try {
      const response = await provider.send({
        to: job.toEmail,
        subject: job.subject,
        html: job.htmlBody,
        text: job.textBody,
      });

      await repo.updateJob(job.id, {
        status: "SENT",
        sentAt: new Date(),
        providerMessageId: response.messageId,
        lastError: null,
      });
      await repo.createEvent({
        organizationId: job.organizationId,
        jobId: job.id,
        eventType: "SENT",
        providerEventId: response.messageId,
        payload: { simulated: Boolean(response.simulated), provider: response.provider },
      });

      // Module 13 engagement + follow-up scheduling.
      if (job.leadId) {
        try {
          const { createEngagementEvent, scheduleFollowUpsForJob } = require("../followups/followups.service");
          await createEngagementEvent({ organizationId: job.organizationId, leadId: job.leadId, type: "EMAIL_SENT", source: "email_delivery", metadata: { jobId: job.id } });
          await scheduleFollowUpsForJob({ organizationId: job.organizationId, job: { ...job, sentAt: new Date() } });
        } catch {
          // Follow-up scheduling must not break delivery.
        }
      }

      if (response.simulated) {
        await repo.createEvent({
          organizationId: job.organizationId,
          jobId: job.id,
          eventType: "DELIVERED",
          providerEventId: `${response.messageId}-simulated`,
          payload: { simulated: true, note: "Local simulation only; real delivery was not confirmed." },
        });
      }

      results.push({ id: job.id, status: "sent" });
    } catch (error) {
      const classification = classifyError(error);
      const nextAttempt = job.attemptCount;
      const permanent = classification === "permanent" || nextAttempt >= job.maxAttempts;

      if (permanent) {
        await repo.updateJob(job.id, {
          status: "FAILED",
          lastError: error.message,
        });
        await repo.createEvent({
          organizationId: job.organizationId,
          jobId: job.id,
          eventType: "FAILED",
          payload: { error: error.message, classification, attempts: nextAttempt },
        });
        results.push({ id: job.id, status: "failed" });
      } else {
        const backoff = Math.min(60000, Math.pow(2, nextAttempt) * 1000);
        await repo.updateJob(job.id, {
          status: "QUEUED",
          scheduledAt: new Date(Date.now() + backoff),
          lastError: error.message,
        });
        await repo.createEvent({
          organizationId: job.organizationId,
          jobId: job.id,
          eventType: "DEFERRED",
          payload: { error: error.message, retryInMs: backoff, attempts: nextAttempt },
        });
        results.push({ id: job.id, status: "retry_scheduled" });
      }
    }
  }

  return results;
}

function maskConfig(config) {
  return {
    ...config,
    secret: config.secret ? maskSecret(config.secret) : null,
    hasSecret: Boolean(config.secret),
  };
}

async function listProviderConfigs(organizationId) {
  const configs = await repo.listProviderConfigs(organizationId);
  return configs.map(maskConfig);
}

async function createProviderConfig({ organizationId, actorId, data }) {
  const config = await repo.createProviderConfig({
    organizationId,
    name: String(data.name || "").trim(),
    type: data.type || "LOCAL",
    host: data.host ? String(data.host).trim() : null,
    port: Number.isInteger(data.port) ? data.port : null,
    username: data.username ? String(data.username).trim() : null,
    secret: data.secret ? String(data.secret) : null,
    settings: data.settings || null,
    rateLimitPerMinute: Number.isInteger(data.rateLimitPerMinute) ? data.rateLimitPerMinute : null,
    isDefault: Boolean(data.isDefault),
    isActive: data.isActive !== false,
    createdById: actorId,
  });
  return maskConfig(config);
}

async function updateProviderConfig({ organizationId, id, data }) {
  const existing = await repo.findProviderConfig(organizationId, id);
  if (!existing) throw emailDeliveryError("Provider configuration not found", 404, "PROVIDER_NOT_FOUND");
  const updated = await repo.updateProviderConfig(id, {
    name: data.name !== undefined ? String(data.name).trim() : existing.name,
    type: data.type || existing.type,
    host: data.host !== undefined ? (data.host ? String(data.host).trim() : null) : existing.host,
    port: data.port !== undefined ? (Number.isInteger(data.port) ? data.port : null) : existing.port,
    username: data.username !== undefined ? (data.username ? String(data.username).trim() : null) : existing.username,
    secret: data.secret !== undefined ? (data.secret ? String(data.secret) : null) : existing.secret,
    settings: data.settings !== undefined ? data.settings : existing.settings,
    rateLimitPerMinute: data.rateLimitPerMinute !== undefined ? (Number.isInteger(data.rateLimitPerMinute) ? data.rateLimitPerMinute : null) : existing.rateLimitPerMinute,
    isDefault: data.isDefault !== undefined ? Boolean(data.isDefault) : existing.isDefault,
    isActive: data.isActive !== undefined ? Boolean(data.isActive) : existing.isActive,
  });
  return maskConfig(updated);
}

async function testProvider({ organizationId, id, inline }) {
  let config;
  if (id) {
    config = await repo.findProviderConfig(organizationId, id);
    if (!config) throw emailDeliveryError("Provider configuration not found", 404, "PROVIDER_NOT_FOUND");
  } else {
    config = inline || { type: "LOCAL" };
  }
  const provider = createProvider(config);
  return provider.verify();
}

async function retryJob({ organizationId, id }) {
  const job = await repo.findJob(organizationId, id);
  if (!job) throw emailDeliveryError("Email job not found", 404, "JOB_NOT_FOUND");
  if (job.status === "CANCELLED") throw emailDeliveryError("Cancelled jobs cannot be retried", 400, "JOB_CANCELLED");
  const updated = await repo.updateJob(id, {
    status: "QUEUED",
    attemptCount: 0,
    scheduledAt: new Date(),
    lastError: null,
  });
  await repo.createEvent({ organizationId, jobId: id, eventType: "QUEUED", payload: { manualRetry: true } });
  return updated;
}

async function cancelJob({ organizationId, id }) {
  const job = await repo.findJob(organizationId, id);
  if (!job) throw emailDeliveryError("Email job not found", 404, "JOB_NOT_FOUND");
  if (["SENT", "DELIVERED", "FAILED", "CANCELLED"].includes(job.status)) {
    throw emailDeliveryError("Job cannot be cancelled in its current state", 400, "INVALID_STATUS");
  }
  const updated = await repo.updateJob(id, { status: "CANCELLED" });
  await repo.createEvent({ organizationId, jobId: id, eventType: "CANCELLED", payload: {} });
  return updated;
}

async function handleWebhook({ provider, providerEventId, signature, rawBody, payload, organizationId }) {
  const secret = process.env.EMAIL_WEBHOOK_SECRET;
  let signatureValid = false;
  if (secret && signature) {
    const crypto = require("crypto");
    const expected = crypto.createHmac("sha256", secret).update(rawBody || JSON.stringify(payload || {})).digest("hex");
    signatureValid = expected.length === signature.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } else if (!secret) {
    signatureValid = true;
  }

  const eventId = providerEventId || (payload && payload.id) || `${Date.now()}`;
  const existing = await repo.findWebhookEvent(provider, eventId);
  if (existing) {
    await repo.createWebhookEvent({
      organizationId: organizationId || null,
      provider,
      providerEventId: `${eventId}-duplicate-${Date.now()}`,
      signatureValid,
      status: "DUPLICATE",
      payload,
    }).catch(() => null);
    return { duplicate: true, status: "DUPLICATE" };
  }

  const webhookEvent = await repo.createWebhookEvent({
    organizationId: organizationId || null,
    provider,
    providerEventId: eventId,
    signatureValid,
    status: signatureValid ? "RECEIVED" : "INVALID_SIGNATURE",
    payload,
  });

  if (!signatureValid) {
    await repo.updateWebhookEvent(webhookEvent.id, { status: "INVALID_SIGNATURE" });
    return { duplicate: false, status: "INVALID_SIGNATURE" };
  }

  const messageId = payload && (payload.messageId || payload.message_id || payload.id);
  const event = payload && (payload.event || payload.type || payload.status);
  const job = messageId
    ? await prisma.emailJob.findFirst({ where: { providerMessageId: messageId } }).catch(() => null)
    : null;

  if (job) {
    const normalized = String(event || "").toLowerCase();
    if (normalized.includes("deliver")) {
      await repo.updateJob(job.id, { status: "DELIVERED", deliveredAt: new Date() });
      await repo.createEvent({ organizationId: job.organizationId, jobId: job.id, eventType: "DELIVERED", providerEventId: eventId, payload });
    } else if (normalized.includes("bounce")) {
      await repo.updateJob(job.id, { status: "BOUNCED", lastError: "Bounced" });
      await repo.createEvent({ organizationId: job.organizationId, jobId: job.id, eventType: "BOUNCED", providerEventId: eventId, payload });
      const email = job.toEmail;
      await repo.createSuppression({ organizationId: job.organizationId, email, reason: "HARD_BOUNCE", source: "webhook" }).catch(() => null);
    } else if (normalized.includes("complaint")) {
      await repo.updateJob(job.id, { status: "FAILED", lastError: "Complaint" });
      await repo.createEvent({ organizationId: job.organizationId, jobId: job.id, eventType: "COMPLAINT", providerEventId: eventId, payload });
      await repo.createSuppression({ organizationId: job.organizationId, email: job.toEmail, reason: "COMPLAINT", source: "webhook" }).catch(() => null);
    } else if (normalized.includes("reject")) {
      await repo.updateJob(job.id, { status: "FAILED", lastError: "Rejected" });
      await repo.createEvent({ organizationId: job.organizationId, jobId: job.id, eventType: "REJECTED", providerEventId: eventId, payload });
    } else if (normalized.includes("defer")) {
      await repo.updateJob(job.id, { status: "QUEUED", scheduledAt: new Date(Date.now() + 5 * 60 * 1000), lastError: "Deferred" });
      await repo.createEvent({ organizationId: job.organizationId, jobId: job.id, eventType: "DEFERRED", providerEventId: eventId, payload });
    }
  }

  await repo.updateWebhookEvent(webhookEvent.id, { status: "PROCESSED" });
  return { duplicate: false, status: "PROCESSED" };
}

async function createSuppression({ organizationId, email, reason, source }) {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized) throw emailDeliveryError("Email is required", 400, "MISSING_EMAIL");
  const suppression = await repo.createSuppression({
    organizationId,
    email: normalized,
    reason: reason || "MANUAL",
    source: source || "manual",
  });
  return suppression;
}

async function unsubscribe({ organizationId, email, campaignId, reason }) {
  const token = repo.generateToken();
  const unsubscribe = await repo.createUnsubscribe({
    organizationId,
    email: String(email || "").trim().toLowerCase(),
    campaignId: campaignId || null,
    token,
    reason: reason || "user_request",
  });
  await repo.createSuppression({
    organizationId,
    email: String(email || "").trim().toLowerCase(),
    reason: "UNSUBSCRIBE",
    source: "unsubscribe",
  }).catch(() => null);
  return unsubscribe;
}

async function processUnsubscribeToken(token) {
  const record = await repo.findUnsubscribeByToken(token);
  if (!record) throw emailDeliveryError("Invalid unsubscribe token", 404, "INVALID_TOKEN");
  await repo.createSuppression({
    organizationId: record.organizationId,
    email: record.email,
    reason: "UNSUBSCRIBE",
    source: "unsubscribe_token",
  }).catch(() => null);
  return record;
}

module.exports = {
  enqueueEmails,
  enqueueCampaign,
  processDueJobs,
  maskProviderConfig,
  listProviderConfigs,
  createProviderConfig,
  updateProviderConfig,
  testProvider,
  retryJob,
  cancelJob,
  handleWebhook,
  createSuppression,
  unsubscribe,
  processUnsubscribeToken,
};
