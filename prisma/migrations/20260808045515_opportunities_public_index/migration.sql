-- Partial index for the public job board read path (ticket 112, migrations.md §4.2).
-- The public listing is the highest-traffic query and touches only the
-- PUBLISHED minority of rows — a partial index keeps that hot set small.
CREATE INDEX "opportunities_public_idx"
  ON "opportunities" ("publishedAt" DESC, "id" DESC)
  WHERE "status" = 'PUBLISHED';
