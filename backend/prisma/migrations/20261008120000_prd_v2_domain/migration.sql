-- PRD v2 domain: canonical stages, challenge participation, badges, invites, follows,
-- notification deduplication, conversation stars, and optional 2FA storage.

-- Canonical application pipeline. Existing values collapse into the five
-- company-facing stages plus the two outcomes.
-- The partial index predicate is typed against the old enum, so it must be dropped
-- before the column type changes and rebuilt afterwards.
DROP INDEX IF EXISTS "applications_active_idx";
ALTER TABLE "applications" ALTER COLUMN "stage" DROP DEFAULT;
ALTER TYPE "ApplicationStage" RENAME TO "ApplicationStage_old";
CREATE TYPE "ApplicationStage" AS ENUM ('APPLIED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW', 'HIRED', 'REJECTED');
ALTER TABLE "applications" ALTER COLUMN "stage" TYPE "ApplicationStage" USING (
  CASE "stage"::text
    WHEN 'PROOF_REVIEW' THEN 'UNDER_REVIEW'
    WHEN 'QUALIFIED' THEN 'UNDER_REVIEW'
    WHEN 'ASSESSMENT' THEN 'SHORTLISTED'
    WHEN 'OFFER' THEN 'INTERVIEW'
    ELSE "stage"::text
  END
)::"ApplicationStage";
ALTER TABLE "application_stage_events" ALTER COLUMN "fromStage" TYPE "ApplicationStage" USING (
  CASE "fromStage"::text
    WHEN 'PROOF_REVIEW' THEN 'UNDER_REVIEW'
    WHEN 'QUALIFIED' THEN 'UNDER_REVIEW'
    WHEN 'ASSESSMENT' THEN 'SHORTLISTED'
    WHEN 'OFFER' THEN 'INTERVIEW'
    ELSE "fromStage"::text
  END
)::"ApplicationStage";
ALTER TABLE "application_stage_events" ALTER COLUMN "toStage" TYPE "ApplicationStage" USING (
  CASE "toStage"::text
    WHEN 'PROOF_REVIEW' THEN 'UNDER_REVIEW'
    WHEN 'QUALIFIED' THEN 'UNDER_REVIEW'
    WHEN 'ASSESSMENT' THEN 'SHORTLISTED'
    WHEN 'OFFER' THEN 'INTERVIEW'
    ELSE "toStage"::text
  END
)::"ApplicationStage";
ALTER TABLE "applications" ALTER COLUMN "stage" SET DEFAULT 'APPLIED';
DROP TYPE "ApplicationStage_old";
CREATE INDEX "applications_active_idx" ON "applications" ("opportunityId", "stage") WHERE "stage" NOT IN ('HIRED', 'REJECTED') AND "withdrawnAt" IS NULL;

-- Explicit challenge lifecycle with a persisted results-announcement state.
ALTER TABLE "company_challenges" ALTER COLUMN "status" DROP DEFAULT;
ALTER TYPE "ChallengeStatus" RENAME TO "ChallengeStatus_old";
CREATE TYPE "ChallengeStatus" AS ENUM ('DRAFT', 'UPCOMING', 'LIVE', 'SUBMISSIONS_CLOSED', 'JUDGING', 'RESULTS_ANNOUNCED', 'COMPLETED', 'ARCHIVED');
ALTER TABLE "company_challenges" ALTER COLUMN "status" TYPE "ChallengeStatus" USING (
  CASE "status"::text
    WHEN 'PUBLISHED' THEN CASE
      WHEN "startsAt" IS NOT NULL AND "startsAt" > CURRENT_TIMESTAMP THEN 'UPCOMING'
      ELSE 'LIVE'
    END
    WHEN 'CLOSED' THEN 'SUBMISSIONS_CLOSED'
    WHEN 'COMPLETED' THEN 'COMPLETED'
    WHEN 'ARCHIVED' THEN 'ARCHIVED'
    ELSE "status"::text
  END
)::"ChallengeStatus";
ALTER TABLE "company_challenges" ALTER COLUMN "status" SET DEFAULT 'DRAFT';
DROP TYPE "ChallengeStatus_old";

