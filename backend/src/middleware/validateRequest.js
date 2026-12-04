const { z } = require("zod");

function validateRequest(schema) {
  return (req, res, next) => {
    try {
      const parsed = schema.parse({
        body: req.body,
        query: req.query,
        params: req.params,
      });
      req.validated = parsed;
      if (parsed.body !== undefined) req.body = parsed.body;
      if (parsed.query !== undefined) req.query = parsed.query;
      if (parsed.params !== undefined) req.params = parsed.params;
      next();
    } catch (err) {
      if (err && err.issues) {
        const errors = err.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        }));
        return res.status(400).json({
          success: false,
          message: "Validation failed",
          data: null,
          errors,
          timestamp: new Date().toISOString(),
        });
      }
      next(err);
    }
  };
}

module.exports = validateRequest;
module.exports.z = z;
