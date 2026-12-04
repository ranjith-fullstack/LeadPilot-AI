const prisma = require("../../lib/prisma");

const leadsRepository = {
  prisma,
  create: (data) => prisma.lead.create({ data, include: { owner: true, tagAssignments: { include: { tag: true } } } }),
  findById: (id) => prisma.lead.findUnique({ where: { id }, include: { owner: true, tagAssignments: { include: { tag: true } }, notes: { include: { author: true }, orderBy: { createdAt: "desc" } }, activities: { include: { actor: true }, orderBy: { createdAt: "desc" }, take: 20 } } }),
  update: (id, data) => prisma.lead.update({ where: { id }, data, include: { owner: true, tagAssignments: { include: { tag: true } } } }),
  softDelete: (id) => prisma.lead.update({ where: { id }, data: { deletedAt: new Date() } }),
  restore: (id) => prisma.lead.update({ where: { id }, data: { deletedAt: null } }),

  list: (where, orderBy, skip, take) => prisma.lead.findMany({ where, orderBy, skip, take, include: { owner: true, tagAssignments: { include: { tag: true } } } }),
  count: (where) => prisma.lead.count({ where }),

  findDuplicates: (orgId, { email, domain, companyName, city, phone }) => {
    const or = [];
    if (email) or.push({ email: { equals: email, mode: "insensitive" } });
    if (domain) or.push({ domain: { equals: domain, mode: "insensitive" } });
    if (companyName && city) or.push({ AND: [{ companyName: { equals: companyName, mode: "insensitive" } }, { city: { equals: city, mode: "insensitive" } }] });
    if (phone) or.push({ phone });
    if (or.length === 0) return Promise.resolve([]);
    return prisma.lead.findMany({ where: { organizationId: orgId, deletedAt: null, OR: or }, include: { owner: true }, take: 20 });
  },

  // notes
  createNote: (data) => prisma.leadNote.create({ data, include: { author: true } }),
  findNote: (id) => prisma.leadNote.findUnique({ where: { id }, include: { author: true } }),
  updateNote: (id, data) => prisma.leadNote.update({ where: { id }, data, include: { author: true } }),
  deleteNote: (id) => prisma.leadNote.delete({ where: { id } }),
  listNotes: (leadId) => prisma.leadNote.findMany({ where: { leadId }, include: { author: true }, orderBy: { createdAt: "desc" } }),

  // tags
  listTags: (orgId) => prisma.leadTag.findMany({ where: { organizationId: orgId }, orderBy: { name: "asc" } }),
  createTag: (data) => prisma.leadTag.create({ data }),
  findTag: (id) => prisma.leadTag.findUnique({ where: { id } }),
  updateTag: (id, data) => prisma.leadTag.update({ where: { id }, data }),
  deleteTag: (id) => prisma.leadTag.delete({ where: { id } }),
  findTagByName: (orgId, name) => prisma.leadTag.findUnique({ where: { organizationId_name: { organizationId: orgId, name } } }),
  assignTag: (data) => prisma.leadTagAssignment.create({ data }),
  unassignTag: (leadId, tagId) => prisma.leadTagAssignment.delete({ where: { leadId_tagId: { leadId, tagId } } }),
  listTagAssignments: (leadId) => prisma.leadTagAssignment.findMany({ where: { leadId }, include: { tag: true } }),

  // activities
  createActivity: (data) => prisma.leadActivity.create({ data }),

  // import jobs
  createImportJob: (data) => prisma.leadImportJob.create({ data }),
  findImportJob: (id) => prisma.leadImportJob.findUnique({ where: { id } }),
  updateImportJob: (id, data) => prisma.leadImportJob.update({ where: { id }, data }),
};

module.exports = leadsRepository;
module.exports.prisma = prisma;
