-- CreateEnum
CREATE TYPE "ReplyCategory" AS ENUM ('INTERESTED', 'VERY_INTERESTED', 'REQUEST_PRICING', 'REQUEST_MEETING', 'NEEDS_MORE_INFO', 'QUESTION', 'OBJECTION', 'NOT_INTERESTED', 'WRONG_CONTACT', 'OUT_OF_OFFICE', 'UNSUBSCRIBE_REQUEST', 'COMPLAINT', 'AUTOMATIC_REPLY', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "Sentiment" AS ENUM ('POSITIVE', 'NEUTRAL', 'NEGATIVE', 'MIXED');

-- CreateEnum
CREATE TYPE "ClassificationProcessingStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'REVIEWED');

-- CreateEnum
CREATE TYPE "RecommendedActionType" AS ENUM ('MARK_INTERESTED', 'CREATE_PRICING_TASK', 'CREATE_MEETING_TASK', 'CREATE_OBJECTION_TASK', 'MARK_NOT_INTERESTED', 'APPLY_UNSUBSCRIBE', 'FLAG_REVIEW', 'SKIP_FOLLOWUP', 'NONE');

-- CreateEnum
CREATE TYPE "ActionRecommendationStatus" AS ENUM ('RECOMMENDED', 'APPROVED', 'REJECTED', 'EXECUTED');

-- CreateTable
CREATE TABLE "email_classifications" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "conversation_id" UUID,
    "category" "ReplyCategory" NOT NULL,
    "sentiment" "Sentiment" NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "explanation" TEXT,
    "suggested_response" TEXT,
    "suggested_next_action" TEXT,
    "model" TEXT,
    "ai_available" BOOLEAN NOT NULL DEFAULT false,
    "processing_status" "ClassificationProcessingStatus" NOT NULL DEFAULT 'COMPLETED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_classifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_intents" (
    "id" UUID NOT NULL,
    "classification_id" UUID NOT NULL,
    "requirements" JSONB,
    "requested_services" JSONB,
    "budget" TEXT,
    "timeline" TEXT,
    "meeting_preferences" TEXT,
    "questions" JSONB,
    "objections" JSONB,
    "next_expected_action" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_intents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_classification_history" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "classification_id" UUID,
    "category" "ReplyCategory" NOT NULL,
    "sentiment" "Sentiment" NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "model" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_classification_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_action_recommendations" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "classification_id" UUID NOT NULL,
    "action_type" "RecommendedActionType" NOT NULL,
    "status" "ActionRecommendationStatus" NOT NULL DEFAULT 'RECOMMENDED',
    "description" TEXT,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_action_recommendations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_classifications_organization_id_message_id_idx" ON "email_classifications"("organization_id", "message_id");

-- CreateIndex
CREATE INDEX "email_classifications_organization_id_category_idx" ON "email_classifications"("organization_id", "category");

-- CreateIndex
CREATE UNIQUE INDEX "email_intents_classification_id_key" ON "email_intents"("classification_id");

-- CreateIndex
CREATE INDEX "email_classification_history_organization_id_message_id_cre_idx" ON "email_classification_history"("organization_id", "message_id", "created_at");

-- CreateIndex
CREATE INDEX "email_action_recommendations_organization_id_classification_idx" ON "email_action_recommendations"("organization_id", "classification_id");

-- AddForeignKey
ALTER TABLE "email_classifications" ADD CONSTRAINT "email_classifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_classifications" ADD CONSTRAINT "email_classifications_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "email_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_classifications" ADD CONSTRAINT "email_classifications_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "email_conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_intents" ADD CONSTRAINT "email_intents_classification_id_fkey" FOREIGN KEY ("classification_id") REFERENCES "email_classifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_classification_history" ADD CONSTRAINT "email_classification_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_classification_history" ADD CONSTRAINT "email_classification_history_classification_id_fkey" FOREIGN KEY ("classification_id") REFERENCES "email_classifications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_action_recommendations" ADD CONSTRAINT "email_action_recommendations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_action_recommendations" ADD CONSTRAINT "email_action_recommendations_classification_id_fkey" FOREIGN KEY ("classification_id") REFERENCES "email_classifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_action_recommendations" ADD CONSTRAINT "email_action_recommendations_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
