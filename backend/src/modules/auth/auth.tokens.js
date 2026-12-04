const jwt = require("jsonwebtoken");
const { authConfig } = require("../../config/auth.config");

function createAccessToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, status: user.status },
    authConfig.jwtSecret,
    { expiresIn: authConfig.jwtAccessExpires }
  );
}

module.exports = { createAccessToken };
