import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { ADMIN, AGENT, createTestApp, REQUESTER, reseed } from './helpers.js';

// docs/api-contract.md "Auth", the token rules and the order of checks.
// Here the seed keeps its preset passwords: the first password is the student id
// (the part of the email before @) and mustChangePassword is true.

const SEEDED = { email: 'e20230001@gmail.com', password: 'e20230001' }; // user 1, requester
const NEW_PASSWORD = 'library-J609-blue';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(() => reseed(app, { presetPasswords: true }));

  afterAll(async () => {
    await app.close();
  });

  // log in and return the Authorization header for the token
  async function login(email: string, password: string) {
    const res = await api()
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    return { authorization: `Bearer ${res.body.accessToken}` };
  }

  describe('POST /auth/register', () => {
    const newUser = {
      name: '  Dara Sok ',
      email: ' E20239999@Gmail.com ',
      password: 'a-long-password',
    };

    it('201 creates a requester, trims and lower-cases, returns no hash and no token', async () => {
      const res = await api().post('/auth/register').send(newUser).expect(201);
      expect(res.body).toEqual({
        id: 5,
        name: 'Dara Sok',
        email: 'e20239999@gmail.com',
        role: 'REQUESTER',
        mustChangePassword: false,
      });
    });

    it('does not sign in: the new account then logs in', async () => {
      await api().post('/auth/register').send(newUser).expect(201);
      const headers = await login('e20239999@gmail.com', 'a-long-password');
      await api().get('/tickets/mine').set(headers).expect(200);
    });

    it('400 for a role field, a short password or a bad email', async () => {
      await api()
        .post('/auth/register')
        .send({ ...newUser, role: 'ADMIN' })
        .expect(400);
      await api()
        .post('/auth/register')
        .send({ ...newUser, password: 'short' })
        .expect(400);
      await api()
        .post('/auth/register')
        .send({ ...newUser, email: 'not-an-email' })
        .expect(400);
    });

    it('409 for an email that is already registered, whatever its case', async () => {
      const res = await api()
        .post('/auth/register')
        .send({ ...newUser, email: 'E20230105@gmail.com' })
        .expect(409);
      expect(res.body.message).toBe('Email already registered.');
    });
  });

  describe('POST /auth/login', () => {
    it('200 with a token and the user; a seeded user must still change the password', async () => {
      const res = await api().post('/auth/login').send(SEEDED).expect(200);
      expect(res.body.accessToken).toEqual(expect.any(String));
      expect(res.body.user).toEqual({
        id: 1,
        name: expect.any(String),
        email: 'e20230001@gmail.com',
        role: 'REQUESTER',
        mustChangePassword: true,
      });
    });

    it('401 with one message for a wrong password and an unknown email', async () => {
      const wrong = await api()
        .post('/auth/login')
        .send({ ...SEEDED, password: 'wrong-password' })
        .expect(401);
      const unknown = await api()
        .post('/auth/login')
        .send({ ...SEEDED, email: 'nobody@gmail.com' })
        .expect(401);
      const short = await api()
        .post('/auth/login')
        .send({ ...SEEDED, password: 'nope' })
        .expect(401);
      expect(wrong.body.message).toBe('Wrong email or password.');
      expect(unknown.body.message).toBe(wrong.body.message);
      expect(short.body.message).toBe(wrong.body.message);
    });

    it('400 without a password', () =>
      api().post('/auth/login').send({ email: SEEDED.email }).expect(400));
  });

  describe('the token', () => {
    const route = '/auth/me';
    const sign = (payload: object, secret: string, expiresIn = 60) =>
      `Bearer ${new JwtService({ secret }).sign(payload, { expiresIn })}`;

    it('401 without one, or not as Bearer', async () => {
      await api().get(route).expect(401);
      await api().get(route).set('authorization', 'Basic abc').expect(401);
      await api().get(route).set('authorization', 'Bearer').expect(401);
    });

    it('401 when it is not a valid token', () =>
      api().get(route).set('authorization', 'Bearer abc.def.ghi').expect(401));

    it('401 when it was signed with another secret', () =>
      api()
        .get(route)
        .set('authorization', sign({ sub: 1 }, 'some-other-secret'))
        .expect(401));

    it('401 when it has expired', () =>
      api()
        .get(route)
        .set(
          'authorization',
          sign({ sub: 1 }, process.env.JWT_SECRET!, -10), // expired 10 s ago
        )
        .expect(401));
  });

  describe('preset password block', () => {
    it('403 on every other route until the password is changed', async () => {
      const headers = await login(SEEDED.email, SEEDED.password);
      const res = await api().get('/tickets/mine').set(headers).expect(403);
      expect(res.body.message).toBe('Change your password first.');
      await api().get('/categories').set(headers).expect(403);
    });

    it('GET /auth/me still answers, with mustChangePassword true', async () => {
      const headers = await login(SEEDED.email, SEEDED.password);
      const res = await api().get('/auth/me').set(headers).expect(200);
      expect(res.body).toMatchObject({ id: 1, mustChangePassword: true });
      expect(res.body).not.toHaveProperty('passwordHash');
    });

    it('the block comes before the role check: a blocked agent gets the block message', async () => {
      const headers = await login('e20230105@gmail.com', 'e20230105');
      const res = await api().get('/tickets').set(headers).expect(403);
      expect(res.body.message).toBe('Change your password first.');
    });
  });

  describe('POST /auth/change-password', () => {
    const route = '/auth/change-password';
    const change = (newPassword: string, confirmPassword = newPassword) => ({
      newPassword,
      confirmPassword,
    });

    it('200 clears the block; the new password logs in, the old one no longer does', async () => {
      const headers = await login(SEEDED.email, SEEDED.password);
      const res = await api()
        .post(route)
        .set(headers)
        .send(change(NEW_PASSWORD))
        .expect(200);
      expect(res.body).toMatchObject({ id: 1, mustChangePassword: false });

      await api().get('/tickets/mine').set(headers).expect(200); // same token works now
      await login(SEEDED.email, NEW_PASSWORD);
      await api().post('/auth/login').send(SEEDED).expect(401);
    });

    it('400 when the two passwords differ, or the new one is too short', async () => {
      const headers = await login(SEEDED.email, SEEDED.password);
      const res = await api()
        .post(route)
        .set(headers)
        .send(change(NEW_PASSWORD, 'something-else'))
        .expect(400);
      expect(res.body.message).toBe('The two passwords do not match.');
      await api().post(route).set(headers).send(change('short')).expect(400);
    });

    it('400 when the new password is the student id, in any case', async () => {
      const headers = await login(SEEDED.email, SEEDED.password);
      await api()
        .post(route)
        .set(headers)
        .send(change('E20230001'))
        .expect(400);
    });

    it('400 when the new password is the temporary one from an admin reset', async () => {
      await reseed(app); // the admin needs a changed password to reach the route
      const reset = await api()
        .post('/users/1/reset-password')
        .set(ADMIN)
        .expect(200);
      const temporary: string = reset.body.temporaryPassword;

      const headers = await login(SEEDED.email, temporary);
      const res = await api()
        .post(route)
        .set(headers)
        .send(change(temporary))
        .expect(400);
      expect(res.body.message).toBe(
        'Choose a password other than your current one.',
      );
      await api()
        .post(route)
        .set(headers)
        .send(change(NEW_PASSWORD))
        .expect(200);
    });

    it('403 once the password has been changed', async () => {
      await reseed(app);
      const res = await api()
        .post(route)
        .set(REQUESTER)
        .send(change(NEW_PASSWORD))
        .expect(403);
      expect(res.body.message).toBe('Password already changed.');
    });
  });

  describe('roles guard', () => {
    beforeEach(() => reseed(app)); // passwords already changed

    it('403 for a requester on a staff route', async () => {
      const res = await api().get('/tickets').set(REQUESTER).expect(403);
      expect(res.body.message).toBe('Only agents and admins can do this.');
    });

    it('403 for an agent on an admin route', async () => {
      const res = await api()
        .patch('/users/1/role')
        .set(AGENT)
        .send({ role: 'AGENT' })
        .expect(403);
      expect(res.body.message).toBe('Only an admin can do this.');
    });

    it('checks the role before the id is looked up: 403 even for an unknown ticket', () =>
      api().delete('/tickets/9999').set(AGENT).expect(403));

    it('checks the role before the body: 403, not 400, for a bad body from a requester', () =>
      api().post('/categories').set(REQUESTER).send({ name: '' }).expect(403));

    it('lets the right role through', () =>
      api().get('/tickets').set(AGENT).expect(200));
  });
});
