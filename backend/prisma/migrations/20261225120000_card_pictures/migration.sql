-- A small picture for cards, made from a proof's images, videos and documents. NULL status: none made yet, so existing files are picked up too.
ALTER TABLE "storage_objects"
  ADD COLUMN "cardStatus" "PreviewStatus",
  ADD COLUMN "cardAttempts" INTEGER NOT NULL DEFAULT 0;