ALTER TABLE "company_challenges"
  ADD COLUMN IF NOT EXISTS "resultsDueAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "publishedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "submissionsClosedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "resultsPublishedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "completedAt" TIMESTAMP(3);

UPDATE "company_challenges"
SET "resultsDueAt" = "deadline" + INTERVAL '7 days'
WHERE "resultsDueAt" IS NULL AND "deadline" IS NOT NULL;

UPDATE "company_challenges"
SET "publishedAt" = "updatedAt"
WHERE "publishedAt" IS NULL AND "status" IN ('UPCOMING', 'LIVE', 'SUBMISSIONS_CLOSED', 'JUDGING', 'RESULTS_ANNOUNCED', 'COMPLETED');

UPDATE "company_challenges"
SET "submissionsClosedAt" = "updatedAt"
WHERE "submissionsClosedAt" IS NULL AND "status" IN ('SUBMISSIONS_CLOSED', 'JUDGING', 'RESULTS_ANNOUNCED', 'COMPLETED');

UPDATE "company_challenges"
SET "resultsPublishedAt" = "updatedAt"
WHERE "resultsPublishedAt" IS NULL AND "status" IN ('RESULTS_ANNOUNCED', 'COMPLETED');

UPDATE "company_challenges"
SET "completedAt" = "updatedAt"
WHERE "completedAt" IS NULL AND "status" = 'COMPLETED';

CREATE INDEX IF NOT EXISTS "company_challenges_status_deadline_idx" ON "company_challenges"("status", "deadline");
CREATE INDEX IF NOT EXISTS "company_challenges_status_resultsDueAt_idx" ON "company_challenges"("status", "resultsDueAt");

CREATE TYPE "ChallengeParticipantStatus" AS ENUM ('JOINED', 'WITHDRAWN');
CREATE TYPE "ChallengeInviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED');
CREATE TYPE "BuilderBadgeType" AS ENUM ('CHALLENGE_WINNER', 'CHALLENGE_FINALIST', 'CHALLENGE_PARTICIPANT');
CREATE TYPE "OpportunityInviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED');
CREATE TYPE "ConversationStarSource" AS ENUM ('BUILDER', 'COMPANY');

