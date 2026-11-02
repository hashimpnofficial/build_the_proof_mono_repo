/**
 * Gives an existing account the ADMIN role so it can use the moderation API.
 *   npx tsx scripts/make-admin.ts person@example.com
 * Run it on the server against the production DATABASE_URL. Use "--remove" to demote.
 */
import { PrismaClient } from '@prisma/client';

const [email, flag] = process.argv.slice(2);
if (!email) { console.error('Usage: tsx scripts/make-admin.ts <email> [--remove]'); process.exit(1); }
const prisma = new PrismaClient();
try {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) { console.error('No account with that email.'); process.exit(1); }
  const role = flag === '--remove' ? 'BUILDER' : 'ADMIN';
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { role } }),
    prisma.authCredential.updateMany({ where: { userId: user.id }, data: { tokenVersion: { increment: 1 } } }),
  ]);
  console.log(`${email} is now ${role}. Existing sessions were ended; sign in again.`);
} finally {
  await prisma.$disconnect();
}
