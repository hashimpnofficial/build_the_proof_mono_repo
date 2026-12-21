-- One builder following another.
CREATE TABLE "builder_follows" (
    "id" TEXT NOT NULL,
    "builderId" TEXT NOT NULL,
    "followerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "builder_follows_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "builder_follows_followerId_createdAt_idx" ON "builder_follows"("followerId", "createdAt");

CREATE UNIQUE INDEX "builder_follows_builderId_followerId_key" ON "builder_follows"("builderId", "followerId");

ALTER TABLE "builder_follows" ADD CONSTRAINT "builder_follows_builderId_fkey" FOREIGN KEY ("builderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "builder_follows" ADD CONSTRAINT "builder_follows_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
