function apiResponse(res, status, success, data = null, message = null, errors = null) {
  return res.status(status).json({
    success,
    message,
    data,
    errors,
    timestamp: new Date().toISOString(),
  });
}

const ok = (res, data = null, message = "OK", status = 200) =>
  apiResponse(res, status, true, data, message, null);
const created = (res, data = null, message = "Created") =>
  apiResponse(res, 201, true, data, message, null);
const fail = (res, status, message, errors = null) =>
  apiResponse(res, status, false, null, message, errors);

module.exports = { apiResponse, ok, created, fail };
