-- A builder can delete any proof, even one a company was sent. The application keeps its snapshot and
-- the proof's id; only the link to the live proof is cleared.
ALTER TABLE "application_proofs" ADD COLUMN "liveProofId" TEXT;
UPDATE "application_proofs" SET "liveProofId" = "proofId";
ALTER TABLE "application_proofs" DROP CONSTRAINT "application_proofs_proofId_fkey";
CREATE INDEX "application_proofs_liveProofId_idx" ON "application_proofs"("liveProofId");
ALTER TABLE "application_proofs" ADD CONSTRAINT "application_proofs_liveProofId_fkey" FOREIGN KEY ("liveProofId") REFERENCES "proofs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
