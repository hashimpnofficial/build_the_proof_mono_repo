-- What a candidate is told, kept apart from the notes only the company's team can read.
-- New columns on purpose: "notes" and "note" already hold private text, so they are never shown to candidates.
ALTER TABLE "interview_schedules" ADD COLUMN "meetingUrl" TEXT, ADD COLUMN "instructions" TEXT;
ALTER TABLE "application_stage_events" ADD COLUMN "candidateMessage" TEXT;
