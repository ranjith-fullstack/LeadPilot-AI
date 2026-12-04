-- CreateEnum
CREATE TYPE "DiscoveryJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "discovery_jobs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "status" "DiscoveryJobStatus" NOT NULL DEFAULT 'QUEUED',
    "criteria" JSONB NOT NULL,
    "total_results" INTEGER NOT NULL DEFAULT 0,
    "processed_results" INTEGER NOT NULL DEFAULT 0,
    "saved_results" INTEGER NOT NULL DEFAULT 0,
    "failed_results" INTEGER NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "discovery_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discovery_results" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "discovery_job_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "external_id" TEXT,
    "business_name" TEXT NOT NULL,
    "website" TEXT,
    "domain" TEXT,
    "industry" TEXT,
    "business_category" TEXT,
    "country" TEXT,
    "state" TEXT,
    "city" TEXT,
    "address" TEXT,
    "public_phone" TEXT,
    "public_email" TEXT,
    "source_url" TEXT NOT NULL,
    "discovered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "duplicate_status" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "duplicate_reason" TEXT,
    "saved_as_lead_id" UUID,
    "raw_data" JSONB,

    CONSTRAINT "discovery_results_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "discovery_jobs_organization_id_created_at_idx" ON "discovery_jobs"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "discovery_results_organization_id_discovery_job_id_idx" ON "discovery_results"("organization_id", "discovery_job_id");

-- CreateIndex
CREATE INDEX "discovery_results_organization_id_duplicate_status_idx" ON "discovery_results"("organization_id", "duplicate_status");

-- AddForeignKey
ALTER TABLE "discovery_jobs" ADD CONSTRAINT "discovery_jobs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discovery_jobs" ADD CONSTRAINT "discovery_jobs_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discovery_results" ADD CONSTRAINT "discovery_results_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discovery_results" ADD CONSTRAINT "discovery_results_discovery_job_id_fkey" FOREIGN KEY ("discovery_job_id") REFERENCES "discovery_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discovery_results" ADD CONSTRAINT "discovery_results_saved_as_lead_id_fkey" FOREIGN KEY ("saved_as_lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;
