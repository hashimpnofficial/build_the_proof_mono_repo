-- CreateEnum
CREATE TYPE "StoragePurpose" AS ENUM ('PROOF_EVIDENCE', 'PROOF_COVER', 'AVATAR', 'RESUME', 'COMPANY_LOGO', 'VERIFICATION_DOC');

-- CreateEnum
CREATE TYPE "StorageStatus" AS ENUM ('PENDING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "storage_objects" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "purpose" "StoragePurpose" NOT NULL,
    "status" "StorageStatus" NOT NULL DEFAULT 'PENDING',
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "checksum" TEXT,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readyAt" TIMESTAMP(3),

    CONSTRAINT "storage_objects_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "storage_objects_key_key" ON "storage_objects"("key");

-- CreateIndex
CREATE INDEX "storage_objects_status_createdAt_idx" ON "storage_objects"("status", "createdAt");

-- CreateIndex
CREATE INDEX "storage_objects_uploadedById_purpose_idx" ON "storage_objects"("uploadedById", "purpose");

-- AddForeignKey
ALTER TABLE "storage_objects" ADD CONSTRAINT "storage_objects_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateIndex (raw SQL — Prisma cannot express partial indexes; see migrations.md §4.2)
-- Orphan-upload sweep: only PENDING rows are indexed, a small fraction of the table.
CREATE INDEX "storage_objects_pending_idx" ON "storage_objects" ("createdAt") WHERE "status" = 'PENDING';
