-- CreateEnum
CREATE TYPE "OpportunityStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "OpportunityType" AS ENUM ('FULL_TIME', 'PART_TIME', 'INTERNSHIP', 'APPRENTICESHIP', 'FREELANCE', 'CONTRACT', 'CAMPUS', 'GRADUATE', 'REMOTE', 'WALK_IN');

-- CreateEnum
CREATE TYPE "WorkMode" AS ENUM ('ON_SITE', 'HYBRID', 'REMOTE');

-- CreateEnum
CREATE TYPE "ExperienceLevel" AS ENUM ('INTERN', 'ENTRY', 'JUNIOR', 'MID', 'SENIOR', 'LEAD');

-- CreateEnum
CREATE TYPE "CompensationPeriod" AS ENUM ('HOURLY', 'DAILY', 'MONTHLY', 'YEARLY', 'PROJECT');

-- CreateTable
CREATE TABLE "opportunities" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "responsibilities" TEXT,
    "requirements" TEXT,
    "type" "OpportunityType" NOT NULL,
    "workMode" "WorkMode" NOT NULL,
    "experienceLevel" "ExperienceLevel" NOT NULL,
    "officeId" TEXT,
    "locationText" TEXT,
    "compensationMin" INTEGER,
    "compensationMax" INTEGER,
    "compensationCurrency" TEXT,
    "compensationPeriod" "CompensationPeriod",
    "headcount" INTEGER NOT NULL DEFAULT 1,
    "applicationDeadline" TIMESTAMP(3),
    "hiringManagerId" TEXT,
    "status" "OpportunityStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "opportunities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opportunity_skills" (
    "opportunityId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    "isRequired" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "opportunity_skills_pkey" PRIMARY KEY ("opportunityId","skillId")
);

-- CreateIndex
CREATE INDEX "opportunities_companyId_status_createdAt_id_idx" ON "opportunities"("companyId", "status", "createdAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "opportunities_status_publishedAt_id_idx" ON "opportunities"("status", "publishedAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "opportunities_type_status_idx" ON "opportunities"("type", "status");

-- CreateIndex
CREATE INDEX "opportunities_hiringManagerId_status_idx" ON "opportunities"("hiringManagerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "opportunities_companyId_slug_key" ON "opportunities"("companyId", "slug");

-- CreateIndex
CREATE INDEX "opportunity_skills_skillId_idx" ON "opportunity_skills"("skillId");

-- AddForeignKey
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "company_offices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_hiringManagerId_fkey" FOREIGN KEY ("hiringManagerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_skills" ADD CONSTRAINT "opportunity_skills_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_skills" ADD CONSTRAINT "opportunity_skills_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateIndex (raw SQL — Prisma cannot express CHECK constraints; see migrations.md §4.3)
-- Compensation is all-or-nothing, and ordered.
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_compensation_shape" CHECK (
  ("compensationMin" IS NULL AND "compensationMax" IS NULL) OR
  ("compensationMin" IS NOT NULL AND "compensationMax" IS NOT NULL
     AND "compensationCurrency" IS NOT NULL
     AND "compensationPeriod" IS NOT NULL
     AND "compensationMin" <= "compensationMax")
);

-- An on-site or hybrid opportunity must name an office once published. Drafting
-- with no office at all is fine (BR-69) — the constraint only bites at PUBLISHED.
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_office_required" CHECK (
  "status" = 'DRAFT' OR "workMode" = 'REMOTE' OR "officeId" IS NOT NULL
);

ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_headcount_positive"
  CHECK ("headcount" >= 1);

-- Trigram index (migrations.md §4.4) for GET /companies/:companyId/opportunities?q=,
-- ticket 110's own list endpoint. pg_trgm was already enabled by 005's migration.
CREATE INDEX "opportunities_title_trgm_idx" ON "opportunities" USING gin ("title" gin_trgm_ops);
