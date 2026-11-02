-- Job category (domain) and optional education requirement on opportunities.
ALTER TABLE "opportunities" ADD COLUMN "skillCategoryId" TEXT;
ALTER TABLE "opportunities" ADD COLUMN "educationRequirement" TEXT;
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_skillCategoryId_fkey" FOREIGN KEY ("skillCategoryId") REFERENCES "skill_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_education_length" CHECK ("educationRequirement" IS NULL OR char_length("educationRequirement") <= 160);
CREATE INDEX "opportunities_skillCategoryId_idx" ON "opportunities"("skillCategoryId");
