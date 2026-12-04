const prisma = require("../../lib/prisma");

const workflowsRepository = {
  prisma,
  listWorkflows: (organizationId) => prisma.workflow.findMany({ where: { organizationId }, orderBy: { updatedAt: "desc" } }),
  findWorkflow: (organizationId, id) => prisma.workflow.findFirst({ where: { id, organizationId }, include: { nodes: true, connections: true, triggers: true } }),
  createWorkflow: (data) => prisma.workflow.create({ data }),
  updateWorkflow: (id, data) => prisma.workflow.update({ where: { id }, data }),
  deleteWorkflow: (id) => prisma.workflow.delete({ where: { id } }),
  createNode: (data) => prisma.workflowNode.create({ data }),
  updateNode: (id, data) => prisma.workflowNode.update({ where: { id }, data }),
  deleteNodes: (workflowId) => prisma.workflowNode.deleteMany({ where: { workflowId } }),
  createConnection: (data) => prisma.workflowConnection.create({ data }),
  deleteConnections: (workflowId) => prisma.workflowConnection.deleteMany({ where: { workflowId } }),
  createVersion: (data) => prisma.workflowVersion.create({ data }),
  listVersions: (workflowId) => prisma.workflowVersion.findMany({ where: { workflowId }, orderBy: { version: "desc" } }),
  createExecution: (data) => prisma.workflowExecution.create({ data }),
  updateExecution: (id, data) => prisma.workflowExecution.update({ where: { id }, data }),
  findExecution: (organizationId, id) => prisma.workflowExecution.findFirst({ where: { id, organizationId }, include: { steps: { include: { node: true }, orderBy: { createdAt: "asc" } } } }),
  listExecutions: (organizationId, workflowId) => prisma.workflowExecution.findMany({ where: { organizationId, workflowId }, orderBy: { createdAt: "desc" }, take: 50 }),
  createStep: (data) => prisma.workflowExecutionStep.create({ data }),
  updateStep: (id, data) => prisma.workflowExecutionStep.update({ where: { id }, data }),
  createApproval: (data) => prisma.workflowApproval.create({ data }),
};

module.exports = workflowsRepository;
module.exports.prisma = prisma;
