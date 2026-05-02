import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';
import { createWelfareTicket } from '../../helpers/factories.js';

let ctx;
let userId;
let uniId;
let uniSlug;
let presidentRoleId;

beforeAll(async () => {
  ctx = await createTestApp();
  
  // Get university details
  const uni = await ctx.pool.query('SELECT uni_id, url_slug FROM university LIMIT 1');
  uniId = uni.rows[0].uni_id;
  uniSlug = uni.rows[0].url_slug;

  const user = await ctx.pool.query('SELECT user_id FROM \"User\" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;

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

describe('Committee Welfare Domain', () => {
  describe('auth boundaries', () => {
    it('unauthenticated GET /welfare-tickets returns 401', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/welfare-tickets`);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /:uni_id/welfare-tickets', () => {
    it('returns tickets array (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/welfare-tickets`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.tickets)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('POST /api/university/:slug/report-player (public creation)', () => {
    it('creates a new ticket', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/university/${uniSlug}/report-player`)
        .send({
          subject: 'Test Report',
          description: 'Detailed description',
          category: 'mental_health',
          urgency: 'low',
          is_anonymous: false
        });
      
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.ticket_ref).toBeDefined();
      await authed.pool.end();
    });

    it('rejects creation with missing subject', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/university/${uniSlug}/report-player`)
        .send({ urgency: 'low' });
      
      expect(res.status).toBe(400);
      await authed.pool.end();
    });
  });

  describe('PATCH /:uni_id/welfare-tickets/:id', () => {
    it('updates ticket status', async () => {
      const ticketId = await createWelfareTicket(ctx.pool, uniId, userId);
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .patch(`/api/committee/${uniId}/welfare-tickets/${ticketId}`)
        .send({ status: 'resolved' });
      
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });
});
