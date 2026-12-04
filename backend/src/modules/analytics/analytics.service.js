const prisma = require("../../lib/prisma");

function rate(numerator, denominator) {
  if (!denominator) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

async function buildJobWhere({ organizationId, campaignId, from, to }) {
  const where = { organizationId };
  if (campaignId) where.campaignId = campaignId;
  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(from);
    if (to) where.createdAt.lte = new Date(to);
  }
  return where;
}

async function aggregateCounts(where) {
  const jobs = await prisma.emailJob.findMany({ where, select: { status: true, sentAt: true } });
  const counts = {
    queued: 0,
    sent: 0,
    delivered: 0,
    bounced: 0,
    failed: 0,
    suppressed: 0,
  };
  for (const job of jobs) {
    if (["PENDING", "QUEUED", "PROCESSING"].includes(job.status)) counts.queued += 1;
    if (["SENT", "DELIVERED", "BOUNCED", "FAILED"].includes(job.status)) counts.sent += 1;
    if (job.status === "DELIVERED") counts.delivered += 1;
    if (job.status === "BOUNCED") counts.bounced += 1;
    if (job.status === "FAILED") counts.failed += 1;
    if (job.status === "SUPPRESSED") counts.suppressed += 1;
  }
  return counts;
}

async function getOverview({ organizationId, campaignId, from, to }) {
  const where = await buildJobWhere({ organizationId, campaignId, from, to });
  const counts = await aggregateCounts(where);

  const unsubscribeWhere = { organizationId };
  if (campaignId) unsubscribeWhere.campaignId = campaignId;
  if (from || to) {
    unsubscribeWhere.createdAt = {};
    if (from) unsubscribeWhere.createdAt.gte = new Date(from);
    if (to) unsubscribeWhere.createdAt.lte = new Date(to);
  }
  const unsubscribeCount = await prisma.emailUnsubscribe.count({ where: unsubscribeWhere });

  const complaintCount = await prisma.emailDeliveryEvent.count({
    where: {
      organizationId,
      eventType: "COMPLAINT",
      createdAt: where.createdAt,
    },
  });

  const replyCount = await prisma.leadEngagementEvent.count({
    where: {
      organizationId,
      type: { in: ["REPLY_RECORDED", "MANUAL_REPLY"] },
      createdAt: where.createdAt,
    },
  });

  const totalRecipients = await prisma.emailJob.count({ where });

  const deliveryRate = rate(counts.delivered, counts.sent);
  const bounceRate = rate(counts.bounced, counts.sent);
  const failureRate = rate(counts.failed, counts.sent);
  const unsubscribeRate = rate(unsubscribeCount, counts.sent);
  const complaintRate = rate(complaintCount, counts.sent);

  return {
    totalRecipients,
    queuedCount: counts.queued,
    sentCount: counts.sent,
    deliveredCount: counts.delivered,
    bouncedCount: counts.bounced,
    failedCount: counts.failed,
    suppressedCount: counts.suppressed,
    unsubscribeCount,
    complaintCount,
    replyCount,
    deliveryRate,
    bounceRate,
    failureRate,
    unsubscribeRate,
    complaintRate,
  };
}

async function listCampaignAnalytics({ organizationId, from, to, limit = 50 }) {
  const campaigns = await prisma.campaign.findMany({
    where: { organizationId },
    orderBy: { updatedAt: "desc" },
    take: limit,
    select: { id: true, name: true, status: true, type: true, createdAt: true, updatedAt: true },
  });
  const results = [];
  for (const campaign of campaigns) {
    const metrics = await getOverview({ organizationId, campaignId: campaign.id, from, to });
    results.push({ campaign, metrics });
  }
  return results;
}

