const express = require("express");
const authenticate = require("../../middleware/authenticate");
const asyncHandler = require("../../utils/asyncHandler");
const { ok } = require("../../utils/apiResponse");

const router = express.Router();
router.get("/me", authenticate, asyncHandler(async (req, res) => {
  return ok(res, { id: req.user.id, email: req.user.email });
}));
module.exports = router;
