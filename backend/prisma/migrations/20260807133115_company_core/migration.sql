-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CompanySizeBand" AS ENUM ('SIZE_1_10', 'SIZE_11_50', 'SIZE_51_200', 'SIZE_201_500', 'SIZE_501_1000', 'SIZE_1001_5000', 'SIZE_5000_PLUS');

-- CreateEnum
CREATE TYPE "Industry" AS ENUM ('TECHNOLOGY', 'FINANCE', 'HEALTHCARE', 'EDUCATION', 'RETAIL', 'MANUFACTURING', 'MEDIA', 'CONSULTING', 'NONPROFIT', 'GOVERNMENT', 'HOSPITALITY', 'TRANSPORT', 'ENERGY', 'REAL_ESTATE', 'OTHER');

-- AlterTable
-- Ticket 100 owns the full companies schema per docs/database/schema.prisma, though
-- only the bare CRUD + slug logic below is wired up this ticket — logo/career-page
-- (101), verification workflow (105) and suspension (admin) fill in the rest of the
-- columns' behaviour later without a second migration touching this table.
ALTER TABLE "companies" ADD COLUMN     "brandColor" TEXT,
ADD COLUMN     "careerAbout" TEXT,
ADD COLUMN     "careerHeadline" TEXT,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "displayName" TEXT NOT NULL,
ADD COLUMN     "foundedYear" INTEGER,
ADD COLUMN     "industry" "Industry",
ADD COLUMN     "isCareerPageLive" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isSuspended" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "legalName" TEXT NOT NULL,
ADD COLUMN     "logoObjectId" TEXT,
ADD COLUMN     "sizeBand" "CompanySizeBand",
ADD COLUMN     "slug" TEXT NOT NULL,
ADD COLUMN     "suspendedAt" TIMESTAMP(3),
ADD COLUMN     "suspensionReason" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "verificationReason" TEXT,
ADD COLUMN     "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "website" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "companies_slug_key" ON "companies"("slug");

-- CreateIndex
CREATE INDEX "companies_verificationStatus_createdAt_idx" ON "companies"("verificationStatus", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "companies_isSuspended_idx" ON "companies"("isSuspended");
