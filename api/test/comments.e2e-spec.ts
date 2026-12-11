import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import {
  ADMIN,
  AGENT,
  createTestApp,
  OTHER,
  REQUESTER,
  reseed,
} from './helpers.js';

// Comments: docs/api-contract.md "Comments".
// Seed: ticket 1 (OPEN, requester 1) has comments 1 (requester), 2 (agent) and 3 (agent, INTERNAL).
// Ticket 4 (OPEN) and ticket 5 (CLOSED) have none. Ticket 7 belongs to requester 4.
describe('Comments (e2e)', () => {
  let app: INestApplication<App>;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });
  beforeEach(() => reseed(app));
  afterAll(() => app.close());

  const post = (ticketId: number, who: Record<string, string>, body: object) =>
    api().post(`/tickets/${ticketId}/comments`).set(who).send(body);

  describe('POST /tickets/:id/comments', () => {
    it('201 for the owner: PUBLIC by default, trimmed, editable', async () => {
      const res = await post(4, REQUESTER, {
        body: '  Still locked this morning. ',
      }).expect(201);
      expect(res.body).toMatchObject({
        ticketId: 4,
        body: 'Still locked this morning.',
        visibility: 'PUBLIC',
        hidden: false,
        editedAt: null,
        canEdit: true,
        author: { id: 1, role: 'REQUESTER' },
      });
    });

    it('lets staff write an internal note, which the requester never receives', async () => {
      const note = await post(4, AGENT, {
        body: 'Check the lockout policy.',
        visibility: 'INTERNAL',
      });
      expect(note.status).toBe(201);
      const mine = await api().get('/tickets/4').set(REQUESTER).expect(200);
      expect(mine.body.comments).toEqual([]);
      const staff = await api().get('/tickets/4').set(AGENT).expect(200);
      expect(staff.body.comments).toHaveLength(1);
    });

    it('403 when a requester sends INTERNAL', async () => {
      await post(4, REQUESTER, {
        body: 'Secret',
        visibility: 'INTERNAL',
      }).expect(403);
    });

    it('400 for an empty body, a bad visibility or a file field', async () => {
      await post(4, REQUESTER, { body: '   ' }).expect(400);
      await post(4, REQUESTER, { body: 'Hi', visibility: 'SECRET' }).expect(
        400,
      );
      await post(4, REQUESTER, { body: 'Hi', image: 'x.png' }).expect(400);
    });

    it('400 for the requester on a CLOSED ticket; staff still can', async () => {
      const res = await post(5, REQUESTER, { body: 'Still broken' }).expect(
        400,
      );
      expect(res.body.message).toBe('This ticket is closed.');
      await post(5, AGENT, { body: 'Reopening to check again.' }).expect(201);
    });

    it('404 on someone else’s ticket or an unknown ticket', async () => {
      await post(7, REQUESTER, { body: 'Hello' }).expect(404);
      await post(999, REQUESTER, { body: 'Hello' }).expect(404);
    });
  });

  describe('PATCH /comments/:id and DELETE /comments/:id', () => {
    it('lets the author edit while no staff comment came after; createdAt stays', async () => {
      const mine = await post(4, REQUESTER, { body: 'First try' }).expect(201);
      const res = await api()
        .patch(`/comments/${mine.body.id}`)
        .set(REQUESTER)
        .send({ body: 'Second try' })
        .expect(200);
      expect(res.body).toMatchObject({
        body: 'Second try',
        createdAt: mine.body.createdAt,
        editedBy: { id: 1 },
      });
      expect(res.body.editedAt).not.toBeNull();
    });

    it('403 for the author once an agent commented after it, even internally', async () => {
      const mine = await post(4, REQUESTER, { body: 'First try' }).expect(201);
      await post(4, AGENT, {
        body: 'Looking into it',
        visibility: 'INTERNAL',
      }).expect(201);
      await api()
        .patch(`/comments/${mine.body.id}`)
        .set(REQUESTER)
        .send({ body: 'x' })
        .expect(403);
      await api()
        .delete(`/comments/${mine.body.id}`)
        .set(REQUESTER)
        .expect(403);
    });

    it('403 for a requester on an internal note or on staff’s comment', async () => {
      await api()
        .patch('/comments/3')
        .set(REQUESTER)
        .send({ body: 'x' })
        .expect(403);
      await api()
        .patch('/comments/2')
        .set(REQUESTER)
        .send({ body: 'x' })
        .expect(403);
    });

    it('lets staff edit any comment', async () => {
      await api()
        .patch('/comments/1')
        .set(ADMIN)
        .send({ body: 'Fixed typo' })
        .expect(200);
    });

    it('hides: 204, then "removed" in the thread, then 409', async () => {
      await api().delete('/comments/1').set(AGENT).expect(204);
      const ticket = await api().get('/tickets/1').set(REQUESTER).expect(200);
      expect(ticket.body.comments[0]).toMatchObject({
        id: 1,
        hidden: true,
        body: null,
      });
      await api().delete('/comments/1').set(AGENT).expect(409);
      await api()
        .patch('/comments/1')
        .set(AGENT)
        .send({ body: 'back' })
        .expect(409);
    });

    it('404 for an unknown comment or one on someone else’s ticket', async () => {
      await api()
        .patch('/comments/999')
        .set(AGENT)
        .send({ body: 'x' })
        .expect(404);
      await api().delete('/comments/1').set(OTHER).expect(404);
    });
  });
});
