-- Match the Prisma relations and retain bookmarks if an ID is updated.
ALTER TABLE opportunity_saves DROP CONSTRAINT "opportunity_saves_userId_fkey";
ALTER TABLE opportunity_saves DROP CONSTRAINT "opportunity_saves_opportunityId_fkey";
ALTER TABLE challenge_saves DROP CONSTRAINT "challenge_saves_userId_fkey";
ALTER TABLE challenge_saves DROP CONSTRAINT "challenge_saves_challengeId_fkey";
ALTER TABLE opportunity_saves ADD CONSTRAINT "opportunity_saves_userId_fkey" FOREIGN KEY ("userId") REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE opportunity_saves ADD CONSTRAINT "opportunity_saves_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES opportunities(id) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE challenge_saves ADD CONSTRAINT "challenge_saves_userId_fkey" FOREIGN KEY ("userId") REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE challenge_saves ADD CONSTRAINT "challenge_saves_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES company_challenges(id) ON DELETE CASCADE ON UPDATE CASCADE;
