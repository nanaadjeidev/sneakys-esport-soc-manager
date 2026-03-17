import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let userId;
let uniId;
let presidentRoleId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query('SELECT user_id, uni_id FROM \"User\" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
  uniId = user.rows[0]?.uni_id;

  const role = await ctx.pool.query('SELECT role_id FROM CommitteeRole WHERE is_president = TRUE LIMIT 1');
  presidentRoleId = role.rows[0]?.role_id;

  if (userId && presidentRoleId) {
    await ctx.pool.query('DELETE FROM usercommitteerole WHERE user_id = $1 AND role_id = $2', [userId, presidentRoleId]);
    await ctx.pool.query('INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE)', [userId, presidentRoleId]);
  }
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('committee-events', () => {
  describe('auth boundaries', () => {
    it('GET /events → 401 unauthenticated', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/events`);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /:uni_id/events', () => {
    it('returns events array (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/events`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.events)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('POST /:uni_id/events', () => {
    it('rejects missing title → 400', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/events`)
        .send({ event_date: new Date().toISOString() });
      expect(res.status).toBe(400);
      await authed.pool.end();
    });

    it('creates event → 201', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/events`)
        .send({ 
          title: 'Test Event', 
          event_date: new Date().toISOString(),
          description: 'Test Description',
          location: 'Test Location'
        });
      expect(res.status).toBe(201);
      expect(res.body.event.title).toBe('Test Event');
      
      const eventId = res.body.event.event_id;
      
      // PUT test
      const putRes = await request(authed.app)
        .put(`/api/committee/${uniId}/events/${eventId}`)
        .send({ title: 'Updated Event' });
      expect(putRes.status).toBe(200);
      expect(putRes.body.event.title).toBe('Updated Event');

      // GET RSVPs
      const rsvpsRes = await request(authed.app).get(`/api/committee/${uniId}/events/${eventId}/rsvps`);
      expect(rsvpsRes.status).toBe(200);

      // DELETE test
      const delRes = await request(authed.app).delete(`/api/committee/${uniId}/events/${eventId}`);
      expect(delRes.status).toBe(200);

      await authed.pool.end();
    });
  });
});
