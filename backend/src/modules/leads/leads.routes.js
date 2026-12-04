const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const {
  createLeadSchema, updateLeadSchema, listLeadsSchema, noteSchema, tagSchema,
  mergeSchema, bulkSchema, importSchema,
} = require("./leads.validation");
const ctrl = require("./leads.controller");

const router = express.Router();
router.use(authenticate);

// Collection
router.post("/", validateRequest(createLeadSchema), ctrl.createLead);
router.get("/", validateRequest(listLeadsSchema), ctrl.listLeads);
router.get("/duplicates", ctrl.duplicates);
router.get("/export", ctrl.exportLeads);

// Tags (org-level via query)
router.get("/tags", ctrl.listTags);
router.post("/tags", validateRequest(tagSchema), ctrl.createTag);
router.patch("/tags/:tagId", validateRequest(tagSchema), ctrl.updateTag);
router.delete("/tags/:tagId", ctrl.deleteTag);

// Import
router.post("/import/preview", validateRequest(importSchema), ctrl.importPreview);
router.post("/import/commit", validateRequest(importSchema), ctrl.importCommit);
router.get("/import/:jobId", ctrl.getImportJob);

// Bulk
router.post("/bulk/status", validateRequest(bulkSchema), ctrl.bulkStatus);
router.post("/bulk/assign", validateRequest(bulkSchema), ctrl.bulkAssign);
router.post("/bulk/delete", validateRequest(bulkSchema), ctrl.bulkDelete);
router.post("/bulk/tags", validateRequest(bulkSchema), ctrl.bulkTags);

// Single lead
router.get("/:leadId", ctrl.getLead);
router.patch("/:leadId", validateRequest(updateLeadSchema), ctrl.updateLead);
router.delete("/:leadId", ctrl.deleteLead);
router.post("/:leadId/restore", ctrl.restoreLead);

// Merge
router.post("/:leadId/merge-preview", validateRequest(mergeSchema), ctrl.mergePreview);
router.post("/:leadId/merge", validateRequest(mergeSchema), ctrl.mergeLeads);

// Notes
router.get("/:leadId/notes", ctrl.listNotes);
router.post("/:leadId/notes", validateRequest(noteSchema), ctrl.createNote);
router.patch("/:leadId/notes/:noteId", validateRequest(noteSchema), ctrl.updateNote);
router.delete("/:leadId/notes/:noteId", ctrl.deleteNote);

// Tags on lead
router.post("/:leadId/tags/:tagId", ctrl.assignTag);
router.delete("/:leadId/tags/:tagId", ctrl.unassignTag);

module.exports = router;
