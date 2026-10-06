import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    where: { 
      email: { in: ['hashimpnofficial@gmail.com', 'hashimp@gmail.com', 'haship@gmail.com', 'hashim@gmail.com'] } 
    },
    include: { credential: true, companyMemberships: true }
  });
  console.log(JSON.stringify(users, null, 2));
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());
