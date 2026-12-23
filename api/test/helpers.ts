import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types.js';
import { loadSeed } from '../prisma/load-seed.js';
import { AppModule } from '../src/app.module.js';
import { createValidationPipe } from '../src/common/validation.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

// A valid `Authorization` header for a user id, signed with the same JWT_SECRET as the app
// (setup-e2e.ts loads api/.env first). auth.e2e-spec.ts gets its tokens from POST /auth/login.
export function bearer(userId: number): { authorization: string } {
  const jwt = new JwtService({ secret: process.env.JWT_SECRET });
  return { authorization: `Bearer ${jwt.sign({ sub: userId })}` };
}

// Shared by the e2e files. The seeded users:
export const REQUESTER = bearer(1); // owns tickets 1 to 6
export const AGENT = bearer(2);
export const ADMIN = bearer(3);
export const OTHER = bearer(4); // another requester, owns ticket 7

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

// Empties the test database and loads the seed again. The seed gives every account a preset
// password (mustChangePassword), which blocks almost every route, so the tests of the other
// modules start with it already changed. auth.e2e-spec.ts tests the block itself.
export async function reseed(
  app: INestApplication<App>,
  { presetPasswords = false } = {},
): Promise<void> {
  const prisma = app.get(PrismaService);
  await loadSeed(prisma);
  if (!presetPasswords) {
    await prisma.user.updateMany({ data: { mustChangePassword: false } });
  }
}
