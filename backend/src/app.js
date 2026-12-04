const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");
require("dotenv").config();

const authConfig = require("./config/auth.config").authConfig;
const csrfProtection = require("./middleware/csrf");

const app = express();

app.use(helmet());
app.use(express.json({
  limit: "1mb",
  verify: (req, _res, buf) => { req.rawBody = buf; },
}));
app.use(cookieParser());

const allowedOrigins = [authConfig.frontendUrl, "http://localhost:5173", "http://127.0.0.1:5173"].filter(Boolean)
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true)
    return cb(new Error("Not allowed by CORS"))
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
}));

app.use(csrfProtection);

// routes
app.use("/api/v1/auth", require("./modules/auth/auth.routes"));
app.use("/api/v1/users", require("./modules/users/users.routes"));
app.use("/api/v1/organizations", require("./modules/organizations/organizations.routes"));
app.use("/api/v1/invitations", require("./modules/invitations/invitations.routes"));
app.use("/api/v1/dashboard", require("./modules/dashboard/dashboard.routes"));
app.use("/api/v1/leads", require("./modules/verification/verification.routes").leadRouter);
app.use("/api/v1/leads", require("./modules/enrichment/enrichment.routes").leadRouter);
app.use("/api/v1/leads", require("./modules/leads/leads.routes"));
app.use("/api/v1/discovery", require("./modules/discovery/discovery.routes"));
app.use("/api/v1/enrichment", require("./modules/enrichment/enrichment.routes").router);
app.use("/api/v1/verification", require("./modules/verification/verification.routes").router);
app.use("/api/v1/scoring", require("./modules/scoring/scoring.routes"));
app.use("/api/v1/ai-email", require("./modules/aiEmail/aiEmail.routes"));
app.use("/api/ai-email", require("./modules/aiEmail/aiEmail.routes"));
app.use("/api/v1/email", require("./modules/emailDelivery/emailDelivery.routes"));
app.use("/api/email", require("./modules/emailDelivery/emailDelivery.routes"));
app.use("/api/v1/analytics", require("./modules/analytics/analytics.routes"));
app.use("/api/analytics", require("./modules/analytics/analytics.routes"));
app.use("/api/v1/inbox", require("./modules/inbox/inbox.routes"));
app.use("/api/inbox", require("./modules/inbox/inbox.routes"));
app.use("/api/v1/workflows", require("./modules/workflows/workflows.routes"));
app.use("/api/workflows", require("./modules/workflows/workflows.routes"));
app.use("/api/v1/workflow-executions", require("./modules/workflows/workflowExecutions.routes"));
app.use("/api/workflow-executions", require("./modules/workflows/workflowExecutions.routes"));
app.use("/api/v1/proposals", require("./modules/proposals/proposals.routes"));
app.use("/api/proposals", require("./modules/proposals/proposals.routes"));
app.use("/api/v1/invoices", require("./modules/invoices/invoices.routes"));
app.use("/api/invoices", require("./modules/invoices/invoices.routes"));
app.use("/api/v1/payments", require("./modules/invoices/payments.routes"));
app.use("/api/payments", require("./modules/invoices/payments.routes"));
app.use("/api/v1/customer", require("./modules/customerPortal/customerPortal.routes").router);
app.use("/api/customer", require("./modules/customerPortal/customerPortal.routes").router);
app.use("/api/v1/customer-portal", require("./modules/customerPortal/customerPortal.routes").internalRouter);
app.use("/api/v1/billing", require("./modules/billing/billing.routes"));
app.use("/api/billing", require("./modules/billing/billing.routes"));
app.use("/api/v1/admin", require("./modules/admin/admin.routes"));
app.use("/api/admin", require("./modules/admin/admin.routes"));
app.use("/api/v1/organization", require("./modules/organizationSettings/organizationSettings.routes"));
app.use("/api/organization", require("./modules/organizationSettings/organizationSettings.routes"));
app.use("/api/v1", require("./modules/sales/sales.routes"));
app.use("/api", require("./modules/sales/sales.routes"));
app.use("/api/v1/ai-classification", require("./modules/aiClassification/aiClassification.routes"));
app.use("/api/ai-classification", require("./modules/aiClassification/aiClassification.routes"));
app.use("/api/v1/ai-assistant", require("./modules/aiAssistant/aiAssistant.routes"));
app.use("/api/ai-assistant", require("./modules/aiAssistant/aiAssistant.routes"));
app.use("/api/v1/followups", require("./modules/followups/followups.routes").router);
app.use("/api/followups", require("./modules/followups/followups.routes").router);
app.use("/api/v1/leads", require("./modules/followups/followups.routes").leadRouter);
app.use("/api/v1/campaigns", require("./modules/campaigns/campaigns.routes"));
app.use("/api/campaigns", require("./modules/campaigns/campaigns.routes"));
app.use("/api/scoring", require("./modules/scoring/scoring.routes"));

// health
app.get("/api/v1/health", (req, res) => res.json({ success: true, message: "ok", data: null, errors: null, timestamp: new Date().toISOString() }));

// error handler
app.use((err, req, res, next) => {
  const status = err.status || 500;
  // Never echo stack traces or secrets to clients.
  // eslint-disable-next-line no-console
  if (process.env.NODE_ENV !== "test") console.error(err);
  if (status >= 500 && process.env.NODE_ENV !== "test") {
    const { recordHealthEvent } = require("./services/health.service");
    recordHealthEvent({
      component: "api",
      status: "ERROR",
      message: String(err.message || "Internal server error").slice(0, 300),
      metadata: { method: req.method, path: req.path, status },
    }).catch(() => {});
  }
  res.status(status).json({
    success: false,
    message: status >= 500 ? "Internal server error" : err.message || "Request failed",
    data: null,
    errors: err.code ? [{ code: err.code }] : null,
    timestamp: new Date().toISOString(),
  });
});

module.exports = app;
