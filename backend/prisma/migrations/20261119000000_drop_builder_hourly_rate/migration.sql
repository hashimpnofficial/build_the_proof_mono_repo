-- Expected hourly rate was removed from the product.
ALTER TABLE "builder_profiles" DROP CONSTRAINT IF EXISTS "builder_profiles_hourly_rate_range";
ALTER TABLE "builder_profiles" DROP COLUMN IF EXISTS "hourlyRate";
