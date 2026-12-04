-- CreateEnum
CREATE TYPE "LeadEngagementEventType" AS ENUM ('EMAIL_SENT', 'EMAIL_DELIVERED', 'EMAIL_BOUNCED', 'EMAIL_FAILED', 'EMAIL_UNSUBSCRIBED', 'EMAIL_COMPLAINT', 'REPLY_RECORDED', 'MANUAL_REPLY', 'LEAD_CONVERTED', 'FOLLOW_UP_SCHEDULED', 'FOLLOW_UP_SENT', 'FOLLOW_UP_SKIPPED');

-- CreateTable
CREATE TABLE "campaign_analytics" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "total_recipients" INTEGER NOT NULL DEFAULT 0,
    "queued_count" INTEGER NOT NULL DEFAULT 0,
    "sent_count" INTEGER NOT NULL DEFAULT 0,
    "delivered_count" INTEGER NOT NULL DEFAULT 0,
    "bounced_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "suppressed_count" INTEGER NOT NULL DEFAULT 0,
    "unsubscribe_count" INTEGER NOT NULL DEFAULT 0,
    "complaint_count" INTEGER NOT NULL DEFAULT 0,
    "reply_count" INTEGER NOT NULL DEFAULT 0,
    "delivery_rate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "bounce_rate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "failure_rate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unsubscribe_rate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "complaint_rate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campaign_analytics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_daily_stats" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "campaign_id" UUID,
    "date" DATE NOT NULL,
    "queued_count" INTEGER NOT NULL DEFAULT 0,
    "sent_count" INTEGER NOT NULL DEFAULT 0,
    "delivered_count" INTEGER NOT NULL DEFAULT 0,
    "bounced_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "unsubscribe_count" INTEGER NOT NULL DEFAULT 0,
    "complaint_count" INTEGER NOT NULL DEFAULT 0,
    "reply_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_daily_stats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follow_up_rules" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "created_by_id" UUID,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "trigger" TEXT NOT NULL DEFAULT 'EMAIL_SENT',
    "delay_days" INTEGER NOT NULL DEFAULT 3,
    "max_follow_ups" INTEGER NOT NULL DEFAULT 1,
    "business_days_only" BOOLEAN NOT NULL DEFAULT true,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "quiet_hours_start" TEXT,
    "quiet_hours_end" TEXT,
    "stop_on_reply" BOOLEAN NOT NULL DEFAULT true,
    "stop_on_unsubscribe" BOOLEAN NOT NULL DEFAULT true,
    "stop_on_bounce" BOOLEAN NOT NULL DEFAULT true,
    "stop_on_complaint" BOOLEAN NOT NULL DEFAULT true,
    "stop_on_converted" BOOLEAN NOT NULL DEFAULT true,
    "require_approval" BOOLEAN NOT NULL DEFAULT true,
    "auto_send" BOOLEAN NOT NULL DEFAULT false,
    "email_type" TEXT,
    "tone" TEXT,
    "language" TEXT,
    "sender_identity" TEXT,
    "custom_instructions" TEXT,
    "template_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "follow_up_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follow_up_executions" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "rule_id" UUID NOT NULL,
    "campaign_id" UUID,
    "job_id" UUID,
    "lead_id" UUID NOT NULL,
    "recipient_id" UUID,
    "follow_up_number" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "scheduled_for" TIMESTAMP(3) NOT NULL,
    "executed_at" TIMESTAMP(3),
    "skip_reason" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "draft_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "follow_up_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_engagement_events" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "type" "LeadEngagementEventType" NOT NULL,
    "source" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_engagement_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "campaign_analytics_campaign_id_key" ON "campaign_analytics"("campaign_id");

-- CreateIndex
CREATE INDEX "campaign_analytics_organization_id_campaign_id_idx" ON "campaign_analytics"("organization_id", "campaign_id");

-- CreateIndex
CREATE INDEX "campaign_daily_stats_organization_id_date_idx" ON "campaign_daily_stats"("organization_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "campaign_daily_stats_organization_id_campaign_id_date_key" ON "campaign_daily_stats"("organization_id", "campaign_id", "date");

-- CreateIndex
CREATE INDEX "follow_up_rules_organization_id_enabled_idx" ON "follow_up_rules"("organization_id", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "follow_up_executions_idempotency_key_key" ON "follow_up_executions"("idempotency_key");

-- CreateIndex
CREATE INDEX "follow_up_executions_organization_id_status_scheduled_for_idx" ON "follow_up_executions"("organization_id", "status", "scheduled_for");

-- CreateIndex
CREATE INDEX "follow_up_executions_organization_id_lead_id_idx" ON "follow_up_executions"("organization_id", "lead_id");

-- CreateIndex
CREATE INDEX "lead_engagement_events_organization_id_lead_id_created_at_idx" ON "lead_engagement_events"("organization_id", "lead_id", "created_at");

-- CreateIndex
CREATE INDEX "lead_engagement_events_organization_id_type_idx" ON "lead_engagement_events"("organization_id", "type");

-- AddForeignKey
ALTER TABLE "campaign_analytics" ADD CONSTRAINT "campaign_analytics_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_analytics" ADD CONSTRAINT "campaign_analytics_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_daily_stats" ADD CONSTRAINT "campaign_daily_stats_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_daily_stats" ADD CONSTRAINT "campaign_daily_stats_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_up_rules" ADD CONSTRAINT "follow_up_rules_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_up_executions" ADD CONSTRAINT "follow_up_executions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_up_executions" ADD CONSTRAINT "follow_up_executions_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_up_executions" ADD CONSTRAINT "follow_up_executions_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_engagement_events" ADD CONSTRAINT "lead_engagement_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_engagement_events" ADD CONSTRAINT "lead_engagement_events_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
