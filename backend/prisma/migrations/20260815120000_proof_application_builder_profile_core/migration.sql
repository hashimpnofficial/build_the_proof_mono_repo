-- CreateEnum
CREATE TYPE "ProfileVisibility" AS ENUM ('PUBLIC', 'COMPANY_ONLY', 'PRIVATE');

-- CreateEnum
CREATE TYPE "ProofStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'REVISION_REQUESTED', 'VERIFIED', 'REJECTED', 'FEATURED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ProofFileKind" AS ENUM ('FILE', 'LINK');

-- CreateEnum
CREATE TYPE "ReviewDecision" AS ENUM ('VERIFIED', 'REVISION_REQUESTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ApplicationStage" AS ENUM ('APPLIED', 'PROOF_REVIEW', 'QUALIFIED', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED');

-- CreateTable
CREATE TABLE "builder_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "headline" TEXT,
    "bio" TEXT,
    "location" TEXT,
    "phone" TEXT,
    "avatarObjectId" TEXT,
    "showEmail" BOOLEAN NOT NULL DEFAULT false,
    "showPhone" BOOLEAN NOT NULL DEFAULT false,
    "visibility" "ProfileVisibility" NOT NULL DEFAULT 'PUBLIC',
    "resumeObjectId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "builder_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "builder_skills" (
    "profileId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,

    CONSTRAINT "builder_skills_pkey" PRIMARY KEY ("profileId","skillId")
);

-- CreateTable
CREATE TABLE "experience_entries" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "experience_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "education_entries" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "institution" TEXT NOT NULL,
    "degree" TEXT,
    "field" TEXT,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "education_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_links" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proof_templates" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "prompts" JSONB NOT NULL,
    "evidenceChecklist" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "proof_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proofs" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "ProofStatus" NOT NULL DEFAULT 'DRAFT',
    "skillCategoryId" TEXT NOT NULL,
    "roleTitle" TEXT,
    "challenge" TEXT,
    "contribution" TEXT,
    "outcome" TEXT,
    "timelineStart" TIMESTAMP(3),
    "timelineEnd" TIMESTAMP(3),
    "tools" TEXT[],
    "submitCount" INTEGER NOT NULL DEFAULT 0,
    "reviewerId" TEXT,
    "templateId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "featuredAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "claimedAt" TIMESTAMP(3),

    CONSTRAINT "proofs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proof_skills" (
    "proofId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,

    CONSTRAINT "proof_skills_pkey" PRIMARY KEY ("proofId","skillId")
);

