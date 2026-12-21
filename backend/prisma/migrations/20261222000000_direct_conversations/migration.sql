-- Builders can message each other. A DIRECT conversation joins two builders (builderId < peerId)
-- and has no company; existing conversations are all HIRING.
CREATE TYPE "ConversationKind" AS ENUM ('HIRING', 'DIRECT');

ALTER TABLE "conversations" ADD COLUMN "kind" "ConversationKind" NOT NULL DEFAULT 'HIRING',
ADD COLUMN "peerId" TEXT,
ADD COLUMN "startedById" TEXT,
ADD COLUMN "acceptedAt" TIMESTAMP(3),
ADD COLUMN "declinedAt" TIMESTAMP(3),
ALTER COLUMN "companyId" DROP NOT NULL;

ALTER TABLE "conversations" ADD CONSTRAINT "conversations_kind_parties_check" CHECK (
  ("kind" = 'HIRING' AND "companyId" IS NOT NULL AND "peerId" IS NULL)
  OR ("kind" = 'DIRECT' AND "companyId" IS NULL AND "peerId" IS NOT NULL AND "builderId" < "peerId")
);

CREATE UNIQUE INDEX "conversations_builderId_peerId_key" ON "conversations"("builderId", "peerId");

CREATE INDEX "conversations_peerId_updatedAt_idx" ON "conversations"("peerId", "updatedAt");

ALTER TABLE "conversations" ADD CONSTRAINT "conversations_peerId_fkey" FOREIGN KEY ("peerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "builder_profiles" ADD COLUMN "allowBuilderMessages" BOOLEAN NOT NULL DEFAULT true;
