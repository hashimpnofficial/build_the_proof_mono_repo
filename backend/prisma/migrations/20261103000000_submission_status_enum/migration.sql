-- Challenge submission status becomes a real enum (it was free text).
CREATE TYPE "ChallengeSubmissionStatus" AS ENUM ('SUBMITTED', 'SHORTLISTED', 'NOT_SELECTED', 'WINNER', 'DISQUALIFIED');
ALTER TABLE "challenge_submissions" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "challenge_submissions" ALTER COLUMN "status" TYPE "ChallengeSubmissionStatus" USING (
  CASE WHEN "status" IN ('SUBMITTED', 'SHORTLISTED', 'NOT_SELECTED', 'WINNER', 'DISQUALIFIED') THEN "status" ELSE 'SUBMITTED' END
)::"ChallengeSubmissionStatus";
ALTER TABLE "challenge_submissions" ALTER COLUMN "status" SET DEFAULT 'SUBMITTED';
