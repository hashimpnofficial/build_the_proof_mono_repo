-- Page pictures made from an uploaded document. NULL status: none made yet, so existing documents are picked up too.
CREATE TYPE "PreviewStatus" AS ENUM ('READY', 'FAILED');
ALTER TABLE "storage_objects"
  ADD COLUMN "previewStatus" "PreviewStatus",
  ADD COLUMN "previewAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "previewPageCount" INTEGER,
  ADD COLUMN "previewPages" JSONB;
