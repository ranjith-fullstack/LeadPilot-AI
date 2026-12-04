const prisma = require("../../../lib/prisma");

/**
 * Only these lead columns may ever be written by enrichment. Keeping the map
 * explicit prevents a crafted field name from mutating an unrelated column.
 */
const LEAD_FIELD_MAP = {
  websiteTitle: "websiteTitle",
  metaDescription: "metaDescription",
  websiteLanguage: "websiteLanguage",
  canonicalUrl: "canonicalUrl",
  contactPageUrl: "contactPageUrl",
  socialUrls: "socialUrls",
  companyDescription: "companyDescription",
  industry: "industry",
  businessCategory: "businessCategory",
  address: "address",
  phone: "phone",
  email: "email",
};

function coerceValue(fieldName, value) {
  if (fieldName === "socialUrls") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(String).slice(0, 20) : [];
    } catch {
      return [];
    }
  }
  return value === null || value === undefined ? null : String(value);
}

function isDecidable(record) {
  return record && record.verificationStatus === "PENDING";
}

/**
 * Accepting a suggestion is always an explicit user action. The lead update,
 * the record decision and the activity trail are committed together, and the
 * previous value is preserved on the enrichment record for audit.
 */
async function acceptRecord(recordId, { organizationId, actorId }) {
  return prisma.$transaction(async (tx) => {
    const record = await tx.enrichmentRecord.findFirst({
      where: { id: recordId, organizationId },
    });
    if (!record) throw Object.assign(new Error("Enrichment suggestion not found"), { status: 404 });
    if (!isDecidable(record)) {
      throw Object.assign(new Error("This suggestion has already been decided"), { status: 409 });
    }

    const column = LEAD_FIELD_MAP[record.fieldName];
    if (!column) {
      throw Object.assign(new Error(`Field ${record.fieldName} cannot be applied to a lead`), { status: 400 });
    }

    const lead = await tx.lead.findFirst({
      where: { id: record.leadId, organizationId, deletedAt: null },
    });
    if (!lead) throw Object.assign(new Error("Lead not found"), { status: 404 });

    const value = coerceValue(record.fieldName, record.newValue);
    if (record.fieldName === "socialUrls" && value.length === 0) {
      throw Object.assign(new Error("The social URL suggestion is empty"), { status: 400 });
    }

    const updatedLead = await tx.lead.update({
      where: { id: lead.id },
      data: { [column]: value },
    });

    const updatedRecord = await tx.enrichmentRecord.update({
      where: { id: record.id },
      data: {
        verificationStatus: "ACCEPTED",
        acceptedAt: new Date(),
        acceptedById: actorId,
      },
    });

    await tx.leadActivity.create({
      data: {
        organizationId,
        leadId: lead.id,
        actorId,
        action: "ENRICHMENT_FIELD_ACCEPTED",
        description: `Accepted enrichment for ${record.fieldName}`,
        metadata: {
          recordId: record.id,
          fieldName: record.fieldName,
          oldValue: record.oldValue,
          newValue: record.newValue,
          sourceUrl: record.sourceUrl,
        },
      },
    });

    return { record: updatedRecord, lead: updatedLead };
  });
}

async function rejectRecord(recordId, { organizationId, actorId, reason = null }) {
  return prisma.$transaction(async (tx) => {
    const record = await tx.enrichmentRecord.findFirst({
      where: { id: recordId, organizationId },
    });
    if (!record) throw Object.assign(new Error("Enrichment suggestion not found"), { status: 404 });
    if (!isDecidable(record)) {
      throw Object.assign(new Error("This suggestion has already been decided"), { status: 409 });
    }

    const updatedRecord = await tx.enrichmentRecord.update({
      where: { id: record.id },
      data: { verificationStatus: "REJECTED" },
    });

    await tx.leadActivity.create({
      data: {
        organizationId,
        leadId: record.leadId,
        actorId,
        action: "ENRICHMENT_FIELD_REJECTED",
        description: `Rejected enrichment for ${record.fieldName}`,
        metadata: {
          recordId: record.id,
          fieldName: record.fieldName,
          sourceUrl: record.sourceUrl,
          reason,
        },
      },
    });

    return { record: updatedRecord };
  });
}

async function bulkAccept(recordIds, { organizationId, actorId }) {
  const results = [];
  for (const recordId of recordIds) {
    try {
      await acceptRecord(recordId, { organizationId, actorId });
      results.push({ recordId, accepted: true });
    } catch (error) {
      results.push({
        recordId,
        accepted: false,
        status: error.status || 500,
        message: error.message || "Suggestion could not be accepted",
      });
    }
  }

  const accepted = results.filter((result) => result.accepted).length;
  return {
    accepted,
    failed: results.length - accepted,
    results,
  };
}

module.exports = {
  LEAD_FIELD_MAP,
  acceptRecord,
  rejectRecord,
  bulkAccept,
  coerceValue,
};
