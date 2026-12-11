import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types.js';
import { loadSeed } from '../prisma/load-seed.js';
import { AppModule } from '../src/app.module.js';
import { createValidationPipe } from '../src/common/validation.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

// Shared by the e2e files. The seeded users, as the X-User-Id header:
export const REQUESTER = { 'x-user-id': '1' }; // owns tickets 1 to 6
export const AGENT = { 'x-user-id': '2' };
export const ADMIN = { 'x-user-id': '3' };
export const OTHER = { 'x-user-id': '4' }; // another requester, owns ticket 7

// The whole app, with the same validation pipe as main.ts, on the test database
export async function createTestApp(): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  app.useGlobalPipes(createValidationPipe());
  await app.init();
  return app;
}

// Empties the test database and loads the seed again
export function reseed(app: INestApplication<App>): Promise<void> {
  return loadSeed(app.get(PrismaService));
}
