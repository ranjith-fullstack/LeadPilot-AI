const asyncHandler = require("../../utils/asyncHandler");
const { ok, fail } = require("../../utils/apiResponse");
const invitationService = require("./invitations.service");
const authRepo = require("../auth/auth.repository");

const getInvitation = asyncHandler(async (req, res) => {
  const inv = await invitationService.getInvitationByToken(req.params.token);
  if (!inv) return fail(res, 404, "Invitation not found");
  return ok(res, {
    id: inv.id,
    organizationId: inv.organizationId,
    email: inv.email,
    role: inv.role,
    status: inv.status,
    expiresAt: inv.expiresAt,
  });
});

const acceptInvitation = asyncHandler(async (req, res) => {
  try {
    const inv = await invitationService.acceptInvitation({
      token: req.params.token,
      userId: req.userId,
      userEmail: req.user.email,
    });
    return ok(res, { invitation: inv }, "Invitation accepted");
  } catch (e) {
    return fail(res, e.status || 400, e.message);
  }
});

const declineInvitation = asyncHandler(async (req, res) => {
  try {
    const inv = await invitationService.declineInvitation({
      token: req.params.token,
      userId: req.userId,
      userEmail: req.user.email,
    });
    return ok(res, { invitation: inv }, "Invitation declined");
  } catch (e) {
    return fail(res, e.status || 400, e.message);
  }
});

module.exports = { getInvitation, acceptInvitation, declineInvitation };
