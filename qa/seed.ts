import { run } from '../backend/prisma/demo/seed.js';
import { prisma } from '../backend/src/lib/prisma.js';
await run({ stateNamespace: 'rehearsal' }).finally(() => prisma.$disconnect());
