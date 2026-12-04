const express = require("express");
const authenticate = require("../../middleware/authenticate");
const ctrl = require("./invitations.controller");

const router = express.Router();

router.get("/:token", ctrl.getInvitation);
router.post("/:token/accept", authenticate, ctrl.acceptInvitation);
router.post("/:token/decline", authenticate, ctrl.declineInvitation);

module.exports = router;
