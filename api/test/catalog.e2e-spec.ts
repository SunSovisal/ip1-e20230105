import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AGENT, createTestApp, REQUESTER, reseed } from './helpers.js';

// Categories and tags: docs/api-contract.md "Categories and tags".
// Seed: categories 1 Hardware (2 Desktop, 3 Laptop, 4 Peripherals, 5 Network),
// 6 Software (7 Account access); tags 1 to 21, 21 "Old campus" inactive.
describe('Categories and tags (e2e)', () => {
  let app: INestApplication<App>;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });
  beforeEach(() => reseed(app));
  afterAll(() => app.close());

  describe.each([
    {
      path: '/categories',
      label: 'Category',
      count: 7,
      leaf: 3,
      parent: 1,
      used: 2,
    },
    { path: '/tags', label: 'Tag', count: 21, leaf: 13, parent: 10, used: 2 },
  ])('$path', ({ path, label, count, leaf, parent }) => {
    it('401 without a caller', async () => {
      await api().get(path).expect(401);
    });

    it('lists every node, active or not, for any signed-in user', async () => {
      const res = await api().get(path).set(REQUESTER).expect(200);
      expect(res.body).toHaveLength(count);
      expect(Object.keys(res.body[0]).sort()).toEqual([
        'active',
        'id',
        'name',
        'parentId',
      ]);
    });

    it('lets staff add a root node and a child node (201, active)', async () => {
      const root = await api()
        .post(path)
        .set(AGENT)
        .send({ name: '  Facilities ' })
        .expect(201);
      expect(root.body).toMatchObject({
        name: 'Facilities',
        parentId: null,
        active: true,
      });
      const child = await api()
        .post(path)
        .set(AGENT)
        .send({ name: 'Air conditioning', parentId: root.body.id })
        .expect(201);
      expect(child.body.parentId).toBe(root.body.id);
    });

    it('403 for a requester on every change', async () => {
      await api().post(path).set(REQUESTER).send({ name: 'Nope' }).expect(403);
      await api()
        .patch(`${path}/${leaf}`)
        .set(REQUESTER)
        .send({ name: 'Nope' })
        .expect(403);
      await api().delete(`${path}/${leaf}`).set(REQUESTER).expect(403);
    });

    it('400 for a bad name or an unknown parent', async () => {
      await api().post(path).set(AGENT).send({ name: 'x' }).expect(400);
      await api()
        .post(path)
        .set(AGENT)
        .send({ name: 'x'.repeat(61) })
        .expect(400);
      const res = await api()
        .post(path)
        .set(AGENT)
        .send({ name: 'Orphan', parentId: 999 });
      expect(res.status).toBe(400);
      expect(res.body.message).toBe(`${label} 999 does not exist.`);
    });

    it('409 for the same name under the same parent, ignoring case', async () => {
      const first = await api()
        .post(path)
        .set(AGENT)
        .send({ name: 'Projector', parentId: parent });
      expect(first.status).toBe(201);
      await api()
        .post(path)
        .set(AGENT)
        .send({ name: 'PROJECTOR', parentId: parent })
        .expect(409);
      // the same name in another place is fine
      await api().post(path).set(AGENT).send({ name: 'Projector' }).expect(201);
    });

    it('renames and deactivates; 404 for an unknown id', async () => {
      const res = await api()
        .patch(`${path}/${leaf}`)
        .set(AGENT)
        .send({ name: 'Renamed node', active: false })
        .expect(200);
      expect(res.body).toMatchObject({
        id: leaf,
        name: 'Renamed node',
        active: false,
      });
      await api()
        .patch(`${path}/999`)
        .set(AGENT)
        .send({ name: 'Ghost' })
        .expect(404);
    });

    it('400 when PATCH tries to move a node (parentId is create only)', async () => {
      const res = await api()
        .patch(`${path}/${leaf}`)
        .set(AGENT)
        .send({ parentId: 6 });
      expect(res.status).toBe(400);
      expect(res.body.message).toEqual(['property parentId should not exist']);
    });

    it('400 when deleting a node that still has children', async () => {
      const res = await api()
        .delete(`${path}/${parent}`)
        .set(AGENT)
        .expect(400);
      expect(res.body.message).toMatch(new RegExp(`^${label} has \\d+ child`));
    });
  });

  describe('DELETE /categories/:id', () => {
    it('400 while tickets use it, 204 for an unused leaf', async () => {
      const used = await api().delete('/categories/2').set(AGENT).expect(400);
      expect(used.body.message).toBe('Category is used by 1 ticket.');
      await api().delete('/categories/3').set(AGENT).expect(204);
      await api().delete('/categories/3').set(AGENT).expect(404);
    });
  });

  describe('DELETE /tags/:id', () => {
    it('removes a tag that tickets use from those tickets', async () => {
      await api().delete('/tags/3').set(AGENT).expect(204); // "Year 1", on tickets 3 and 4
      const ticket = await api().get('/tickets/4').set(AGENT).expect(200);
      expect(ticket.body.tags).toEqual([]);
    });
  });
});
