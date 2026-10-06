import { promises as fs } from 'node:fs';
import { PrismaClient, PlatformRole, ProfileVisibility, UserStatus, VerificationStatus } from '@prisma/client';

const prisma = new PrismaClient();

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function parseLegacyDate(val: string | null | undefined): Date | null {
  if (!val) return null;
  if (val.toLowerCase() === 'today') return new Date();
  if (val.toLowerCase() === 'tba') return null;
  const parsed = new Date(val);
  if (isNaN(parsed.getTime())) {
    console.warn(`Unparseable date: ${val}`);
    return null;
  }
  return parsed;
}

function mapStatus(status: string): VerificationStatus {
  switch (status.toLowerCase()) {
    case 'published':
    case 'verified':
      return VerificationStatus.VERIFIED;
    case 'draft':
      return VerificationStatus.UNVERIFIED;
    case 'pending verification':
    case 'under review':
      return VerificationStatus.PENDING;
    case 'changes requested':
    case 'rejected':
      return VerificationStatus.REJECTED;
    default:
      return VerificationStatus.UNVERIFIED;
  }
}

async function runMigration(dumpFile: string) {
  console.log(`Reading Firestore dump from ${dumpFile}...`);
  const rawData = await fs.readFile(dumpFile, 'utf8');
  const firestore = JSON.parse(rawData);

  // Example expected structure: { profiles: [...], companies: [...], proofs: [...] }
  
  const profiles = firestore.profiles || [];
  const proofs = firestore.proofs || [];
  
  console.log(`Found ${profiles.length} profiles and ${proofs.length} proofs.`);

  for (const prof of profiles) {
    // Upsert User
    const userRole = prof.role === 'company' ? PlatformRole.COMPANY_USER : PlatformRole.BUILDER;
    const user = await prisma.user.upsert({
      where: { email: prof.email },
      update: {},
      create: {
        id: prof.id, // Keep old ID if possible or generate new
        email: prof.email,
        passwordHash: 'LEGACY_MIGRATION', // Must reset password
        role: userRole,
        status: UserStatus.ACTIVE,
      }
    });

    if (userRole === PlatformRole.BUILDER) {
      await prisma.builderProfile.upsert({
        where: { userId: user.id },
        update: {},
        create: {
          userId: user.id,
          username: slugify(prof.name || prof.email.split('@')[0]),
          visibility: ProfileVisibility.PUBLIC,
          headline: prof.headline || '',
          bio: prof.bio || '',
          location: prof.location,
          phone: prof.phone,
        }
      });
    }
    console.log(`Migrated user: ${prof.email}`);
  }

  for (const p of proofs) {
    const ownerId = p.ownerId; // Need to ensure owner exists
    const user = await prisma.user.findUnique({ where: { id: ownerId } });
    
    if (user) {
      // Find category ID matching name or create fallback
      const catSlug = slugify(p.category || 'other');
      const category = await prisma.skillCategory.upsert({
        where: { slug: catSlug },
        update: {},
        create: {
          name: p.category || 'Other',
          slug: catSlug,
          description: 'Migrated category',
        }
      });

      await prisma.proof.upsert({
        where: { slug: p.slug },
        update: {},
        create: {
          ownerId: user.id,
          slug: p.slug,
          title: p.title || 'Untitled Proof',
          summary: p.description || '',
          description: p.description || '',
          skillCategoryId: category.id,
          status: mapStatus(p.status || 'Draft'),
          createdAt: parseLegacyDate(p.createdAt) || new Date(),
          updatedAt: parseLegacyDate(p.updatedAt) || new Date(),
        }
      });
      console.log(`Migrated proof: ${p.slug}`);
    } else {
      console.warn(`Skipping proof ${p.slug} - owner ${ownerId} not found`);
    }
  }

  console.log('Migration complete.');
}

const args = process.argv.slice(2);
if (args.length < 1) {
  console.error("Usage: npx tsx migrate-from-firestore.ts <path-to-json-dump>");
  process.exit(1);
}

runMigration(args[0]).catch(console.error).finally(() => prisma.$disconnect());
