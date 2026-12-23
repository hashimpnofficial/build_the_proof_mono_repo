-- An image uploaded only to be the cover of a proof. Existing proofs keep using the first image on their page.
ALTER TABLE "proofs" ADD COLUMN "coverObjectId" TEXT;
