-- CreateEnum
CREATE TYPE "InboxConversationStatus" AS ENUM ('OPEN', 'PENDING', 'RESOLVED', 'ARCHIVED', 'SPAM');

-- CreateEnum
CREATE TYPE "InboxMessageDirection" AS ENUM ('INBOUND', 'OUTBOUND');

-- CreateEnum
CREATE TYPE "InboxMessageStatus" AS ENUM ('RECEIVED', 'SENT', 'FAILED', 'DRAFT');

-- CreateEnum
CREATE TYPE "InboxPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- CreateTable
CREATE TABLE "mailbox_accounts" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "owner_id" UUID,
    "name" TEXT NOT NULL,
    "email_address" TEXT NOT NULL,
    "imap_host" TEXT,
    "imap_port" INTEGER,
    "imap_secure" BOOLEAN NOT NULL DEFAULT true,
    "smtp_host" TEXT,
    "smtp_port" INTEGER,
    "smtp_secure" BOOLEAN NOT NULL DEFAULT true,
    "username" TEXT,
    "secret" TEXT,
    "settings" JSONB,
    "last_synced_at" TIMESTAMP(3),
    "sync_cursor" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mailbox_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_conversations" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "mailbox_account_id" UUID,
    "lead_id" UUID,
    "campaign_id" UUID,
    "assigned_user_id" UUID,
    "subject" TEXT NOT NULL,
    "thread_id" TEXT,
    "status" "InboxConversationStatus" NOT NULL DEFAULT 'OPEN',
    "priority" "InboxPriority" NOT NULL DEFAULT 'NORMAL',
    "labels" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "unread_count" INTEGER NOT NULL DEFAULT 0,
    "last_message_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_messages" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "mailbox_account_id" UUID,
    "provider_message_id" TEXT,
    "thread_id" TEXT,
    "direction" "InboxMessageDirection" NOT NULL,
    "status" "InboxMessageStatus" NOT NULL DEFAULT 'RECEIVED',
    "sender" TEXT NOT NULL,
    "recipients" JSONB,
    "cc" JSONB,
    "bcc" JSONB,
    "subject" TEXT NOT NULL,
    "text_body" TEXT,
    "html_body" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "received_at" TIMESTAMP(3),
    "sent_at" TIMESTAMP(3),
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_attachments" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "filename" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "content_base64" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_participants" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "role" TEXT NOT NULL,
    "lead_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_assignments" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "assigned_user_id" UUID NOT NULL,
    "assigned_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mailbox_sync_history" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "mailbox_account_id" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "messages_found" INTEGER NOT NULL DEFAULT 0,
    "messages_added" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "cursor" TEXT,

    CONSTRAINT "mailbox_sync_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mailbox_accounts_organization_id_is_active_idx" ON "mailbox_accounts"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "mailbox_accounts_organization_id_email_address_key" ON "mailbox_accounts"("organization_id", "email_address");

-- CreateIndex
CREATE INDEX "email_conversations_organization_id_status_idx" ON "email_conversations"("organization_id", "status");

-- CreateIndex
CREATE INDEX "email_conversations_organization_id_assigned_user_id_idx" ON "email_conversations"("organization_id", "assigned_user_id");

-- CreateIndex
CREATE INDEX "email_conversations_organization_id_lead_id_idx" ON "email_conversations"("organization_id", "lead_id");

-- CreateIndex
CREATE INDEX "email_conversations_organization_id_last_message_at_idx" ON "email_conversations"("organization_id", "last_message_at");

-- CreateIndex
CREATE INDEX "email_messages_organization_id_conversation_id_created_at_idx" ON "email_messages"("organization_id", "conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "email_messages_organization_id_is_read_idx" ON "email_messages"("organization_id", "is_read");

-- CreateIndex
CREATE UNIQUE INDEX "email_messages_mailbox_account_id_provider_message_id_key" ON "email_messages"("mailbox_account_id", "provider_message_id");

-- CreateIndex
CREATE INDEX "email_attachments_organization_id_message_id_idx" ON "email_attachments"("organization_id", "message_id");

-- CreateIndex
CREATE INDEX "conversation_participants_organization_id_conversation_id_idx" ON "conversation_participants"("organization_id", "conversation_id");

-- CreateIndex
CREATE INDEX "conversation_assignments_organization_id_conversation_id_idx" ON "conversation_assignments"("organization_id", "conversation_id");

-- CreateIndex
CREATE INDEX "mailbox_sync_history_organization_id_mailbox_account_id_sta_idx" ON "mailbox_sync_history"("organization_id", "mailbox_account_id", "started_at");

-- AddForeignKey
ALTER TABLE "mailbox_accounts" ADD CONSTRAINT "mailbox_accounts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mailbox_accounts" ADD CONSTRAINT "mailbox_accounts_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_conversations" ADD CONSTRAINT "email_conversations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_conversations" ADD CONSTRAINT "email_conversations_mailbox_account_id_fkey" FOREIGN KEY ("mailbox_account_id") REFERENCES "mailbox_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_conversations" ADD CONSTRAINT "email_conversations_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_conversations" ADD CONSTRAINT "email_conversations_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_conversations" ADD CONSTRAINT "email_conversations_assigned_user_id_fkey" FOREIGN KEY ("assigned_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "email_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_mailbox_account_id_fkey" FOREIGN KEY ("mailbox_account_id") REFERENCES "mailbox_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_attachments" ADD CONSTRAINT "email_attachments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_attachments" ADD CONSTRAINT "email_attachments_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "email_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "email_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_assignments" ADD CONSTRAINT "conversation_assignments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_assignments" ADD CONSTRAINT "conversation_assignments_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "email_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_assignments" ADD CONSTRAINT "conversation_assignments_assigned_user_id_fkey" FOREIGN KEY ("assigned_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mailbox_sync_history" ADD CONSTRAINT "mailbox_sync_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mailbox_sync_history" ADD CONSTRAINT "mailbox_sync_history_mailbox_account_id_fkey" FOREIGN KEY ("mailbox_account_id") REFERENCES "mailbox_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