async function getCampaignAnalytics({ organizationId, campaignId, from, to }) {
  const campaign = await prisma.campaign.findFirst({ where: { id: campaignId, organizationId } });
  if (!campaign) throw new Error("Campaign not found");
  const metrics = await getOverview({ organizationId, campaignId, from, to });

  // Daily stats from jobs.
  const where = await buildJobWhere({ organizationId, campaignId, from, to });
  const jobs = await prisma.emailJob.findMany({ where, select: { status: true, createdAt: true, sentAt: true } });
  const daily = new Map();
  for (const job of jobs) {
    const date = new Date(job.sentAt || job.createdAt).toISOString().slice(0, 10);
    if (!daily.has(date)) daily.set(date, { date, queued: 0, sent: 0, delivered: 0, bounced: 0, failed: 0 });
    const entry = daily.get(date);
    if (["PENDING", "QUEUED", "PROCESSING"].includes(job.status)) entry.queued += 1;
    if (["SENT", "DELIVERED", "BOUNCED", "FAILED"].includes(job.status)) entry.sent += 1;
    if (job.status === "DELIVERED") entry.delivered += 1;
    if (job.status === "BOUNCED") entry.bounced += 1;
    if (job.status === "FAILED") entry.failed += 1;
  }
  const trend = Array.from(daily.values()).sort((a, b) => a.date.localeCompare(b.date));

  // Upsert campaign analytics aggregate (latest).
  await prisma.campaignAnalytics.upsert({
    where: { campaignId },
    create: {
      organizationId,
      campaignId,
      totalRecipients: metrics.totalRecipients,
      queuedCount: metrics.queuedCount,
      sentCount: metrics.sentCount,
      deliveredCount: metrics.deliveredCount,
      bouncedCount: metrics.bouncedCount,
      failedCount: metrics.failedCount,
      suppressedCount: metrics.suppressedCount,
      unsubscribeCount: metrics.unsubscribeCount,
      complaintCount: metrics.complaintCount,
      replyCount: metrics.replyCount,
      deliveryRate: metrics.deliveryRate,
      bounceRate: metrics.bounceRate,
      failureRate: metrics.failureRate,
      unsubscribeRate: metrics.unsubscribeRate,
      complaintRate: metrics.complaintRate,
    },
    update: {
      totalRecipients: metrics.totalRecipients,
      queuedCount: metrics.queuedCount,
      sentCount: metrics.sentCount,
      deliveredCount: metrics.deliveredCount,
      bouncedCount: metrics.bouncedCount,
      failedCount: metrics.failedCount,
      suppressedCount: metrics.suppressedCount,
      unsubscribeCount: metrics.unsubscribeCount,
      complaintCount: metrics.complaintCount,
      replyCount: metrics.replyCount,
      deliveryRate: metrics.deliveryRate,
      bounceRate: metrics.bounceRate,
      failureRate: metrics.failureRate,
      unsubscribeRate: metrics.unsubscribeRate,
      complaintRate: metrics.complaintRate,
    },
  });

  return { campaign, metrics, trend };
}

async function getTrends({ organizationId, campaignId, from, to }) {
  const where = await buildJobWhere({ organizationId, campaignId, from, to });
  const jobs = await prisma.emailJob.findMany({ where, select: { status: true, createdAt: true, sentAt: true } });
  const daily = new Map();
  for (const job of jobs) {
    const date = new Date(job.sentAt || job.createdAt).toISOString().slice(0, 10);
    if (!daily.has(date)) daily.set(date, { date, queued: 0, sent: 0, delivered: 0, bounced: 0, failed: 0, suppressed: 0 });
    const entry = daily.get(date);
    if (["PENDING", "QUEUED", "PROCESSING"].includes(job.status)) entry.queued += 1;
    if (["SENT", "DELIVERED", "BOUNCED", "FAILED"].includes(job.status)) entry.sent += 1;
    if (job.status === "DELIVERED") entry.delivered += 1;
    if (job.status === "BOUNCED") entry.bounced += 1;
    if (job.status === "FAILED") entry.failed += 1;
    if (job.status === "SUPPRESSED") entry.suppressed += 1;
  }
  return Array.from(daily.values()).sort((a, b) => a.date.localeCompare(b.date));
}

module.exports = {
  getOverview,
  listCampaignAnalytics,
  getCampaignAnalytics,
  getTrends,
};
