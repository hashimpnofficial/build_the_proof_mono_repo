-- Builder availability and expected hourly rate, used by company Find Talent filters.
CREATE TYPE "AvailabilityStatus" AS ENUM ('OPEN_TO_WORK', 'OPEN_TO_OFFERS', 'NOT_AVAILABLE');
ALTER TABLE "builder_profiles" ADD COLUMN "availability" "AvailabilityStatus";
ALTER TABLE "builder_profiles" ADD COLUMN "hourlyRate" INTEGER;
ALTER TABLE "builder_profiles" ADD CONSTRAINT "builder_profiles_hourly_rate_range" CHECK ("hourlyRate" IS NULL OR ("hourlyRate" >= 0 AND "hourlyRate" <= 1000000));
