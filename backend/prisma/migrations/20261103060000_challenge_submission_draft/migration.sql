-- A builder's unsent submission (chosen proof, note, ticked deliverables). Never visible to the company.
ALTER TABLE "challenge_participants" ADD COLUMN "draft" JSONB;
