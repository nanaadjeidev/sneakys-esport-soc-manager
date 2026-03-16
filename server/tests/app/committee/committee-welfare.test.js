import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';
import { createWelfareTicket } from '../../helpers/factories.js';

let ctx, userId, uniId, presidentRoleId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query(
    'SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']
  );
  userId = user.rows[0].user_id;
  uniId = user.rows[0].uni_id;

  // President role (is_president = TRUE) - needed to bypass hasPermission('manage_welfare')
  const presidentRole = await ctx.pool.query(
    'SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = TRUE', [uniId]
  );
  presidentRoleId = presidentRole.rows[0]?.role_id;
  if (presidentRoleId) {
    await ctx.pool.query(
      'INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE) ON CONFLICT DO NOTHING',
      [userId, presidentRoleId]
    );
  }
});

afterAll(async () => {
  if (ctx) {
    // Cleanup factory tickets
    await ctx.pool.query('DELETE FROM welfare_ticket WHERE uni_id = $1', [uniId]);
    await ctx.pool.end();
  }
});

describe('Committee Welfare Domain', () => {
  describe('auth boundaries', () => {
    it('unauthenticated GET /welfare-tickets returns 401', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/welfare-tickets`);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /:uni_id/welfare-tickets', () => {
    it('returns tickets array for president', async () => {
      // Create a ticket first to ensure one exists
      await createWelfareTicket(ctx.pool, uniId, userId);

      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/welfare-tickets`);
      
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.tickets)).toBe(true);
      expect(res.body.tickets.length).toBeGreaterThanOrEqual(1);
      await authed.pool.end();
    });
  });

  describe('POST /:uni_id/welfare-tickets', () => {
    it('creates a new ticket', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/welfare-tickets`)
        .send({
          content: 'Test welfare ticket content',
          urgency: 'medium',
          anonymous: false
        });
      
      expect(res.status).toBe(201);
      expect(res.body.ticket_id).toBeDefined();
      await authed.pool.end();
    });

    it('rejects creation with missing content', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/welfare-tickets`)
        .send({ urgency: 'low' });
      
      expect(res.status).toBe(400);
      await authed.pool.end();
    });
  });

  describe('PUT /:uni_id/welfare-tickets/:id', () => {
    it('updates ticket status', async () => {
      const ticketId = await createWelfareTicket(ctx.pool, uniId, userId);

      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/welfare-tickets/${ticketId}`)
        .send({ status: 'resolved' });
      
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });
});
