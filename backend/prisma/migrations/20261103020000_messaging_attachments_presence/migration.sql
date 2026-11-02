-- Message attachments (private files shared inside a conversation) and last-seen presence.
ALTER TYPE "StoragePurpose" ADD VALUE IF NOT EXISTS 'MESSAGE_ATTACHMENT';
ALTER TABLE "users" ADD COLUMN "lastSeenAt" TIMESTAMP(3);
CREATE TABLE "message_attachments" (
  "id" TEXT NOT NULL,
  "messageId" TEXT NOT NULL,
  "objectId" TEXT NOT NULL,
  "filename" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "message_attachments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "message_attachments_objectId_key" ON "message_attachments"("objectId");
CREATE INDEX "message_attachments_messageId_idx" ON "message_attachments"("messageId");
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "conversation_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
