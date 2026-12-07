import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

// Prisma 7 reads its settings here. The URLs come from .env (gitignored).
// PRISMA_TARGET=test points the CLI at the test database (used by `npm run test:e2e`).
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url:
      process.env.PRISMA_TARGET === 'test'
        ? env('TEST_DATABASE_URL')
        : env('DATABASE_URL'),
  },
});
