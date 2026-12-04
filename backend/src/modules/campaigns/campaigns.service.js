const repo = require("./campaigns.repository");

const CAMPAIGN_STATUSES = [
  "DRAFT",
  "READY_FOR_REVIEW",
  "APPROVED",
  "SCHEDULED",
  "RUNNING",
  "PAUSED",
  "COMPLETED",
  "CANCELLED",
];

function campaignError(message, status = 400, code = null) {
  return Object.assign(new Error(message), { status, code });
}

function hasEmail(value) {
  return typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function normalizeStatus(status) {
  return CAMPAIGN_STATUSES.includes(status) ? status : "DRAFT";
}

async function createCampaign({ organizationId, actorId, data }) {
  const name = String(data.name || "").trim();
  if (!name) throw campaignError("Campaign name is required", 400, "MISSING_NAME");

  const campaign = await repo.createCampaign({
    organizationId,
    createdById: actorId,
    name,
    description: data.description ? String(data.description).trim() : null,
    objective: data.objective ? String(data.objective).trim() : null,
    type: data.type || "GENERAL_B2B",
    targetIndustry: data.targetIndustry ? String(data.targetIndustry).trim() : null,
    targetLocation: data.targetLocation ? String(data.targetLocation).trim() : null,
    minLeadScore: Number.isInteger(data.minLeadScore) ? data.minLeadScore : null,
    maxLeadScore: Number.isInteger(data.maxLeadScore) ? data.maxLeadScore : null,
    targetCategory: data.targetCategory || null,
    templateId: data.templateId || null,
    senderIdentity: data.senderIdentity ? String(data.senderIdentity).trim() : null,
    timezone: data.timezone || "UTC",
    status: "DRAFT",
  });

  await repo.createActivity({
    organizationId,
    campaignId: campaign.id,
    actorId,
    action: "CAMPAIGN_CREATED",
    description: "Campaign created.",
    metadata: { status: campaign.status },
  });

  return repo.findCampaign(organizationId, campaign.id);
}

async function getCampaign({ organizationId, campaignId }) {
  const campaign = await repo.findCampaign(organizationId, campaignId);
  if (!campaign) throw campaignError("Campaign not found", 404, "CAMPAIGN_NOT_FOUND");
  return campaign;
}

async function listCampaigns({ organizationId, status, search, page = 1, limit = 25 }) {
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    repo.listCampaigns({ organizationId, status, search, skip, take: limit }),
    repo.countCampaigns({ organizationId, status, search }),
  ]);
  return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

async function updateCampaign({ organizationId, campaignId, actorId, data }) {
  const campaign = await getCampaign({ organizationId, campaignId });
  if (["RUNNING", "COMPLETED", "CANCELLED"].includes(campaign.status)) {
    throw campaignError("This campaign can no longer be edited", 400, "CAMPAIGN_LOCKED");
  }

  const updated = await repo.updateCampaign(campaignId, {
    name: data.name !== undefined ? String(data.name).trim() : campaign.name,
    description: data.description !== undefined ? (data.description ? String(data.description).trim() : null) : campaign.description,
    objective: data.objective !== undefined ? (data.objective ? String(data.objective).trim() : null) : campaign.objective,
    type: data.type || campaign.type,
    targetIndustry: data.targetIndustry !== undefined ? (data.targetIndustry ? String(data.targetIndustry).trim() : null) : campaign.targetIndustry,
    targetLocation: data.targetLocation !== undefined ? (data.targetLocation ? String(data.targetLocation).trim() : null) : campaign.targetLocation,
    minLeadScore: data.minLeadScore !== undefined ? data.minLeadScore : campaign.minLeadScore,
    maxLeadScore: data.maxLeadScore !== undefined ? data.maxLeadScore : campaign.maxLeadScore,
    targetCategory: data.targetCategory !== undefined ? data.targetCategory : campaign.targetCategory,
    templateId: data.templateId !== undefined ? data.templateId : campaign.templateId,
    senderIdentity: data.senderIdentity !== undefined ? (data.senderIdentity ? String(data.senderIdentity).trim() : null) : campaign.senderIdentity,
    timezone: data.timezone || campaign.timezone,
    status: data.status ? normalizeStatus(data.status) : campaign.status,
  });

  await repo.createActivity({
    organizationId,
    campaignId,
    actorId,
    action: "CAMPAIGN_UPDATED",
    description: "Campaign updated.",
    metadata: { changes: Object.keys(data || {}) },
  });

  return repo.findCampaign(organizationId, updated.id);
}

async function deleteCampaign({ organizationId, campaignId, actorId }) {
  const campaign = await getCampaign({ organizationId, campaignId });
  if (!["DRAFT", "CANCELLED"].includes(campaign.status)) {
    throw campaignError("Only draft or cancelled campaigns can be deleted", 400, "CAMPAIGN_NOT_DELETABLE");
  }
  await repo.deleteCampaign(campaignId);
  return { deleted: true, id: campaignId };
}

