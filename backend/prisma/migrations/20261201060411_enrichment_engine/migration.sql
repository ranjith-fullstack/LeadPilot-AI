-- CreateEnum
CREATE TYPE "EnrichmentJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EnrichmentVerificationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- AlterTable
ALTER TABLE "leads" ADD COLUMN     "business_category" TEXT,
ADD COLUMN     "canonical_url" TEXT,
ADD COLUMN     "company_description" TEXT,
ADD COLUMN     "contact_page_url" TEXT,
ADD COLUMN     "meta_description" TEXT,
ADD COLUMN     "social_urls" JSONB,
ADD COLUMN     "website_language" TEXT,
ADD COLUMN     "website_title" TEXT;

-- CreateTable
CREATE TABLE "enrichment_jobs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "status" "EnrichmentJobStatus" NOT NULL DEFAULT 'QUEUED',
    "source_url" TEXT,
    "requested_fields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "error_code" TEXT,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enrichment_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrichment_records" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "enrichment_job_id" UUID,
    "field_name" TEXT NOT NULL,
    "old_value" TEXT,
    "new_value" TEXT NOT NULL,
    "source_url" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "verification_status" "EnrichmentVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "collected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accepted_at" TIMESTAMP(3),
    "accepted_by_id" UUID,

    CONSTRAINT "enrichment_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_website_snapshots" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "website" TEXT NOT NULL,
    "http_status" INTEGER,
    "website_available" BOOLEAN,
    "page_title" TEXT,
    "meta_description" TEXT,
    "canonical_url" TEXT,
    "contact_page_url" TEXT,
    "language" TEXT,
    "robots_status" TEXT,
    "sitemap_available" BOOLEAN,
    "contact_page_available" BOOLEAN,
    "checked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "error_message" TEXT,

    CONSTRAINT "company_website_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "enrichment_jobs_organization_id_lead_id_created_at_idx" ON "enrichment_jobs"("organization_id", "lead_id", "created_at");

-- CreateIndex
CREATE INDEX "enrichment_jobs_organization_id_status_idx" ON "enrichment_jobs"("organization_id", "status");

-- CreateIndex
CREATE INDEX "enrichment_records_organization_id_lead_id_verification_sta_idx" ON "enrichment_records"("organization_id", "lead_id", "verification_status");

-- CreateIndex
CREATE INDEX "enrichment_records_lead_id_field_name_idx" ON "enrichment_records"("lead_id", "field_name");

-- CreateIndex
CREATE INDEX "enrichment_records_enrichment_job_id_idx" ON "enrichment_records"("enrichment_job_id");

-- CreateIndex
CREATE INDEX "company_website_snapshots_organization_id_lead_id_checked_a_idx" ON "company_website_snapshots"("organization_id", "lead_id", "checked_at");

-- AddForeignKey
ALTER TABLE "enrichment_jobs" ADD CONSTRAINT "enrichment_jobs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrichment_jobs" ADD CONSTRAINT "enrichment_jobs_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrichment_jobs" ADD CONSTRAINT "enrichment_jobs_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrichment_records" ADD CONSTRAINT "enrichment_records_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrichment_records" ADD CONSTRAINT "enrichment_records_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrichment_records" ADD CONSTRAINT "enrichment_records_enrichment_job_id_fkey" FOREIGN KEY ("enrichment_job_id") REFERENCES "enrichment_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrichment_records" ADD CONSTRAINT "enrichment_records_accepted_by_id_fkey" FOREIGN KEY ("accepted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_website_snapshots" ADD CONSTRAINT "company_website_snapshots_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_website_snapshots" ADD CONSTRAINT "company_website_snapshots_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
