import { run } from './demo/seed.js';
import { prisma } from '../src/lib/prisma.js';
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>prisma.$disconnect());