async function addRecipients({ organizationId, campaignId, actorId, leadIds = [] }) {
  const campaign = await getCampaign({ organizationId, campaignId });
  if (["APPROVED", "SCHEDULED", "RUNNING", "COMPLETED", "CANCELLED"].includes(campaign.status)) {
    throw campaignError("Recipients cannot be changed in this campaign state", 400, "RECIPIENTS_LOCKED");
  }

  const uniqueIds = Array.from(new Set((leadIds || []).filter(Boolean)));
  const leads = await repo.findLeadContexts(organizationId, uniqueIds);
  const found = new Set(leads.map((lead) => lead.id));

  const existing = await repo.findRecipients(campaignId);
  const existingLeadIds = new Set(existing.map((recipient) => recipient.leadId));

  const toCreate = [];
  const skipped = [];

  for (const lead of leads) {
    if (existingLeadIds.has(lead.id)) {
      skipped.push({ leadId: lead.id, reason: "duplicate" });
      continue;
    }

    const verification = (lead.emailVerifications && lead.emailVerifications[0]) || null;
    const score = (lead.scores && lead.scores[0]) || null;

    const filtersPass =
      (campaign.minLeadScore === null || (score && score.totalScore >= campaign.minLeadScore)) &&
      (campaign.maxLeadScore === null || (score && score.totalScore <= campaign.maxLeadScore)) &&
      (!campaign.targetCategory || (score && score.category === campaign.targetCategory)) &&
      (!campaign.targetIndustry || (lead.industry && lead.industry.toLowerCase().includes(campaign.targetIndustry.toLowerCase()))) &&
      (!campaign.targetLocation || (lead.country && lead.country.toLowerCase().includes(campaign.targetLocation.toLowerCase())));

    if (!filtersPass) {
      skipped.push({ leadId: lead.id, reason: "filtered" });
      continue;
    }

    if (!hasEmail(lead.email)) {
      toCreate.push({
        organizationId,
        campaignId,
        leadId: lead.id,
        status: "EXCLUDED",
        exclusionReason: "invalid_email",
        addedById: actorId,
      });
      continue;
    }

    if (verification && verification.isDisposable) {
      toCreate.push({
        organizationId,
        campaignId,
        leadId: lead.id,
        status: "EXCLUDED",
        exclusionReason: "disposable_email",
        addedById: actorId,
      });
      continue;
    }

    toCreate.push({
      organizationId,
      campaignId,
      leadId: lead.id,
      status: "READY",
      addedById: actorId,
    });
  }

  if (toCreate.length) {
    await repo.createRecipients(toCreate);
  }

  for (const id of uniqueIds) {
    if (!found.has(id)) {
      skipped.push({ leadId: id, reason: "not_found" });
    }
  }

  await repo.createActivity({
    organizationId,
    campaignId,
    actorId,
    action: "RECIPIENTS_ADDED",
    description: `Added ${toCreate.length} recipient record(s).`,
    metadata: { requested: uniqueIds.length, created: toCreate.length, skipped },
  });

  const updated = await repo.findCampaign(organizationId, campaignId);
  return { campaign: updated, created: toCreate.length, skipped };
}

async function removeRecipient({ organizationId, campaignId, recipientId, actorId }) {
  const campaign = await getCampaign({ organizationId, campaignId });
  if (["APPROVED", "SCHEDULED", "RUNNING", "COMPLETED", "CANCELLED"].includes(campaign.status)) {
    throw campaignError("Recipients cannot be changed in this campaign state", 400, "RECIPIENTS_LOCKED");
  }
  const recipient = await repo.findRecipient(campaignId, recipientId);
  if (!recipient) throw campaignError("Recipient not found", 404, "RECIPIENT_NOT_FOUND");
  await repo.deleteRecipient(recipientId);
  await repo.createActivity({
    organizationId,
    campaignId,
    actorId,
    action: "RECIPIENT_REMOVED",
    description: "Recipient removed.",
    metadata: { recipientId, leadId: recipient.leadId },
  });
  return { deleted: true, id: recipientId };
}

async function previewCampaign({ organizationId, campaignId }) {
  const campaign = await getCampaign({ organizationId, campaignId });
  const recipients = await repo.findRecipients(campaignId);
  const ready = recipients.filter((recipient) => recipient.status === "READY");
  const excluded = recipients.filter((recipient) => recipient.status === "EXCLUDED");
  return {
    campaign,
    recipientCount: recipients.length,
    readyCount: ready.length,
    excludedCount: excluded.length,
    recipients: recipients.map((recipient) => ({
      id: recipient.id,
      leadId: recipient.leadId,
      name: [recipient.lead.firstName, recipient.lead.lastName].filter(Boolean).join(" ") || recipient.lead.companyName,
      companyName: recipient.lead.companyName,
      email: recipient.lead.email,
      status: recipient.status,
      exclusionReason: recipient.exclusionReason,
      score: recipient.lead.scores && recipient.lead.scores[0] ? recipient.lead.scores[0].totalScore : null,
      category: recipient.lead.scores && recipient.lead.scores[0] ? recipient.lead.scores[0].category : null,
    })),
  };
}

