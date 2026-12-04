-- CreateEnum
CREATE TYPE "EmailDraftStatus" AS ENUM ('DRAFT', 'REVIEWED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "EmailGenerationMethod" AS ENUM ('RULE_BASED', 'AI_ASSISTED');

-- CreateEnum
CREATE TYPE "EmailTone" AS ENUM ('PROFESSIONAL', 'FRIENDLY', 'CONSULTATIVE');

-- CreateEnum
CREATE TYPE "EmailLength" AS ENUM ('SHORT', 'MEDIUM', 'DETAILED');

-- CreateEnum
CREATE TYPE "EmailVariationType" AS ENUM ('DIRECT_CONCISE', 'PERSONALIZED_CONSULTATIVE', 'FRIENDLY_CONVERSATIONAL');

-- CreateEnum
CREATE TYPE "EmailType" AS ENUM ('WEBSITE_DEVELOPMENT', 'WEBSITE_REDESIGN', 'SEO', 'AI_AUTOMATION', 'CRM_AUTOMATION', 'GENERAL_INTRODUCTION', 'FOLLOW_UP', 'CUSTOM');

-- CreateTable
CREATE TABLE "email_generation_settings" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "default_tone" "EmailTone" NOT NULL DEFAULT 'PROFESSIONAL',
    "default_length" "EmailLength" NOT NULL DEFAULT 'MEDIUM',
    "default_language" TEXT NOT NULL DEFAULT 'English',
    "default_service_type" "EmailType" NOT NULL DEFAULT 'GENERAL_INTRODUCTION',
    "default_cta_style" TEXT NOT NULL DEFAULT 'reply',
    "sender_identity" TEXT,
    "custom_instructions" TEXT,
    "preferred_model" TEXT,
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_generation_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_templates" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "tone" "EmailTone" NOT NULL DEFAULT 'PROFESSIONAL',
    "length" "EmailLength" NOT NULL DEFAULT 'MEDIUM',
    "language" TEXT NOT NULL DEFAULT 'English',
    "service_type" "EmailType" NOT NULL DEFAULT 'GENERAL_INTRODUCTION',
    "cta_style" TEXT,
    "sender_identity" TEXT,
    "is_shared" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_drafts" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "lead_id" UUID,
    "created_by_id" UUID NOT NULL,
    "title" TEXT,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "tone" "EmailTone" NOT NULL DEFAULT 'PROFESSIONAL',
    "length" "EmailLength" NOT NULL DEFAULT 'MEDIUM',
    "language" TEXT NOT NULL DEFAULT 'English',
    "service_type" "EmailType" NOT NULL DEFAULT 'GENERAL_INTRODUCTION',
    "cta_style" TEXT,
    "sender_identity" TEXT,
    "custom_instructions" TEXT,
    "campaign_objective" TEXT,
    "variation_type" "EmailVariationType",
    "generation_method" "EmailGenerationMethod" NOT NULL DEFAULT 'RULE_BASED',
    "model_name" TEXT,
    "ai_available" BOOLEAN NOT NULL DEFAULT false,
    "status" "EmailDraftStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "context_snapshot" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_generation_history" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "lead_id" UUID,
    "draft_id" UUID,
    "template_id" UUID,
    "action" TEXT NOT NULL,
    "generation_method" "EmailGenerationMethod" NOT NULL,
    "variation_type" "EmailVariationType",
    "model_name" TEXT,
    "metadata" JSONB,
    "actor_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_generation_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "email_generation_settings_organization_id_key" ON "email_generation_settings"("organization_id");

-- CreateIndex
CREATE INDEX "email_templates_organization_id_created_at_idx" ON "email_templates"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "email_drafts_organization_id_created_at_idx" ON "email_drafts"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "email_drafts_organization_id_lead_id_idx" ON "email_drafts"("organization_id", "lead_id");

-- CreateIndex
CREATE INDEX "email_drafts_organization_id_status_idx" ON "email_drafts"("organization_id", "status");

-- CreateIndex
CREATE INDEX "email_generation_history_organization_id_created_at_idx" ON "email_generation_history"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "email_generation_history_organization_id_lead_id_idx" ON "email_generation_history"("organization_id", "lead_id");

-- AddForeignKey
ALTER TABLE "email_generation_settings" ADD CONSTRAINT "email_generation_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_templates" ADD CONSTRAINT "email_templates_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_templates" ADD CONSTRAINT "email_templates_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_drafts" ADD CONSTRAINT "email_drafts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_drafts" ADD CONSTRAINT "email_drafts_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_drafts" ADD CONSTRAINT "email_drafts_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_generation_history" ADD CONSTRAINT "email_generation_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_generation_history" ADD CONSTRAINT "email_generation_history_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_generation_history" ADD CONSTRAINT "email_generation_history_draft_id_fkey" FOREIGN KEY ("draft_id") REFERENCES "email_drafts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_generation_history" ADD CONSTRAINT "email_generation_history_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
