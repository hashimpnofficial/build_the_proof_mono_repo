-- Run after a verified backup. Historical approval data is retained outside
-- the application's public schema; rejected work is never auto-published.
CREATE SCHEMA IF NOT EXISTS legacy;
CREATE TABLE legacy.company_approval AS SELECT "id", "verificationStatus"::text AS status, "verificationReason", "verifiedAt" FROM companies;
CREATE TABLE legacy.proof_status_events AS SELECT id, "proofId", "fromStatus"::text AS "fromStatus", "toStatus"::text AS "toStatus", "actorId", "createdAt" FROM proof_status_events;
CREATE TABLE legacy.proof_approval AS SELECT "id", "status"::text AS status, "reviewerId", "verifiedAt", "claimedAt" FROM proofs;
ALTER TABLE proof_reviews SET SCHEMA legacy;
ALTER TYPE "ReviewDecision" SET SCHEMA legacy;
ALTER TABLE company_verification_documents SET SCHEMA legacy;

UPDATE refresh_tokens SET "revokedAt" = CURRENT_TIMESTAMP WHERE "userId" IN (SELECT id FROM users WHERE role = 'ADMIN');
UPDATE auth_credentials SET "tokenVersion" = "tokenVersion" + 1, "passwordHash" = NULL WHERE "userId" IN (SELECT id FROM users WHERE role = 'ADMIN');
UPDATE users SET status = 'DELETED', role = 'BUILDER' WHERE role = 'ADMIN';
ALTER TYPE "PlatformRole" RENAME TO "PlatformRole_old";
CREATE TYPE "PlatformRole" AS ENUM ('BUILDER', 'MENTOR', 'PARTNER', 'COMPANY_USER');
ALTER TABLE users ALTER COLUMN role DROP DEFAULT;
ALTER TABLE users ALTER COLUMN role TYPE "PlatformRole" USING role::text::"PlatformRole";
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'BUILDER';
DROP TYPE "PlatformRole_old";

ALTER TABLE proofs DROP CONSTRAINT IF EXISTS proof_verified_at_present;
DROP INDEX IF EXISTS proofs_public_idx;
DROP INDEX IF EXISTS proofs_review_queue_idx;
ALTER TYPE "ProofStatus" RENAME TO "ProofStatus_old";
CREATE TYPE "ProofStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'FEATURED', 'ARCHIVED');
ALTER TABLE proofs ALTER COLUMN status DROP DEFAULT;
ALTER TABLE proofs ALTER COLUMN status TYPE "ProofStatus" USING (CASE WHEN status::text = 'VERIFIED' THEN 'PUBLISHED' WHEN status::text IN ('FEATURED','ARCHIVED') THEN status::text ELSE 'DRAFT' END)::"ProofStatus";
ALTER TABLE proofs ALTER COLUMN status SET DEFAULT 'DRAFT';
ALTER TABLE proof_status_events ALTER COLUMN "fromStatus" TYPE "ProofStatus" USING (CASE WHEN "fromStatus" IS NULL THEN NULL WHEN "fromStatus"::text = 'VERIFIED' THEN 'PUBLISHED' WHEN "fromStatus"::text IN ('FEATURED','ARCHIVED') THEN "fromStatus"::text ELSE 'DRAFT' END)::"ProofStatus";
ALTER TABLE proof_status_events ALTER COLUMN "toStatus" TYPE "ProofStatus" USING (CASE WHEN "toStatus"::text = 'VERIFIED' THEN 'PUBLISHED' WHEN "toStatus"::text IN ('FEATURED','ARCHIVED') THEN "toStatus"::text ELSE 'DRAFT' END)::"ProofStatus";
DROP TYPE "ProofStatus_old";
ALTER TABLE proofs RENAME COLUMN "verifiedAt" TO "publishedAt";
ALTER TABLE proofs DROP COLUMN "reviewerId", DROP COLUMN "claimedAt";
ALTER TABLE proofs ALTER COLUMN "skillCategoryId" DROP NOT NULL;
CREATE TYPE "ProofVisibility" AS ENUM ('PUBLIC','UNLISTED','PRIVATE');
ALTER TABLE proofs ADD COLUMN "visibility" "ProofVisibility" NOT NULL DEFAULT 'PUBLIC', ADD COLUMN "proofType" TEXT NOT NULL DEFAULT 'PROJECT', ADD COLUMN "clientType" TEXT, ADD COLUMN "clientName" TEXT, ADD COLUMN "showClientName" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "durationText" TEXT, ADD COLUMN "approach" TEXT, ADD COLUMN "solution" TEXT, ADD COLUMN "keyOutcomes" TEXT, ADD COLUMN "methods" TEXT;
ALTER TABLE proofs ADD CONSTRAINT proof_published_at_present CHECK (status NOT IN ('PUBLISHED','FEATURED') OR "publishedAt" IS NOT NULL);
CREATE INDEX proofs_public_idx ON proofs ("publishedAt" DESC, id DESC) WHERE status IN ('PUBLISHED','FEATURED') AND visibility = 'PUBLIC';
ALTER TABLE proof_files ADD COLUMN description TEXT, ADD COLUMN presentation TEXT NOT NULL DEFAULT 'LINK';
ALTER TABLE application_proofs RENAME COLUMN "snapshotVerifiedAt" TO "snapshotPublishedAt";
ALTER TABLE application_proofs ALTER COLUMN "snapshotPublishedAt" DROP NOT NULL;
ALTER TABLE application_proofs ADD COLUMN snapshot JSONB NOT NULL DEFAULT '{}', ADD COLUMN "evidenceObjectIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], ADD COLUMN "consentedAt" TIMESTAMP(3);

DROP INDEX IF EXISTS "companies_verificationStatus_createdAt_idx";
ALTER TABLE companies DROP COLUMN "verificationStatus", DROP COLUMN "verificationReason", DROP COLUMN "verifiedAt";
DROP TYPE "VerificationStatus";
ALTER TYPE "StoragePurpose" RENAME VALUE 'VERIFICATION_DOC' TO 'ARCHIVED_DOCUMENT';

CREATE TABLE contact_submissions (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, subject TEXT NOT NULL, message TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE email_outbox (id TEXT PRIMARY KEY, recipient TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "sentAt" TIMESTAMP(3), "lastError" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "email_outbox_sentAt_availableAt_idx" ON email_outbox ("sentAt", "availableAt");
