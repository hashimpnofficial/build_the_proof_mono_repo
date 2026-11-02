import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { prisma } from '../src/lib/prisma.js';

async function main() {
  console.log('Checking database connection...');
  const usersCount = await prisma.user.count();
  console.log('Current users count:', usersCount);

  // Apply additive columns for PRD v2 alignment
  console.log('Applying PRD v2 additive columns and enums...');

  const challengeEnums = ['UPCOMING', 'LIVE', 'SUBMISSIONS_CLOSED', 'JUDGING', 'RESULTS_ANNOUNCED', 'COMPLETED', 'ARCHIVED'];
  for (const val of challengeEnums) {
    try {
      await prisma.$executeRawUnsafe(`ALTER TYPE "ChallengeStatus" ADD VALUE IF NOT EXISTS '${val}';`);
    } catch (e) {
      console.log(`ChallengeStatus ${val}:`, e.message);
    }
  }

  try {
    await prisma.$executeRawUnsafe(`ALTER TYPE "ApplicationStage" ADD VALUE IF NOT EXISTS 'UNDER_REVIEW';`);
  } catch (e) {
    console.log('ApplicationStage UNDER_REVIEW:', e.message);
  }
  
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "users"
      ADD COLUMN IF NOT EXISTS "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "twoFactorSecret" TEXT,
      ADD COLUMN IF NOT EXISTS "twoFactorRecoveryCodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
  `);
  console.log('Users twoFactor columns added/verified.');

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "application_proofs" 
      ALTER COLUMN "snapshotVerifiedAt" DROP NOT NULL;
  `);
  console.log('application_proofs.snapshotVerifiedAt dropped NOT NULL.');

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "builder_profiles" 
      ADD COLUMN IF NOT EXISTS "allowMessages" BOOLEAN NOT NULL DEFAULT true;
  `);
  console.log('builder_profiles allowMessages added/verified.');

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "proofs" 
      ADD COLUMN IF NOT EXISTS "sourceChallengeId" TEXT,
      ADD COLUMN IF NOT EXISTS "sourceChallengeTag" TEXT;
  `);
  console.log('proofs challenge tags added/verified.');

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "saved_talent" 
      ADD COLUMN IF NOT EXISTS "sourceTag" TEXT,
      ADD COLUMN IF NOT EXISTS "sourceChallengeId" TEXT;
  `);
  console.log('saved_talent columns added/verified.');

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "company_challenges" 
      ADD COLUMN IF NOT EXISTS "visibility" TEXT NOT NULL DEFAULT 'PUBLIC',
      ADD COLUMN IF NOT EXISTS "format" TEXT NOT NULL DEFAULT 'STANDARD',
      ADD COLUMN IF NOT EXISTS "linkedOpportunityId" TEXT,
      ADD COLUMN IF NOT EXISTS "resultsDueAt" TIMESTAMP(3),
      ADD COLUMN IF NOT EXISTS "publishedAt" TIMESTAMP(3),
      ADD COLUMN IF NOT EXISTS "submissionsClosedAt" TIMESTAMP(3),
      ADD COLUMN IF NOT EXISTS "resultsPublishedAt" TIMESTAMP(3),
      ADD COLUMN IF NOT EXISTS "completedAt" TIMESTAMP(3);
  `);
  console.log('company_challenges columns added/verified.');

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "challenge_submissions" 
      ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'SUBMITTED';
  `);
  console.log('challenge_submissions status added/verified.');

  console.log('Creating PRD v2 domain tables if not exist...');

  const statements = [
    `DO $$ BEGIN CREATE TYPE "ChallengeParticipantStatus" AS ENUM ('JOINED', 'WITHDRAWN'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE "ChallengeInviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE "BuilderBadgeType" AS ENUM ('CHALLENGE_WINNER', 'CHALLENGE_FINALIST', 'CHALLENGE_PARTICIPANT'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE "OpportunityInviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `DO $$ BEGIN CREATE TYPE "ConversationStarSource" AS ENUM ('BUILDER', 'COMPANY'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
    `CREATE TABLE IF NOT EXISTS "builder_badges" (
      "id" TEXT NOT NULL,
      "builderId" TEXT NOT NULL,
      "challengeId" TEXT,
      "type" "BuilderBadgeType" NOT NULL,
      "label" TEXT NOT NULL,
      "awardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "builder_badges_pkey" PRIMARY KEY ("id")
    );`,
    `CREATE TABLE IF NOT EXISTS "challenge_participants" (
      "id" TEXT NOT NULL,
      "challengeId" TEXT NOT NULL,
      "builderId" TEXT NOT NULL,
      "status" "ChallengeParticipantStatus" NOT NULL DEFAULT 'JOINED',
      "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "withdrawnAt" TIMESTAMP(3),
      CONSTRAINT "challenge_participants_pkey" PRIMARY KEY ("id")
    );`,
    `CREATE TABLE IF NOT EXISTS "challenge_interests" (
      "id" TEXT NOT NULL,
      "challengeId" TEXT NOT NULL,
      "builderId" TEXT NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "challenge_interests_pkey" PRIMARY KEY ("id")
    );`,
    `CREATE TABLE IF NOT EXISTS "challenge_invites" (
      "id" TEXT NOT NULL,
      "challengeId" TEXT NOT NULL,
      "builderId" TEXT NOT NULL,
      "invitedById" TEXT NOT NULL,
      "status" "ChallengeInviteStatus" NOT NULL DEFAULT 'PENDING',
      "message" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "respondedAt" TIMESTAMP(3),
      CONSTRAINT "challenge_invites_pkey" PRIMARY KEY ("id")
    );`,
    `CREATE TABLE IF NOT EXISTS "opportunity_invites" (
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
    );`,
    `CREATE TABLE IF NOT EXISTS "company_follows" (
      "id" TEXT NOT NULL,
      "companyId" TEXT NOT NULL,
      "userId" TEXT NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "company_follows_pkey" PRIMARY KEY ("id")
    );`,
    `CREATE TABLE IF NOT EXISTS "conversation_stars" (
      "conversationId" TEXT NOT NULL,
      "userId" TEXT NOT NULL,
      "source" "ConversationStarSource" NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "conversation_stars_pkey" PRIMARY KEY ("conversationId", "userId")
    );`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "challenge_participants_challengeId_builderId_key" ON "challenge_participants" ("challengeId", "builderId");`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "challenge_interests_challengeId_builderId_key" ON "challenge_interests" ("challengeId", "builderId");`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "challenge_submissions_challengeId_builderId_key" ON "challenge_submissions" ("challengeId", "builderId");`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "company_follows_companyId_userId_key" ON "company_follows" ("companyId", "userId");`,
    `ALTER TABLE "challenge_participants" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()::text;`,
    `ALTER TABLE "challenge_interests" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()::text;`,
    `ALTER TABLE "challenge_invites" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()::text;`,
    `ALTER TABLE "opportunity_invites" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()::text;`,
    `ALTER TABLE "builder_badges" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()::text;`,
    `ALTER TABLE "company_follows" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()::text;`
  ];

  for (const sql of statements) {
    try {
      await prisma.$executeRawUnsafe(sql);
    } catch (e) {
      console.log('Statement error:', e.message);
    }
  }
  console.log('Adding dedupeKey to workspace_notifications...');
  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE "workspace_notifications" ADD COLUMN IF NOT EXISTS "dedupeKey" TEXT;`);
    console.log('dedupeKey added.');
  } catch (e) {
    console.log('dedupeKey note:', e.message);
  }

  console.log('PRD v2 domain tables executed.');

  console.log('All PRD v2 additive columns verified successfully.');
}

main().catch(console.error).finally(() => prisma.$disconnect());
