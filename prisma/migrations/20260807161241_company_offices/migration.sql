-- CreateTable
CREATE TABLE "company_offices" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "addressLine1" TEXT NOT NULL,
    "addressLine2" TEXT,
    "city" TEXT NOT NULL,
    "region" TEXT,
    "postalCode" TEXT,
    "country" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_offices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "company_offices_companyId_idx" ON "company_offices"("companyId");

-- AddForeignKey
ALTER TABLE "company_offices" ADD CONSTRAINT "company_offices_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateIndex (raw SQL — Prisma cannot express partial indexes; see migrations.md §4.1)
-- At most one primary office per company. The backstop the demote-then-insert
-- transaction relies on; not routinely hit in correct operation.
CREATE UNIQUE INDEX "company_offices_single_primary_idx"
  ON "company_offices" ("companyId")
  WHERE "isPrimary" = true;
