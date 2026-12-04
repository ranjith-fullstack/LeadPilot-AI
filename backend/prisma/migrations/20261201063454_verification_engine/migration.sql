-- CreateEnum
CREATE TYPE "VerificationJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EmailVerificationStatus" AS ENUM ('VALID_SYNTAX', 'DOMAIN_HAS_MX', 'INVALID_SYNTAX', 'INVALID_DOMAIN', 'NO_MX_RECORDS', 'DISPOSABLE', 'ROLE_BASED', 'DNS_TEMPORARY_FAILURE', 'UNKNOWN');

-- CreateTable
CREATE TABLE "verification_jobs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "status" "VerificationJobStatus" NOT NULL DEFAULT 'QUEUED',
    "lead_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "total_records" INTEGER NOT NULL DEFAULT 0,
    "processed_records" INTEGER NOT NULL DEFAULT 0,
    "valid_syntax_count" INTEGER NOT NULL DEFAULT 0,
    "mx_count" INTEGER NOT NULL DEFAULT 0,
    "invalid_count" INTEGER NOT NULL DEFAULT 0,
    "unknown_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "source_job_id" UUID,
    "error_message" TEXT,
    "error_summary" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "verification_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_verifications" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "verification_job_id" UUID,
    "email" TEXT NOT NULL,
    "normalized_email" TEXT NOT NULL,
    "domain" TEXT,
    "syntax_valid" BOOLEAN NOT NULL,
    "domain_valid" BOOLEAN NOT NULL,
    "has_mx_records" BOOLEAN NOT NULL,
    "is_disposable" BOOLEAN NOT NULL,
    "is_role_based" BOOLEAN NOT NULL,
    "role_pattern" TEXT,
    "mailbox_existence" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "status" "EmailVerificationStatus" NOT NULL,
    "confidence" TEXT NOT NULL DEFAULT 'TECHNICAL_ONLY',
    "explanation" TEXT NOT NULL,
    "mx_host" TEXT,
    "dns_error_code" TEXT,
    "checked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "verification_jobs_organization_id_status_idx" ON "verification_jobs"("organization_id", "status");

-- CreateIndex
CREATE INDEX "verification_jobs_organization_id_created_at_idx" ON "verification_jobs"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "verification_jobs_organization_id_created_by_id_idx" ON "verification_jobs"("organization_id", "created_by_id");

-- CreateIndex
CREATE INDEX "email_verifications_organization_id_lead_id_checked_at_idx" ON "email_verifications"("organization_id", "lead_id", "checked_at");

-- CreateIndex
CREATE INDEX "email_verifications_organization_id_normalized_email_idx" ON "email_verifications"("organization_id", "normalized_email");

-- CreateIndex
CREATE INDEX "email_verifications_organization_id_status_idx" ON "email_verifications"("organization_id", "status");

-- CreateIndex
CREATE INDEX "email_verifications_verification_job_id_idx" ON "email_verifications"("verification_job_id");

-- AddForeignKey
ALTER TABLE "verification_jobs" ADD CONSTRAINT "verification_jobs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_jobs" ADD CONSTRAINT "verification_jobs_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_jobs" ADD CONSTRAINT "verification_jobs_source_job_id_fkey" FOREIGN KEY ("source_job_id") REFERENCES "verification_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_verifications" ADD CONSTRAINT "email_verifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_verifications" ADD CONSTRAINT "email_verifications_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_verifications" ADD CONSTRAINT "email_verifications_verification_job_id_fkey" FOREIGN KEY ("verification_job_id") REFERENCES "verification_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