async function approveCampaign({ organizationId, campaignId, actorId, notes }) {
  const campaign = await getCampaign({ organizationId, campaignId });
  if (!["DRAFT", "READY_FOR_REVIEW"].includes(campaign.status)) {
    throw campaignError("Campaign is not ready for approval", 400, "INVALID_STATUS");
  }

  await repo.createApproval({
    organizationId,
    campaignId,
    approverId: actorId,
    decision: "APPROVED",
    notes: notes ? String(notes).trim() : null,
  });

  const updated = await repo.updateCampaign(campaignId, { status: "APPROVED" });
  await repo.createActivity({
    organizationId,
    campaignId,
    actorId,
    action: "CAMPAIGN_APPROVED",
    description: "Campaign approved.",
    metadata: { notes: notes || null },
  });
  return repo.findCampaign(organizationId, updated.id);
}

async function scheduleCampaign({ organizationId, campaignId, actorId, schedule }) {
  const campaign = await getCampaign({ organizationId, campaignId });
  if (campaign.status !== "APPROVED") {
    throw campaignError("Campaign must be approved before scheduling", 400, "NOT_APPROVED");
  }
  if (!campaign.recipients.some((recipient) => recipient.status === "READY")) {
    throw campaignError("Campaign has no ready recipients", 400, "NO_READY_RECIPIENTS");
  }

  const startDate = schedule.startDate ? new Date(schedule.startDate) : new Date();
  if (Number.isNaN(startDate.getTime())) {
    throw campaignError("Invalid start date", 400, "INVALID_START_DATE");
  }

  const createdSchedule = await repo.upsertSchedule({
    organizationId,
    campaignId,
    startDate,
    startTime: schedule.startTime || "09:00",
    timezone: schedule.timezone || campaign.timezone || "UTC",
    sendingDays: Array.isArray(schedule.sendingDays) ? schedule.sendingDays : ["MON", "TUE", "WED", "THU", "FRI"],
    dailyLimit: Number.isInteger(schedule.dailyLimit) ? schedule.dailyLimit : 50,
    intervalMinutes: Number.isInteger(schedule.intervalMinutes) ? schedule.intervalMinutes : 5,
    quietHoursStart: schedule.quietHoursStart || null,
    quietHoursEnd: schedule.quietHoursEnd || null,
  });

  const updated = await repo.updateCampaign(campaignId, { status: "SCHEDULED", timezone: createdSchedule.timezone });
  await repo.createActivity({
    organizationId,
    campaignId,
    actorId,
    action: "CAMPAIGN_SCHEDULED",
    description: "Campaign scheduled. No emails were sent.",
    metadata: { schedule: createdSchedule },
  });
  return repo.findCampaign(organizationId, updated.id);
}

async function pauseCampaign({ organizationId, campaignId, actorId }) {
  const campaign = await getCampaign({ organizationId, campaignId });
  if (!["SCHEDULED", "RUNNING"].includes(campaign.status)) {
    throw campaignError("Campaign cannot be paused in its current state", 400, "INVALID_STATUS");
  }
  const updated = await repo.updateCampaign(campaignId, { status: "PAUSED" });
  await repo.createActivity({
    organizationId,
    campaignId,
    actorId,
    action: "CAMPAIGN_PAUSED",
    description: "Campaign paused.",
    metadata: {},
  });
  return repo.findCampaign(organizationId, updated.id);
}

async function resumeCampaign({ organizationId, campaignId, actorId }) {
  const campaign = await getCampaign({ organizationId, campaignId });
  if (campaign.status !== "PAUSED") {
    throw campaignError("Campaign is not paused", 400, "INVALID_STATUS");
  }
  const nextStatus = campaign.schedule ? "SCHEDULED" : "APPROVED";
  const updated = await repo.updateCampaign(campaignId, { status: nextStatus });
  await repo.createActivity({
    organizationId,
    campaignId,
    actorId,
    action: "CAMPAIGN_RESUMED",
    description: "Campaign resumed.",
    metadata: { status: nextStatus },
  });
  return repo.findCampaign(organizationId, updated.id);
}

async function cancelCampaign({ organizationId, campaignId, actorId }) {
  const campaign = await getCampaign({ organizationId, campaignId });
  if (["COMPLETED", "CANCELLED"].includes(campaign.status)) {
    throw campaignError("Campaign is already finished", 400, "INVALID_STATUS");
  }
  const updated = await repo.updateCampaign(campaignId, { status: "CANCELLED" });
  await repo.createActivity({
    organizationId,
    campaignId,
    actorId,
    action: "CAMPAIGN_CANCELLED",
    description: "Campaign cancelled. No emails were sent.",
    metadata: {},
  });
  return repo.findCampaign(organizationId, updated.id);
}

module.exports = {
  CAMPAIGN_STATUSES,
  createCampaign,
  getCampaign,
  listCampaigns,
  updateCampaign,
  deleteCampaign,
  addRecipients,
  removeRecipient,
  previewCampaign,
  approveCampaign,
  scheduleCampaign,
  pauseCampaign,
  resumeCampaign,
  cancelCampaign,
};
