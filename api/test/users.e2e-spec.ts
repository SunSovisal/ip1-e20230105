import type { INestApplication } from '@nestjs/common';
import * as argon2 from 'argon2';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  ADMIN,
  AGENT,
  createTestApp,
  OTHER,
  REQUESTER,
  reseed,
} from './helpers.js';

// Users: docs/api-contract.md "Users". Seed: 1 requester, 2 agent (assigned tickets 2, 3, 6),
// 3 admin, 4 requester.
describe('Users (e2e)', () => {
  let app: INestApplication<App>;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });
  beforeEach(() => reseed(app));
  afterAll(() => app.close());

  describe('GET /users', () => {
    it('lists users by name for staff, without passwordHash', async () => {
      const res = await api().get('/users').set(AGENT).expect(200);
      expect(res.body.map((u: { name: string }) => u.name)).toEqual([
        'Admin',
        'Dara Chan',
        'Sun Sovann',
        'Sun Sovisal',
      ]);
      expect(Object.keys(res.body[0]).sort()).toEqual([
        'email',
        'id',
        'mustChangePassword',
        'name',
        'role',
      ]);
    });

    it('filters by one or several roles', async () => {
      const one = await api().get('/users?role=AGENT').set(AGENT).expect(200);
      expect(one.body.map((u: { id: number }) => u.id)).toEqual([2]);
      const two = await api()
        .get('/users?role=AGENT&role=ADMIN')
        .set(AGENT)
        .expect(200);
      expect(two.body.map((u: { id: number }) => u.id)).toEqual([3, 2]);
      await api().get('/users?role=BOSS').set(AGENT).expect(400);
    });

    it('403 for a requester', async () => {
      await api().get('/users').set(REQUESTER).expect(403);
    });
  });

  describe('PATCH /users/:id/role', () => {
    it('lets the admin make a requester an agent and back', async () => {
      const up = await api()
        .patch('/users/4/role')
        .set(ADMIN)
        .send({ role: 'AGENT' })
        .expect(200);
      expect(up.body.role).toBe('AGENT');
      const down = await api()
        .patch('/users/4/role')
        .set(ADMIN)
        .send({ role: 'REQUESTER' })
        .expect(200);
      expect(down.body.role).toBe('REQUESTER');
    });

    it('400 for ADMIN as the role, an admin target or your own account', async () => {
      await api()
        .patch('/users/4/role')
        .set(ADMIN)
        .send({ role: 'ADMIN' })
        .expect(400);
      const own = await api()
        .patch('/users/3/role')
        .set(ADMIN)
        .send({ role: 'AGENT' })
        .expect(400);
      expect(own.body.message).toBe('You cannot change your own role.');
    });

    it('400 when an agent still has assigned tickets that are not closed', async () => {
      const res = await api()
        .patch('/users/2/role')
        .set(ADMIN)
        .send({ role: 'REQUESTER' })
        .expect(400);
      expect(res.body.message).toBe(
        'Sun Sovisal still has 3 assigned tickets that are not closed.',
      );
    });

    it('403 for an agent, 404 for an unknown user', async () => {
      await api()
        .patch('/users/4/role')
        .set(AGENT)
        .send({ role: 'AGENT' })
        .expect(403);
      await api()
        .patch('/users/99/role')
        .set(ADMIN)
        .send({ role: 'AGENT' })
        .expect(404);
    });
  });

  describe('POST /users/:id/reset-password', () => {
    it('returns a one-time temporary password and stores only its hash', async () => {
      const res = await api()
        .post('/users/4/reset-password')
        .set(ADMIN)
        .expect(200);
      expect(res.body.user).toMatchObject({ id: 4, mustChangePassword: true });
      expect(res.body.temporaryPassword).toMatch(/^[a-zA-Z2-9]{10}$/);

      const row = await app
        .get(PrismaService)
        .user.findUniqueOrThrow({ where: { id: 4 } });
      expect(row.passwordHash).not.toContain(res.body.temporaryPassword);
      expect(
        await argon2.verify(row.passwordHash, res.body.temporaryPassword),
      ).toBe(true);
    });

    it('400 for your own account, 403 for an agent, 404 for an unknown user', async () => {
      await api().post('/users/3/reset-password').set(ADMIN).expect(400);
      await api().post('/users/4/reset-password').set(AGENT).expect(403);
      await api().post('/users/4/reset-password').set(OTHER).expect(403);
      await api().post('/users/99/reset-password').set(ADMIN).expect(404);
    });
  });
});