-- CreateTable
CREATE TABLE "proof_files" (
    "id" TEXT NOT NULL,
    "proofId" TEXT NOT NULL,
    "kind" "ProofFileKind" NOT NULL,
    "objectId" TEXT,
    "url" TEXT,
    "label" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "proof_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proof_status_events" (
    "id" TEXT NOT NULL,
    "proofId" TEXT NOT NULL,
    "fromStatus" "ProofStatus",
    "toStatus" "ProofStatus" NOT NULL,
    "actorId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proof_status_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proof_reviews" (
    "id" TEXT NOT NULL,
    "proofId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "decision" "ReviewDecision" NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proof_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proof_metrics" (
    "proofId" TEXT NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "bookmarks" INTEGER NOT NULL DEFAULT 0,
    "shares" INTEGER NOT NULL DEFAULT 0,
    "lastCalculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proof_metrics_pkey" PRIMARY KEY ("proofId")
);

-- CreateTable
CREATE TABLE "proof_views" (
    "id" TEXT NOT NULL,
    "proofId" TEXT NOT NULL,
    "viewerHash" TEXT NOT NULL,
    "viewedOn" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proof_views_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proof_saves" (
    "proofId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proof_saves_pkey" PRIMARY KEY ("proofId","userId")
);

-- CreateTable
CREATE TABLE "company_verification_documents" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "objectId" TEXT NOT NULL,
    "label" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "company_verification_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "builderId" TEXT NOT NULL,
    "coverNote" TEXT,
    "stage" "ApplicationStage" NOT NULL DEFAULT 'APPLIED',
    "stageChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rejectionReason" TEXT,
    "candidateMessage" TEXT,
    "internalNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "withdrawnAt" TIMESTAMP(3),

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_proofs" (
    "applicationId" TEXT NOT NULL,
    "proofId" TEXT NOT NULL,
    "snapshotTitle" TEXT NOT NULL,
    "snapshotSummary" TEXT NOT NULL,
    "snapshotSlug" TEXT NOT NULL,
    "snapshotVerifiedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "application_proofs_pkey" PRIMARY KEY ("applicationId","proofId")
);

-- CreateTable
CREATE TABLE "application_stage_events" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "fromStage" "ApplicationStage",
    "toStage" "ApplicationStage" NOT NULL,
    "actorId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "application_stage_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "builder_profiles_userId_key" ON "builder_profiles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "builder_profiles_username_key" ON "builder_profiles"("username");

-- CreateIndex
CREATE INDEX "experience_entries_profileId_idx" ON "experience_entries"("profileId");

-- CreateIndex
CREATE INDEX "education_entries_profileId_idx" ON "education_entries"("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "social_links_profileId_label_key" ON "social_links"("profileId", "label");

-- CreateIndex
CREATE UNIQUE INDEX "proof_templates_slug_key" ON "proof_templates"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "proofs_slug_key" ON "proofs"("slug");

-- CreateIndex
CREATE INDEX "proofs_ownerId_status_createdAt_id_idx" ON "proofs"("ownerId", "status", "createdAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "proofs_status_skillCategoryId_idx" ON "proofs"("status", "skillCategoryId");

-- CreateIndex
CREATE INDEX "proof_skills_skillId_idx" ON "proof_skills"("skillId");

-- CreateIndex
CREATE INDEX "proof_files_proofId_sortOrder_idx" ON "proof_files"("proofId", "sortOrder");

-- CreateIndex
CREATE INDEX "proof_status_events_proofId_createdAt_idx" ON "proof_status_events"("proofId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "proof_reviews_proofId_createdAt_idx" ON "proof_reviews"("proofId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "proof_views_proofId_viewerHash_viewedOn_key" ON "proof_views"("proofId", "viewerHash", "viewedOn");

-- CreateIndex
CREATE INDEX "proof_views_proofId_viewedOn_idx" ON "proof_views"("proofId", "viewedOn");

-- CreateIndex
CREATE INDEX "company_verification_documents_companyId_idx" ON "company_verification_documents"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "company_verification_documents_objectId_key" ON "company_verification_documents"("objectId");

-- CreateIndex
CREATE UNIQUE INDEX "applications_opportunityId_builderId_key" ON "applications"("opportunityId", "builderId");

-- CreateIndex
CREATE INDEX "applications_opportunityId_stage_createdAt_id_idx" ON "applications"("opportunityId", "stage", "createdAt" DESC, "id" DESC);

-- AddForeignKey
ALTER TABLE "builder_profiles" ADD CONSTRAINT "builder_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "builder_skills" ADD CONSTRAINT "builder_skills_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "builder_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "builder_skills" ADD CONSTRAINT "builder_skills_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "experience_entries" ADD CONSTRAINT "experience_entries_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "builder_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "education_entries" ADD CONSTRAINT "education_entries_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "builder_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_links" ADD CONSTRAINT "social_links_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "builder_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proofs" ADD CONSTRAINT "proofs_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proofs" ADD CONSTRAINT "proofs_skillCategoryId_fkey" FOREIGN KEY ("skillCategoryId") REFERENCES "skill_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proofs" ADD CONSTRAINT "proofs_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proofs" ADD CONSTRAINT "proofs_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "proof_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_skills" ADD CONSTRAINT "proof_skills_proofId_fkey" FOREIGN KEY ("proofId") REFERENCES "proofs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_skills" ADD CONSTRAINT "proof_skills_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_files" ADD CONSTRAINT "proof_files_proofId_fkey" FOREIGN KEY ("proofId") REFERENCES "proofs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_files" ADD CONSTRAINT "proof_files_objectId_fkey" FOREIGN KEY ("objectId") REFERENCES "storage_objects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_status_events" ADD CONSTRAINT "proof_status_events_proofId_fkey" FOREIGN KEY ("proofId") REFERENCES "proofs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_status_events" ADD CONSTRAINT "proof_status_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_reviews" ADD CONSTRAINT "proof_reviews_proofId_fkey" FOREIGN KEY ("proofId") REFERENCES "proofs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_reviews" ADD CONSTRAINT "proof_reviews_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_metrics" ADD CONSTRAINT "proof_metrics_proofId_fkey" FOREIGN KEY ("proofId") REFERENCES "proofs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_views" ADD CONSTRAINT "proof_views_proofId_fkey" FOREIGN KEY ("proofId") REFERENCES "proofs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_saves" ADD CONSTRAINT "proof_saves_proofId_fkey" FOREIGN KEY ("proofId") REFERENCES "proofs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_saves" ADD CONSTRAINT "proof_saves_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_verification_documents" ADD CONSTRAINT "company_verification_documents_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_verification_documents" ADD CONSTRAINT "company_verification_documents_objectId_fkey" FOREIGN KEY ("objectId") REFERENCES "storage_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_builderId_fkey" FOREIGN KEY ("builderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_proofs" ADD CONSTRAINT "application_proofs_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_proofs" ADD CONSTRAINT "application_proofs_proofId_fkey" FOREIGN KEY ("proofId") REFERENCES "proofs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_stage_events" ADD CONSTRAINT "application_stage_events_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_stage_events" ADD CONSTRAINT "application_stage_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (migrations.md §4) — scoped to the tables this migration creates.

-- §4.1 Partial unique index: case-insensitive username uniqueness.
CREATE UNIQUE INDEX "builder_profiles_username_lower_idx" ON "builder_profiles" (lower("username"));

-- §4.2 Partial indexes for the public read paths.
CREATE INDEX "proofs_public_idx" ON "proofs" ("verifiedAt" DESC, "id" DESC) WHERE "status" IN ('VERIFIED', 'FEATURED');

CREATE INDEX "proofs_review_queue_idx" ON "proofs" ("submittedAt" ASC) WHERE "status" = 'SUBMITTED';

CREATE INDEX "applications_active_idx" ON "applications" ("opportunityId", "stage") WHERE "stage" NOT IN ('HIRED', 'REJECTED') AND "withdrawnAt" IS NULL;

-- §4.3 Check constraints.

-- A proof_files row is a FILE or a LINK, never both, never neither.
ALTER TABLE "proof_files" ADD CONSTRAINT "proof_files_kind_shape" CHECK (
  ("kind" = 'FILE' AND "objectId" IS NOT NULL AND "url" IS NULL) OR
  ("kind" = 'LINK' AND "url" IS NOT NULL AND "objectId" IS NULL)
);

-- Date sanity.
ALTER TABLE "experience_entries" ADD CONSTRAINT "experience_dates_ordered"
  CHECK ("endDate" IS NULL OR "endDate" >= "startDate");
ALTER TABLE "education_entries" ADD CONSTRAINT "education_dates_ordered"
  CHECK ("endDate" IS NULL OR "startDate" IS NULL OR "endDate" >= "startDate");
ALTER TABLE "proofs" ADD CONSTRAINT "proof_timeline_ordered"
  CHECK ("timelineEnd" IS NULL OR "timelineStart" IS NULL OR "timelineEnd" >= "timelineStart");

-- Counters can never go negative, whatever a bug does.
ALTER TABLE "proof_metrics" ADD CONSTRAINT "proof_metrics_non_negative"
  CHECK ("views" >= 0 AND "bookmarks" >= 0 AND "shares" >= 0);

-- A verified proof must record when.
ALTER TABLE "proofs" ADD CONSTRAINT "proof_verified_at_present" CHECK (
  "status" NOT IN ('VERIFIED', 'FEATURED') OR "verifiedAt" IS NOT NULL
);

-- §4.4 Trigram indexes for search. pg_trgm was already enabled by 005's skill_taxonomy migration.
CREATE INDEX "proofs_title_trgm_idx" ON "proofs" USING gin ("title" gin_trgm_ops);

CREATE INDEX "builder_profiles_search_trgm_idx" ON "builder_profiles" USING gin ((coalesce("headline", '') || ' ' || coalesce("bio", '')) gin_trgm_ops);
