-- Repair the existing schema/migration gap without changing any onboarding progress.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "onboardingStep" INTEGER NOT NULL DEFAULT 0;

-- CreateEnum
CREATE TYPE "ChallengeStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CLOSED', 'COMPLETED', 'ARCHIVED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "StoragePurpose" ADD VALUE 'COMPANY_MEDIA';
ALTER TYPE "StoragePurpose" ADD VALUE 'CHALLENGE_RESOURCE';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "notificationPreferences" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "coverObjectId" TEXT,
ADD COLUMN     "galleryObjectIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "socialLinks" JSONB NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "saved_talent" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "builderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_talent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_challenges" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "brief" JSONB NOT NULL,
    "resourceObjectIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "ChallengeStatus" NOT NULL DEFAULT 'DRAFT',
    "startsAt" TIMESTAMP(3),
    "deadline" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenge_submissions" (
    "id" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "builderId" TEXT NOT NULL,
    "proofId" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "evidenceObjectIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "note" TEXT NOT NULL DEFAULT '',
    "reviewNote" TEXT NOT NULL DEFAULT '',
    "winnerRank" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "challenge_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "builderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_messages" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "clientMessageId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_reads" (
    "conversationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversation_reads_pkey" PRIMARY KEY ("conversationId","userId")
);

-- CreateTable
CREATE TABLE "workspace_notifications" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "companyId" TEXT,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workspace_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "saved_talent_companyId_createdAt_idx" ON "saved_talent"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "saved_talent_companyId_builderId_key" ON "saved_talent"("companyId", "builderId");

-- CreateIndex
CREATE INDEX "company_challenges_companyId_createdAt_idx" ON "company_challenges"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "challenge_submissions_challengeId_builderId_key" ON "challenge_submissions"("challengeId", "builderId");

-- CreateIndex
CREATE UNIQUE INDEX "challenge_submissions_challengeId_winnerRank_key" ON "challenge_submissions"("challengeId", "winnerRank");

-- CreateIndex
CREATE INDEX "conversations_companyId_updatedAt_idx" ON "conversations"("companyId", "updatedAt");

-- CreateIndex
CREATE INDEX "conversations_builderId_updatedAt_idx" ON "conversations"("builderId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_companyId_builderId_key" ON "conversations"("companyId", "builderId");

-- CreateIndex
CREATE INDEX "conversation_messages_conversationId_createdAt_id_idx" ON "conversation_messages"("conversationId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "conversation_messages_conversationId_senderId_clientMessage_key" ON "conversation_messages"("conversationId", "senderId", "clientMessageId");

-- CreateIndex
CREATE INDEX "workspace_notifications_userId_createdAt_idx" ON "workspace_notifications"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "saved_talent" ADD CONSTRAINT "saved_talent_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_talent" ADD CONSTRAINT "saved_talent_builderId_fkey" FOREIGN KEY ("builderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_challenges" ADD CONSTRAINT "company_challenges_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge_submissions" ADD CONSTRAINT "challenge_submissions_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "company_challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge_submissions" ADD CONSTRAINT "challenge_submissions_builderId_fkey" FOREIGN KEY ("builderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_builderId_fkey" FOREIGN KEY ("builderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_reads" ADD CONSTRAINT "conversation_reads_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_reads" ADD CONSTRAINT "conversation_reads_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_notifications" ADD CONSTRAINT "workspace_notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- These fields/models already exist in schema.prisma but were omitted from earlier migrations.
ALTER TABLE "proofs" ADD COLUMN IF NOT EXISTS "contentBlocks" JSONB;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'InterviewType') THEN
    CREATE TYPE "InterviewType" AS ENUM ('PHONE','VIDEO','IN_PERSON','TECHNICAL','PANEL');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'InterviewStatus') THEN
    CREATE TYPE "InterviewStatus" AS ENUM ('SCHEDULED','COMPLETED','CANCELLED','RESCHEDULED');
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS "interview_schedules" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "applicationId" TEXT NOT NULL REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "scheduledAt" TIMESTAMP(3) NOT NULL,
  "durationMinutes" INTEGER NOT NULL,
  "type" "InterviewType" NOT NULL,
  "location" TEXT,
  "notes" TEXT,
  "status" "InterviewStatus" NOT NULL DEFAULT 'SCHEDULED',
  "createdById" TEXT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "interview_schedules_applicationId_scheduledAt_idx" ON "interview_schedules"("applicationId","scheduledAt");
