-- CreateEnum
CREATE TYPE "HeardAboutSource" AS ENUM ('SEARCH_ENGINE', 'SOCIAL_MEDIA', 'FRIEND_REFERRAL', 'COLLEGE_UNIVERSITY', 'JOB_BOARD', 'BLOG_ARTICLE', 'OTHER');

-- CreateEnum
CREATE TYPE "AuthProviderName" AS ENUM ('GOOGLE');

-- CreateEnum
CREATE TYPE "BuilderType" AS ENUM ('STUDENT', 'EXPERIENCED');

-- AlterTable: Google-only signups have no password until they set one.
ALTER TABLE "auth_credentials" ALTER COLUMN "passwordHash" DROP NOT NULL;

-- AlterTable: onboarding wizard branch + "what field are you working in" survey answer.
ALTER TABLE "builder_profiles" ADD COLUMN     "builderType" "BuilderType",
ADD COLUMN     "primarySkillCategoryId" TEXT;

-- AlterTable: signup survey, answered once by every new user regardless of role.
ALTER TABLE "users" ADD COLUMN     "heardAboutOther" TEXT,
ADD COLUMN     "heardAboutSource" "HeardAboutSource",
ADD COLUMN     "onboardingCompletedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "oauth_accounts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "AuthProviderName" NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "oauth_accounts_userId_idx" ON "oauth_accounts"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_accounts_provider_providerAccountId_key" ON "oauth_accounts"("provider", "providerAccountId");

-- CreateIndex
CREATE INDEX "builder_profiles_primarySkillCategoryId_idx" ON "builder_profiles"("primarySkillCategoryId");

-- AddForeignKey
ALTER TABLE "oauth_accounts" ADD CONSTRAINT "oauth_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "builder_profiles" ADD CONSTRAINT "builder_profiles_primarySkillCategoryId_fkey" FOREIGN KEY ("primarySkillCategoryId") REFERENCES "skill_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
