CREATE TABLE auth_sessions (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3)
);
CREATE INDEX "auth_sessions_userId_revokedAt_idx" ON auth_sessions ("userId", "revokedAt");
CREATE INDEX "auth_sessions_expiresAt_idx" ON auth_sessions ("expiresAt");
ALTER TABLE refresh_tokens ADD COLUMN "sessionId" TEXT REFERENCES auth_sessions(id) ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "refresh_tokens_sessionId_idx" ON refresh_tokens ("sessionId");
-- Deliberate session cutover: pre-session credentials must sign in once again.
UPDATE refresh_tokens SET "revokedAt" = CURRENT_TIMESTAMP WHERE "revokedAt" IS NULL;
UPDATE auth_credentials SET "tokenVersion" = "tokenVersion" + 1;
ALTER TABLE email_outbox ADD COLUMN "lockedUntil" TIMESTAMP(3), ADD COLUMN "lockedBy" TEXT;
CREATE INDEX "applications_builderId_createdAt_id_idx" ON applications ("builderId", "createdAt" DESC, id DESC);
CREATE INDEX "proof_files_objectId_idx" ON proof_files ("objectId");

-- Talent aggregates scan only the published public subset; covering columns
-- avoid fetching proof bodies and support owner counts / latest publication.
CREATE INDEX proofs_talent_owner_idx ON proofs ("ownerId", "publishedAt" DESC) INCLUDE (id)
  WHERE status IN ('PUBLISHED','FEATURED') AND visibility = 'PUBLIC' AND "archivedAt" IS NULL;
