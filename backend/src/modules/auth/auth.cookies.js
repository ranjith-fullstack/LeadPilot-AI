const { authConfig } = require("../../config/auth.config");

function setRefreshCookie(res, token) {
  res.cookie("refreshToken", token, {
    httpOnly: true,
    secure: authConfig.cookieSecure,
    sameSite: authConfig.cookieSameSite,
    path: "/api/v1/auth",
    maxAge: authConfig.refreshTokenExpiresMs,
  });
}

function clearRefreshCookie(res) {
  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: authConfig.cookieSecure,
    sameSite: authConfig.cookieSameSite,
    path: "/api/v1/auth",
  });
}

function setCsrfCookie(res, token) {
  res.cookie("csrfToken", token, {
    httpOnly: false,
    secure: authConfig.cookieSecure,
    sameSite: authConfig.cookieSameSite,
    path: "/",
    maxAge: 24 * 60 * 60 * 1000,
  });
}

module.exports = { setRefreshCookie, clearRefreshCookie, setCsrfCookie };
