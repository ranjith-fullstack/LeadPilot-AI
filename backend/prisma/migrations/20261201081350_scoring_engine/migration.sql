-- CreateEnum
CREATE TYPE "LeadScoreCategory" AS ENUM ('HOT', 'HIGH_POTENTIAL', 'MEDIUM_POTENTIAL', 'LOW_POTENTIAL', 'POOR_FIT');

-- CreateEnum
CREATE TYPE "ScoringMethod" AS ENUM ('RULE_BASED', 'AI_ASSISTED');

-- CreateEnum
CREATE TYPE "ScoringConfidence" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateTable
CREATE TABLE "scoring_configurations" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "weights" JSONB NOT NULL,
    "auto_rescore" BOOLEAN NOT NULL DEFAULT false,
    "prefer_ai" BOOLEAN NOT NULL DEFAULT true,
    "ai_model" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scoring_configurations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_scores" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "total_score" INTEGER NOT NULL,
    "category" "LeadScoreCategory" NOT NULL,
    "scoring_method" "ScoringMethod" NOT NULL,
    "confidence" "ScoringConfidence" NOT NULL DEFAULT 'MEDIUM',
    "summary" TEXT,
    "explanation" TEXT NOT NULL,
    "ai_provider" TEXT,
    "ai_model" TEXT,
    "ai_available" BOOLEAN NOT NULL DEFAULT false,
    "analysis" JSONB,
    "input_fingerprint" TEXT NOT NULL,
    "is_outdated" BOOLEAN NOT NULL DEFAULT false,
    "outdated_reason" TEXT,
    "weights_snapshot" JSONB NOT NULL,
    "config_version" INTEGER NOT NULL DEFAULT 1,
    "scored_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lead_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_score_factors" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "score_id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "factor_key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "weight_max" INTEGER NOT NULL,
    "points" INTEGER NOT NULL,
    "rationale" TEXT NOT NULL,
    "evidence" JSONB,
    "inferred" BOOLEAN NOT NULL DEFAULT false,
    "missing_info" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_score_factors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_score_history" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "score_id" UUID NOT NULL,
    "previous_score" INTEGER,
    "new_score" INTEGER NOT NULL,
    "previous_category" "LeadScoreCategory",
    "new_category" "LeadScoreCategory" NOT NULL,
    "method" "ScoringMethod" NOT NULL,
    "reason" TEXT NOT NULL,
    "actor_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_score_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "scoring_configurations_organization_id_key" ON "scoring_configurations"("organization_id");

-- CreateIndex
CREATE INDEX "lead_scores_organization_id_lead_id_created_at_idx" ON "lead_scores"("organization_id", "lead_id", "created_at");

-- CreateIndex
CREATE INDEX "lead_scores_organization_id_created_at_idx" ON "lead_scores"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "lead_scores_organization_id_category_idx" ON "lead_scores"("organization_id", "category");

-- CreateIndex
CREATE INDEX "lead_scores_organization_id_total_score_idx" ON "lead_scores"("organization_id", "total_score");

-- CreateIndex
CREATE INDEX "lead_score_factors_organization_id_lead_id_idx" ON "lead_score_factors"("organization_id", "lead_id");

-- CreateIndex
CREATE UNIQUE INDEX "lead_score_factors_score_id_factor_key_key" ON "lead_score_factors"("score_id", "factor_key");

-- CreateIndex
CREATE INDEX "lead_score_history_organization_id_lead_id_created_at_idx" ON "lead_score_history"("organization_id", "lead_id", "created_at");

-- CreateIndex
CREATE INDEX "lead_score_history_score_id_idx" ON "lead_score_history"("score_id");

-- AddForeignKey
ALTER TABLE "scoring_configurations" ADD CONSTRAINT "scoring_configurations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scoring_configurations" ADD CONSTRAINT "scoring_configurations_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_scores" ADD CONSTRAINT "lead_scores_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_scores" ADD CONSTRAINT "lead_scores_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_scores" ADD CONSTRAINT "lead_scores_scored_by_id_fkey" FOREIGN KEY ("scored_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_score_factors" ADD CONSTRAINT "lead_score_factors_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_score_factors" ADD CONSTRAINT "lead_score_factors_score_id_fkey" FOREIGN KEY ("score_id") REFERENCES "lead_scores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_score_factors" ADD CONSTRAINT "lead_score_factors_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_score_history" ADD CONSTRAINT "lead_score_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_score_history" ADD CONSTRAINT "lead_score_history_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_score_history" ADD CONSTRAINT "lead_score_history_score_id_fkey" FOREIGN KEY ("score_id") REFERENCES "lead_scores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_score_history" ADD CONSTRAINT "lead_score_history_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
