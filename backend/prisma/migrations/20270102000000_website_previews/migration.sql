-- Websites linked from proofs: a picture of each, and whether it may be shown inside another page.
CREATE TABLE "website_previews" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "status" "PreviewStatus",
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "title" TEXT,
    "canEmbed" BOOLEAN NOT NULL DEFAULT false,
    "width" INTEGER,
    "height" INTEGER,
    "checkedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "website_previews_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "website_previews_url_key" ON "website_previews"("url");
CREATE INDEX "website_previews_status_attempts_idx" ON "website_previews"("status", "attempts");
