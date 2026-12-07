import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { loadSeed } from '../prisma/load-seed.js';
import { AppModule } from '../src/app.module.js';
import { createValidationPipe } from '../src/common/validation.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

// Each status code in docs/api-contract.md "Tickets", against the test database
// (TEST_DATABASE_URL), which is emptied and seeded again before every test.
// Seeded users:
// 1 = requester (owns tickets 1 to 6), 2 = agent, 3 = admin, 4 = another requester (owns 7)
const REQUESTER = { 'x-user-id': '1' };
const AGENT = { 'x-user-id': '2' };
const ADMIN = { 'x-user-id': '3' };
const OTHER = { 'x-user-id': '4' };

const goodTicket = {
  title: 'Mouse does not work',
  description: 'The mouse in J609 does not move the pointer at all.',
  priority: 'LOW',
  categoryId: 4,
  tagIds: [12, 12],
  area: '  J609 ',
};

describe('Tickets (e2e)', () => {
  let app: INestApplication<App>;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(createValidationPipe()); // same pipe as main.ts
    await app.init();
  });

  // every test starts from the seed, whatever the test before it changed
  beforeEach(async () => {
    await loadSeed(app.get(PrismaService));
  });

  afterAll(async () => {
    await app.close();
  });

  describe('who is calling', () => {
    it('401 without a caller', () => api().get('/tickets/mine').expect(401));
    it('401 with an unknown caller', () =>
      api().get('/tickets/mine').set({ 'x-user-id': '99' }).expect(401));
  });

  describe('GET /tickets/mine and GET /tickets', () => {
    it('lists only my tickets, newest first, in the page format', async () => {
      const res = await api().get('/tickets/mine').set(REQUESTER).expect(200);
      expect(res.body.meta).toEqual({
        page: 1,
        pageSize: 10,
        total: 6,
        totalPages: 1,
      });
      expect(res.body.data.map((t: { id: number }) => t.id)).toEqual([
        6, 4, 1, 2, 3, 5,
      ]);
      expect(res.body.data[0].requester).toEqual({
        id: 1,
        name: 'Sun Sovann',
        email: 'e20230001@gmail.com',
        role: 'REQUESTER',
      });
    });

    it('403 for a requester on the inbox, 200 for staff', async () => {
      await api().get('/tickets').set(REQUESTER).expect(403);
      const res = await api().get('/tickets').set(AGENT).expect(200);
      expect(res.body.meta.total).toBe(7);
    });

    it('filters by category and everything under it, tag, area, status and title', async () => {
      const ids = async (query: string) =>
        (
          await api().get(`/tickets?${query}`).set(AGENT).expect(200)
        ).body.data.map((t: { id: number }) => t.id);
      expect(await ids('categoryId=1')).toEqual([7, 1, 2, 5]); // Hardware and its children
      expect(await ids('tagId=3')).toEqual([4, 3]);
      expect(await ids('area=lab')).toEqual([4, 5]);
      expect(await ids('status=OPEN')).toEqual([7, 4, 1]);
      expect(await ids('q=PASSWORD')).toEqual([6, 3]);
      expect(await ids('categoryId=999')).toEqual([]); // unknown id: empty page, not an error
    });

    it('pages, and gives an empty page past the end', async () => {
      const res = await api()
        .get('/tickets/mine?page=2&pageSize=4')
        .set(REQUESTER)
        .expect(200);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.meta.totalPages).toBe(2);
      const past = await api()
        .get('/tickets/mine?page=9')
        .set(REQUESTER)
        .expect(200);
      expect(past.body.data).toEqual([]);
    });

    it.each([
      'pageSize=51',
      'page=0',
      'status=DONE',
      'categoryId=abc',
      'sort=title',
    ])('400 for a bad query: %s', async (query) => {
      await api().get(`/tickets/mine?${query}`).set(REQUESTER).expect(400);
    });
  });

  describe('GET /tickets/:id', () => {
    it('shows my ticket with its path, tags and public comments only', async () => {
      const res = await api().get('/tickets/1').set(REQUESTER).expect(200);
      expect(res.body.category.path).toBe('Hardware / Desktop');
      expect(res.body.tags).toEqual([
        { id: 2, name: 'Faculty', parentId: null, active: true },
      ]);
      expect(res.body.comments.map((c: { id: number }) => c.id)).toEqual([
        1, 2,
      ]); // no internal 3
      expect(res.body.comments[0].canEdit).toBe(false); // an agent replied after it
    });

    it('gives staff the internal note too', async () => {
      const res = await api().get('/tickets/1').set(AGENT).expect(200);
      expect(res.body.comments.map((c: { id: number }) => c.id)).toEqual([
        1, 2, 3,
      ]);
    });

    it('404 for someone else’s ticket, the same as an unknown id', async () => {
      const other = await api().get('/tickets/7').set(REQUESTER).expect(404);
      const unknown = await api().get('/tickets/99').set(REQUESTER).expect(404);
      expect(other.body.message).toBe('Ticket 7 not found');
      expect(unknown.body.message).toBe('Ticket 99 not found');
    });

    it('400 for a non-numeric id', () =>
      api().get('/tickets/abc').set(REQUESTER).expect(400));
  });

  describe('POST /tickets', () => {
    it('201 with status OPEN, me as requester, no assignee, trimmed area, tags once', async () => {
      const res = await api()
        .post('/tickets')
        .set(OTHER)
        .send(goodTicket)
        .expect(201);
      expect(res.body).toMatchObject({
        id: 8,
        status: 'OPEN',
        area: 'J609',
        assignee: null,
        requester: { id: 4 },
        category: { id: 4, path: 'Hardware / Peripherals' },
      });
      expect(res.body.tags.map((t: { id: number }) => t.id)).toEqual([12]);
    });

    it('stores an empty area as null', async () => {
      const res = await api()
        .post('/tickets')
        .set(REQUESTER)
        .send({ ...goodTicket, area: '   ' })
        .expect(201);
      expect(res.body.area).toBeNull();
    });

    it('400 with field messages for a bad body', async () => {
      const res = await api()
        .post('/tickets')
        .set(REQUESTER)
        .send({
          title: 'ab',
          description: 'short',
          priority: 'URGENT',
          categoryId: '4',
        })
        .expect(400);
      expect(res.body.message).toEqual(
        expect.arrayContaining([
          'title must be longer than or equal to 3 characters',
          'description must be longer than or equal to 10 characters',
          'priority must be one of LOW, MEDIUM, HIGH',
          'categoryId must be an integer number',
        ]),
      );
    });

    it('400 for a field the API does not know (role, status, requesterId)', async () => {
      for (const extra of [
        { role: 'ADMIN' },
        { status: 'CLOSED' },
        { requesterId: 3 },
      ]) {
        await api()
          .post('/tickets')
          .set(REQUESTER)
          .send({ ...goodTicket, ...extra })
          .expect(400);
      }
    });

    it('400 for an unknown or inactive category or tag', async () => {
      const send = (patch: object) =>
        api()
          .post('/tickets')
          .set(REQUESTER)
          .send({ ...goodTicket, ...patch })
          .expect(400);
      expect((await send({ categoryId: 99 })).body.message).toBe(
        'Category 99 does not exist.',
      );
      expect((await send({ tagIds: [21] })).body.message).toBe(
        'Tag 21 is not available.',
      );
    });
  });

  describe('PATCH /tickets/:id', () => {
    it('lets the owner edit an OPEN ticket; tagIds [] clears, missing keeps', async () => {
      const res = await api()
        .patch('/tickets/1')
        .set(REQUESTER)
        .send({ title: 'Desktop in J609 will not boot', area: '' })
        .expect(200);
      expect(res.body.title).toBe('Desktop in J609 will not boot');
      expect(res.body.area).toBeNull();
      expect(res.body.tags).toHaveLength(1);
      const cleared = await api()
        .patch('/tickets/1')
        .set(REQUESTER)
        .send({ tagIds: [] })
        .expect(200);
      expect(cleared.body.tags).toEqual([]);
    });

    it('400 when the owner edits a ticket that is not OPEN', async () => {
      const res = await api()
        .patch('/tickets/2')
        .set(REQUESTER)
        .send({ title: 'New title' });
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Only open tickets can be edited.');
    });

    it('403 when a requester sends status or assigneeId, even on their own ticket', async () => {
      await api()
        .patch('/tickets/1')
        .set(REQUESTER)
        .send({ status: 'CLOSED' })
        .expect(403);
      await api()
        .patch('/tickets/1')
        .set(REQUESTER)
        .send({ assigneeId: 2 })
        .expect(403);
    });

    it('404 when a requester edits someone else’s ticket', () =>
      api()
        .patch('/tickets/7')
        .set(REQUESTER)
        .send({ title: 'Mine now' })
        .expect(404));

    it('moves an OPEN ticket to IN_PROGRESS when staff assign it', async () => {
      const res = await api()
        .patch('/tickets/4')
        .set(AGENT)
        .send({ assigneeId: 2 })
        .expect(200);
      expect(res.body.status).toBe('IN_PROGRESS');
      expect(res.body.assignee.name).toBe('Sun Sovisal');
    });

    it('keeps the status sent with the assignment, and lets staff reopen', async () => {
      const kept = await api()
        .patch('/tickets/1')
        .set(AGENT)
        .send({ assigneeId: 3, status: 'OPEN' })
        .expect(200);
      expect(kept.body.status).toBe('OPEN');
      const reopened = await api()
        .patch('/tickets/5')
        .set(ADMIN)
        .send({ status: 'OPEN' })
        .expect(200);
      expect(reopened.body.status).toBe('OPEN');
    });

    it('400 for a requester as assignee or an invalid status', async () => {
      await api()
        .patch('/tickets/1')
        .set(AGENT)
        .send({ assigneeId: 4 })
        .expect(400);
      await api()
        .patch('/tickets/1')
        .set(AGENT)
        .send({ status: 'DONE' })
        .expect(400);
    });

    it('200 with no change for an empty body', async () => {
      const before = await api().get('/tickets/1').set(AGENT);
      const after = await api()
        .patch('/tickets/1')
        .set(AGENT)
        .send({})
        .expect(200);
      expect(after.body.updatedAt).toBe(before.body.updatedAt);
    });
  });

  describe('DELETE /tickets/:id', () => {
    it('403 for an agent and for the owner, 204 for an admin, then 404', async () => {
      await api().delete('/tickets/1').set(AGENT).expect(403);
      await api().delete('/tickets/1').set(REQUESTER).expect(403);
      await api().delete('/tickets/1').set(ADMIN).expect(204);
      await api().get('/tickets/1').set(ADMIN).expect(404);
    });

    it('404 for an unknown id', () =>
      api().delete('/tickets/99').set(ADMIN).expect(404));
  });
});