CREATE TABLE "challenge_participants" (
  "id" TEXT NOT NULL,
  "challengeId" TEXT NOT NULL,
  "builderId" TEXT NOT NULL,
  "status" "ChallengeParticipantStatus" NOT NULL DEFAULT 'JOINED',
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "withdrawnAt" TIMESTAMP(3),
  CONSTRAINT "challenge_participants_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "challenge_participants_challengeId_builderId_key" ON "challenge_participants"("challengeId", "builderId");
CREATE INDEX "challenge_participants_builderId_joinedAt_idx" ON "challenge_participants"("builderId", "joinedAt");
ALTER TABLE "challenge_participants" ADD CONSTRAINT "challenge_participants_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "company_challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "challenge_participants" ADD CONSTRAINT "challenge_participants_builderId_fkey" FOREIGN KEY ("builderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "challenge_interests" (
  "id" TEXT NOT NULL,
  "challengeId" TEXT NOT NULL,
  "builderId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "challenge_interests_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "challenge_interests_challengeId_builderId_key" ON "challenge_interests"("challengeId", "builderId");
CREATE INDEX "challenge_interests_challengeId_createdAt_idx" ON "challenge_interests"("challengeId", "createdAt");
ALTER TABLE "challenge_interests" ADD CONSTRAINT "challenge_interests_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "company_challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "challenge_interests" ADD CONSTRAINT "challenge_interests_builderId_fkey" FOREIGN KEY ("builderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "challenge_invites" (
  "id" TEXT NOT NULL,
  "challengeId" TEXT NOT NULL,
  "builderId" TEXT NOT NULL,
  "invitedById" TEXT NOT NULL,
  "status" "ChallengeInviteStatus" NOT NULL DEFAULT 'PENDING',
  "message" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "respondedAt" TIMESTAMP(3),
  CONSTRAINT "challenge_invites_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "challenge_invites_challengeId_builderId_key" ON "challenge_invites"("challengeId", "builderId");
CREATE INDEX "challenge_invites_builderId_status_createdAt_idx" ON "challenge_invites"("builderId", "status", "createdAt");
ALTER TABLE "challenge_invites" ADD CONSTRAINT "challenge_invites_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "company_challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "challenge_invites" ADD CONSTRAINT "challenge_invites_builderId_fkey" FOREIGN KEY ("builderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "challenge_invites" ADD CONSTRAINT "challenge_invites_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "builder_badges" (
  "id" TEXT NOT NULL,
  "builderId" TEXT NOT NULL,
  "challengeId" TEXT,
  "type" "BuilderBadgeType" NOT NULL,
  "label" TEXT NOT NULL,
  "awardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "builder_badges_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "builder_badges_builderId_challengeId_type_key" ON "builder_badges"("builderId", "challengeId", "type");
CREATE INDEX "builder_badges_builderId_awardedAt_idx" ON "builder_badges"("builderId", "awardedAt");
ALTER TABLE "builder_badges" ADD CONSTRAINT "builder_badges_builderId_fkey" FOREIGN KEY ("builderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "builder_badges" ADD CONSTRAINT "builder_badges_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "company_challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "opportunity_invites" (
  "id" TEXT NOT NULL,
  "opportunityId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "builderId" TEXT NOT NULL,
  "invitedById" TEXT NOT NULL,
  "status" "OpportunityInviteStatus" NOT NULL DEFAULT 'PENDING',
  "message" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "respondedAt" TIMESTAMP(3),
  CONSTRAINT "opportunity_invites_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "opportunity_invites_opportunityId_builderId_key" ON "opportunity_invites"("opportunityId", "builderId");
CREATE INDEX "opportunity_invites_builderId_status_createdAt_idx" ON "opportunity_invites"("builderId", "status", "createdAt");
CREATE INDEX "opportunity_invites_companyId_createdAt_idx" ON "opportunity_invites"("companyId", "createdAt");
ALTER TABLE "opportunity_invites" ADD CONSTRAINT "opportunity_invites_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opportunity_invites" ADD CONSTRAINT "opportunity_invites_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opportunity_invites" ADD CONSTRAINT "opportunity_invites_builderId_fkey" FOREIGN KEY ("builderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opportunity_invites" ADD CONSTRAINT "opportunity_invites_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "company_follows" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "company_follows_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "company_follows_companyId_userId_key" ON "company_follows"("companyId", "userId");
CREATE INDEX "company_follows_userId_createdAt_idx" ON "company_follows"("userId", "createdAt");
ALTER TABLE "company_follows" ADD CONSTRAINT "company_follows_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "company_follows" ADD CONSTRAINT "company_follows_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "conversation_stars" (
  "conversationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "source" "ConversationStarSource" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "conversation_stars_pkey" PRIMARY KEY ("conversationId", "userId")
);
CREATE INDEX "conversation_stars_userId_source_createdAt_idx" ON "conversation_stars"("userId", "source", "createdAt");
ALTER TABLE "conversation_stars" ADD CONSTRAINT "conversation_stars_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "conversation_stars" ADD CONSTRAINT "conversation_stars_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "workspace_notifications" ADD COLUMN IF NOT EXISTS "dedupeKey" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "workspace_notifications_userId_dedupeKey_key" ON "workspace_notifications"("userId", "dedupeKey");

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "twoFactorSecret" TEXT,
  ADD COLUMN IF NOT EXISTS "twoFactorRecoveryCodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
