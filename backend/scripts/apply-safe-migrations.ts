import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function execBlock(description: string, sqlScript: string) {
  // Split script into individual SQL statements
  const statements = sqlScript
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--'));

  for (const statement of statements) {
    try {
      await prisma.$executeRawUnsafe(statement);
    } catch (err: any) {
      console.log(`[${description}] error: ${err.message}`);
    }
  }
  console.log(`✓ ${description}`);
}

async function main() {
  console.log('--- Executing statements individually ---');

  await execBlock('StoragePurpose enum', `
    ALTER TYPE "StoragePurpose" ADD VALUE IF NOT EXISTS 'COMPANY_MEDIA';
    ALTER TYPE "StoragePurpose" ADD VALUE IF NOT EXISTS 'CHALLENGE_RESOURCE';
    ALTER TYPE "StoragePurpose" ADD VALUE IF NOT EXISTS 'ARCHIVED_DOCUMENT';
  `);

  await execBlock('ProofStatus enum', `
    ALTER TYPE "ProofStatus" ADD VALUE IF NOT EXISTS 'PUBLISHED';
    ALTER TYPE "ProofStatus" ADD VALUE IF NOT EXISTS 'FEATURED';
    ALTER TYPE "ProofStatus" ADD VALUE IF NOT EXISTS 'ARCHIVED';
  `);

  await execBlock('auth_sessions table', `
    CREATE TABLE IF NOT EXISTS "auth_sessions" (
      "id" TEXT PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "expiresAt" TIMESTAMP(3) NOT NULL,
      "revokedAt" TIMESTAMP(3)
    );
    CREATE INDEX IF NOT EXISTS "auth_sessions_userId_revokedAt_idx" ON "auth_sessions" ("userId", "revokedAt");
    CREATE INDEX IF NOT EXISTS "auth_sessions_expiresAt_idx" ON "auth_sessions" ("expiresAt");
  `);

  await execBlock('saved_talent table', `
    CREATE TABLE IF NOT EXISTS "saved_talent" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "companyId" TEXT NOT NULL REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "builderId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "sourceTag" TEXT,
      "sourceChallengeId" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS "saved_talent_companyId_createdAt_idx" ON "saved_talent"("companyId", "createdAt");
    CREATE UNIQUE INDEX IF NOT EXISTS "saved_talent_companyId_builderId_key" ON "saved_talent"("companyId", "builderId");
  `);

  await execBlock('company_challenges table', `
    CREATE TABLE IF NOT EXISTS "company_challenges" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "companyId" TEXT NOT NULL REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "title" TEXT NOT NULL,
      "brief" JSONB NOT NULL DEFAULT '{}'::jsonb,
      "resourceObjectIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
      "status" "ChallengeStatus" NOT NULL DEFAULT 'DRAFT',
      "visibility" TEXT NOT NULL DEFAULT 'PUBLIC',
      "format" TEXT NOT NULL DEFAULT 'STANDARD',
      "linkedOpportunityId" TEXT,
      "startsAt" TIMESTAMP(3),
      "deadline" TIMESTAMP(3),
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS "company_challenges_companyId_createdAt_idx" ON "company_challenges"("companyId", "createdAt");
  `);

  await execBlock('challenge_submissions table', `
    CREATE TABLE IF NOT EXISTS "challenge_submissions" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "challengeId" TEXT NOT NULL REFERENCES "company_challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "builderId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "proofId" TEXT NOT NULL,
      "snapshot" JSONB NOT NULL DEFAULT '{}'::jsonb,
      "evidenceObjectIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
      "note" TEXT NOT NULL DEFAULT '',
      "reviewNote" TEXT NOT NULL DEFAULT '',
      "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
      "winnerRank" INTEGER,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "challenge_submissions_challengeId_builderId_key" ON "challenge_submissions"("challengeId", "builderId");
    CREATE UNIQUE INDEX IF NOT EXISTS "challenge_submissions_challengeId_winnerRank_key" ON "challenge_submissions"("challengeId", "winnerRank");
  `);

  await execBlock('conversations table', `
    CREATE TABLE IF NOT EXISTS "conversations" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "companyId" TEXT NOT NULL REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "builderId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS "conversations_companyId_updatedAt_idx" ON "conversations"("companyId", "updatedAt");
    CREATE INDEX IF NOT EXISTS "conversations_builderId_updatedAt_idx" ON "conversations"("builderId", "updatedAt");
    CREATE UNIQUE INDEX IF NOT EXISTS "conversations_companyId_builderId_key" ON "conversations"("companyId", "builderId");
  `);

  await execBlock('conversation_messages table', `
    CREATE TABLE IF NOT EXISTS "conversation_messages" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "conversationId" TEXT NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "senderId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "clientMessageId" TEXT NOT NULL,
      "text" TEXT NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS "conversation_messages_conversationId_createdAt_id_idx" ON "conversation_messages"("conversationId", "createdAt", "id");
    CREATE UNIQUE INDEX IF NOT EXISTS "conversation_messages_conversationId_senderId_clientMessage_key" ON "conversation_messages"("conversationId", "senderId", "clientMessageId");
  `);

  await execBlock('conversation_reads table', `
    CREATE TABLE IF NOT EXISTS "conversation_reads" (
      "conversationId" TEXT NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "readAt" TIMESTAMP(3) NOT NULL,
      PRIMARY KEY ("conversationId", "userId")
    );
  `);

  await execBlock('workspace_notifications table', `
    CREATE TABLE IF NOT EXISTS "workspace_notifications" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "companyId" TEXT,
      "kind" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "href" TEXT NOT NULL,
      "readAt" TIMESTAMP(3),
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS "workspace_notifications_userId_createdAt_idx" ON "workspace_notifications"("userId", "createdAt");
  `);

  await execBlock('opportunity_saves table', `
    CREATE TABLE IF NOT EXISTS "opportunity_saves" (
      "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "opportunityId" TEXT NOT NULL REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY ("userId", "opportunityId")
    );
    CREATE INDEX IF NOT EXISTS "opportunity_saves_userId_createdAt_opportunityId_idx" ON "opportunity_saves"("userId", "createdAt" DESC, "opportunityId" DESC);
  `);

  await execBlock('challenge_saves table', `
    CREATE TABLE IF NOT EXISTS "challenge_saves" (
      "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "challengeId" TEXT NOT NULL REFERENCES "company_challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY ("userId", "challengeId")
    );
    CREATE INDEX IF NOT EXISTS "challenge_saves_userId_createdAt_challengeId_idx" ON "challenge_saves"("userId", "createdAt" DESC, "challengeId" DESC);
  `);

  await execBlock('contact_submissions table', `
    CREATE TABLE IF NOT EXISTS "contact_submissions" (
      "id" TEXT PRIMARY KEY,
      "name" TEXT NOT NULL,
      "email" TEXT NOT NULL,
      "subject" TEXT NOT NULL,
      "message" TEXT NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await execBlock('email_outbox table', `
    CREATE TABLE IF NOT EXISTS "email_outbox" (
      "id" TEXT PRIMARY KEY,
      "recipient" TEXT NOT NULL,
      "subject" TEXT NOT NULL,
      "body" TEXT NOT NULL,
      "attempts" INTEGER NOT NULL DEFAULT 0,
      "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "sentAt" TIMESTAMP(3),
      "lastError" TEXT,
      "lockedUntil" TIMESTAMP(3),
      "lockedBy" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS "email_outbox_sentAt_availableAt_idx" ON "email_outbox" ("sentAt", "availableAt");
  `);

  await execBlock('refresh_tokens & proof_files columns', `
    ALTER TABLE "refresh_tokens" ADD COLUMN IF NOT EXISTS "sessionId" TEXT REFERENCES "auth_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    CREATE INDEX IF NOT EXISTS "refresh_tokens_sessionId_idx" ON "refresh_tokens" ("sessionId");
    ALTER TABLE "proof_files" ADD COLUMN IF NOT EXISTS "description" TEXT;
    ALTER TABLE "proof_files" ADD COLUMN IF NOT EXISTS "presentation" TEXT NOT NULL DEFAULT 'LINK';
    CREATE INDEX IF NOT EXISTS "proof_files_objectId_idx" ON "proof_files" ("objectId");
  `);

  console.log('--- Checking DB Query with Prisma ---');
  const count = await prisma.proof.count();
  console.log('Successfully queried proofs count:', count);
  const challengeCount = await prisma.companyChallenge.count();
  console.log('Successfully queried company_challenges count:', challengeCount);
  const convCount = await prisma.conversation.count();
  console.log('Successfully queried conversations count:', convCount);
}

main()
  .catch(err => {
    console.error('Fatal execution error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
