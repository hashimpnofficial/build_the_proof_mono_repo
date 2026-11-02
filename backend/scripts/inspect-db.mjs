import { prisma } from '../src/lib/prisma.js';

async function main() {
  const cols = await prisma.$queryRawUnsafe(`
    SELECT column_name, data_type, is_nullable, column_default 
    FROM information_schema.columns 
    WHERE table_name = 'challenge_participants'
    ORDER BY column_name;
  `);
  console.log('challenge_participants:', cols);

  const indexes = await prisma.$queryRawUnsafe(`
    SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'challenge_participants';
  `);
  console.log('indexes:', indexes);
}

main().catch(console.error).finally(() => prisma.$disconnect());
