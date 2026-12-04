const prisma = require("../../../lib/prisma");

/**
 * Marks discovery results that look like records already present in the
 * organization, or like earlier entries in the same batch. Nothing is merged:
 * the caller always receives an explicit status, reason and confidence.
 */
async function checkDuplicates(organizationId, results) {
  const leads = await prisma.lead.findMany({
    where: { organizationId, deletedAt: null },
    select: { id: true, email: true, domain: true, companyName: true, city: true, phone: true },
  });

  const seenDomains = new Map();
  const seenEmails = new Map();
  const seenPhones = new Map();
  const seenNameLoc = new Map();
  const output = [];

  for (const result of results) {
    let status = "NEW";
    let reason = null;
    let confidence = 0;

    const email = result.publicEmail ? result.publicEmail.toLowerCase() : null;
    const domain = result.domain ? result.domain.toLowerCase() : null;
    const phone = result.publicPhone || null;
    const nameLoc = result.businessName
      ? `${result.businessName.toLowerCase()}|${(result.city || "").toLowerCase()}`
      : null;

    for (const lead of leads) {
      if (email && lead.email && email === lead.email.toLowerCase()) {
        status = "DUPLICATE";
        reason = "public email matches an existing lead";
        confidence = 0.95;
        break;
      }
      if (domain && lead.domain && domain === lead.domain.toLowerCase()) {
        status = "DUPLICATE";
        reason = "website domain matches an existing lead";
        confidence = 0.9;
        break;
      }
      if (phone && lead.phone && phone === lead.phone) {
        status = "DUPLICATE";
        reason = "public phone matches an existing lead";
        confidence = 0.85;
        break;
      }
      if (
        nameLoc &&
        nameLoc === `${(lead.companyName || "").toLowerCase()}|${(lead.city || "").toLowerCase()}` &&
        result.businessName
      ) {
        status = "DUPLICATE";
        reason = "business name and city match an existing lead";
        confidence = 0.7;
        break;
      }
    }

    if (status === "NEW") {
      if (domain && seenDomains.has(domain)) {
        status = "DUPLICATE";
        reason = "website domain matches an earlier result in this job";
        confidence = 0.85;
      } else if (email && seenEmails.has(email)) {
        status = "DUPLICATE";
        reason = "public email matches an earlier result in this job";
        confidence = 0.9;
      } else if (phone && seenPhones.has(phone)) {
        status = "DUPLICATE";
        reason = "public phone matches an earlier result in this job";
        confidence = 0.8;
      } else if (nameLoc && seenNameLoc.has(nameLoc)) {
        status = "DUPLICATE";
        reason = "business name and city match an earlier result in this job";
        confidence = 0.65;
      }
    }

    if (domain) seenDomains.set(domain, true);
    if (email) seenEmails.set(email, true);
    if (phone) seenPhones.set(phone, true);
    if (nameLoc) seenNameLoc.set(nameLoc, true);

    output.push({
      ...result,
      duplicateStatus: status,
      duplicateReason: reason,
      duplicateConfidence: status === "DUPLICATE" ? confidence : 0,
    });
  }

  return output;
}

module.exports = { checkDuplicates };
