-- Trigram indexes for GET /admin/companies?q= (migrations.md §4.4). pg_trgm
-- was already enabled by 005's skill_taxonomy migration.
CREATE INDEX "companies_display_name_trgm_idx" ON "companies" USING gin ("displayName" gin_trgm_ops);

CREATE INDEX "companies_legal_name_trgm_idx" ON "companies" USING gin ("legalName" gin_trgm_ops);
