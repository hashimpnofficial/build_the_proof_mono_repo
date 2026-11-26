-- A company deleted by its owner while applications, submissions or messages still reference it
-- is kept as an anonymised tombstone instead of being removed.
ALTER TABLE "companies" ADD COLUMN "deletedAt" TIMESTAMP(3);
