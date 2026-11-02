-- PRD v2 & Dashboard Workflows alignment migration
-- Adds canonical UNDER_REVIEW stage, allowMessages toggle, source challenge tagging, and challenge options

ALTER TYPE "ApplicationStage" ADD VALUE IF NOT EXISTS 'UNDER_REVIEW';

ALTER TABLE "builder_profiles" 
  ADD COLUMN IF NOT EXISTS "allowMessages" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "proofs" 
  ADD COLUMN IF NOT EXISTS "sourceChallengeId" TEXT,
  ADD COLUMN IF NOT EXISTS "sourceChallengeTag" TEXT;

ALTER TABLE "saved_talent" 
  ADD COLUMN IF NOT EXISTS "sourceTag" TEXT,
  ADD COLUMN IF NOT EXISTS "sourceChallengeId" TEXT;

ALTER TABLE "company_challenges" 
  ADD COLUMN IF NOT EXISTS "visibility" TEXT NOT NULL DEFAULT 'PUBLIC',
  ADD COLUMN IF NOT EXISTS "format" TEXT NOT NULL DEFAULT 'STANDARD',
  ADD COLUMN IF NOT EXISTS "linkedOpportunityId" TEXT;

ALTER TABLE "challenge_submissions" 
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'SUBMITTED';
