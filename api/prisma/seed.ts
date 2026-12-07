import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { loadSeed } from './load-seed.js';

// `npx prisma db seed` runs this file (see prisma.config.ts). It replaces all data.
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

try {
  await loadSeed(prisma);
  console.log(
    'Seeded 4 users, 7 categories, 21 tags, 7 tickets and 5 comments.',
  );
} finally {
  await prisma.$disconnect();
}
