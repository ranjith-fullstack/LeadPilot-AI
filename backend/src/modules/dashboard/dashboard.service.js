const repo = require("./dashboard.repository");
function parseDate(s) {
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function bucketByDay(leads) {
  const map = new Map();
  for (const l of leads) {
    const key = l.createdAt.toISOString().slice(0, 10);
    map.set(key, (map.get(key) || 0) + 1);
  }
  return Array.from(map.entries()).map(([date, count]) => ({ date, count })).sort((a, b) => a.date.localeCompare(b.date));
}

async function getSummary({ organizationId, from, to, ownerId, source, status }) {
  const fromDate = parseDate(from) || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const toDate = parseDate(to) || new Date();
  if (fromDate > toDate) throw Object.assign(new Error("Invalid date range"), { status: 400 });

  const periodMs = toDate.getTime() - fromDate.getTime();
  const prevFrom = new Date(fromDate.getTime() - periodMs);
  const prevTo = new Date(fromDate.getTime() - 1);

  const totalLeads = await repo.countLeads(organizationId, ownerId ? { ownerId } : {});
  // apply source/status to total? spec: total leads active belonging to org. Keep org-level.
  const newLeads = await repo.countLeadsCreatedInRange(organizationId, fromDate, toDate, ownerId, source, status);
  const prevNewLeads = await repo.countLeadsCreatedInRange(organizationId, prevFrom, prevTo, ownerId, source, status);
  const verifiedLeads = await repo.countVerified(organizationId, fromDate, toDate);
  const prevVerified = await repo.countVerified(organizationId, prevFrom, prevTo);
  const qualifiedLeads = await repo.countQualified(organizationId, fromDate, toDate);
  const prevQualified = await repo.countQualified(organizationId, prevFrom, prevTo);

  function pct(curr, prev) {
    if (prev === 0) return curr > 0 ? 100 : 0;
    return Math.round(((curr - prev) / prev) * 100);
  }

  return {
    totalLeads,
    newLeads,
    verifiedLeads,
    qualifiedLeads,
    activeCampaigns: null,
    emailsSent: null,
    repliesReceived: null,
    wonOpportunities: null,
    comparison: {
      newLeads: { current: newLeads, previous: prevNewLeads, change: pct(newLeads, prevNewLeads) },
      verifiedLeads: { current: verifiedLeads, previous: prevVerified, change: pct(verifiedLeads, prevVerified) },
      qualifiedLeads: { current: qualifiedLeads, previous: prevQualified, change: pct(qualifiedLeads, prevQualified) },
    },
    range: { from: fromDate.toISOString(), to: toDate.toISOString() },
  };
}

async function getLeadTrends({ organizationId, from, to, ownerId, source, status }) {
  const fromDate = parseDate(from) || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const toDate = parseDate(to) || new Date();
  if (fromDate > toDate) throw Object.assign(new Error("Invalid date range"), { status: 400 });
  const leads = await repo.leadTrends(organizationId, fromDate, toDate, ownerId, source, status);
  return bucketByDay(leads);
}

async function getLeadSources({ organizationId, from, to }) {
  const fromDate = parseDate(from) || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const toDate = parseDate(to) || new Date();
  if (fromDate > toDate) throw Object.assign(new Error("Invalid date range"), { status: 400 });
  const groups = await repo.leadSources(organizationId, fromDate, toDate);
  return groups.map((g) => ({ source: g.source || "Unknown", count: g._count._all }));
}

async function getLeadStatus({ organizationId, from, to }) {
  const fromDate = parseDate(from) || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const toDate = parseDate(to) || new Date();
  if (fromDate > toDate) throw Object.assign(new Error("Invalid date range"), { status: 400 });
  const groups = await repo.leadStatus(organizationId, fromDate, toDate);
  return groups.map((g) => ({ status: g.status, count: g._count._all }));
}

async function getPipelineSummary() {
  return { available: false, reason: "Deal module not implemented" };
}

async function getRecentActivity({ organizationId, limit = 20, offset = 0 }) {
  const [items, total] = await Promise.all([
    repo.recentActivity(organizationId, limit, offset),
    repo.countActivity(organizationId),
  ]);
  return {
    items: items.map((a) => ({
      id: a.id,
      action: a.action,
      resourceType: a.resourceType,
      resourceId: a.resourceId,
      createdAt: a.createdAt,
      actor: a.actor ? { id: a.actor.id, firstName: a.actor.firstName, lastName: a.actor.lastName } : null,
      metadata: a.metadata,
    })),
    total,
    limit,
    offset,
  };
}

async function getUpcomingFollowups() {
  return { available: false, reason: "Follow-up module not implemented", items: [] };
}

async function getRecentLeads({ organizationId, limit = 10, ownerId, source, status }) {
  const leads = await repo.recentLeads(organizationId, limit, ownerId, source, status);
  return leads.map((l) => ({
    id: l.id,
    firstName: l.firstName,
    lastName: l.lastName,
    email: l.email,
    status: l.status,
    source: l.source,
    score: l.score,
    ownerId: l.ownerId,
    owner: l.owner ? { id: l.owner.id, firstName: l.owner.firstName, lastName: l.owner.lastName } : null,
    createdAt: l.createdAt,
  }));
}

module.exports = {
  getSummary,
  getLeadTrends,
  getLeadSources,
  getLeadStatus,
  getPipelineSummary,
  getRecentActivity,
  getUpcomingFollowups,
  getRecentLeads,
};
