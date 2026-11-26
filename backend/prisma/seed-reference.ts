// Reference data every environment needs from day one: the skill taxonomy and the
// proof templates. Idempotent upserts and no user fixtures, so the migrate container
// runs it after `prisma migrate deploy` on every production deploy.
import { prisma } from '../src/lib/prisma.js';
import { seedProofTemplates, seedSkillTaxonomy } from './seed.js';

try {
  await seedSkillTaxonomy();
  await seedProofTemplates();
  console.log('seed-reference: skill taxonomy and proof templates are up to date');
} catch (err: unknown) {
  console.error(err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
