import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let adminUserId;
let nonAdminUserId;
let matchId;
let disputeId;

beforeAll(async () => {
  ctx = await createTestApp();
  const adminResult = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  adminUserId = adminResult.rows[0]?.user_id;
  if (adminUserId) {
    await ctx.pool.query('UPDATE "User" SET is_platform_admin = TRUE WHERE user_id = $1', [adminUserId]);
  }

  const nonAdminResult = await ctx.pool.query('SELECT user_id FROM "User" WHERE is_platform_admin = FALSE LIMIT 1');
  nonAdminUserId = nonAdminResult.rows[0]?.user_id;

  // Try to find a match and a dispute
  const matchResult = await ctx.pool.query('SELECT match_id FROM scrim_match LIMIT 1');
  matchId = matchResult.rows[0]?.match_id;

  const disputeResult = await ctx.pool.query('SELECT dispute_id FROM scrim_dispute WHERE status = \'open\' LIMIT 1');
  disputeId = disputeResult.rows[0]?.dispute_id;
});

afterAll(async () => {
  if (!ctx?.pool) return;
  await ctx.pool.end();
});

describe('Admin Scrims', () => {
  const routes = [
    { method: 'get', path: () => '/api/admin/scrims/matches' },
    { method: 'put', path: () => `/api/admin/scrims/matches/${matchId || 1}/override` },
    { method: 'get', path: () => '/api/admin/scrims/disputes' },
    { method: 'put', path: () => `/api/admin/scrims/disputes/${disputeId || 1}/resolve` },
  ];

  describe('Auth Boundaries', () => {
    it.each(routes)('$method $path - rejects unauthenticated', async ({ method, path }) => {
      const res = await request(ctx.app)[method](path());
      expect(res.status).toBe(401);
    });

    it.each(routes)('$method $path - rejects non-admin', async ({ method, path }) => {
      if (!nonAdminUserId) return;
      const authed = await createTestApp({ testSessionUserId: nonAdminUserId });
      const res = await request(authed.app)[method](path());
      expect(res.status).toBe(403);
      await authed.pool.end();
    });
  });

  describe('Happy Paths', () => {
    let adminApp;

    beforeAll(async () => {
      adminApp = await createTestApp({ testSessionUserId: adminUserId });
    });

    afterAll(async () => {
      await adminApp.pool.end();
    });

    it('GET /api/admin/scrims/matches', async () => {
      const res = await request(adminApp.app).get('/api/admin/scrims/matches');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('matches');
    });

    it('GET /api/admin/scrims/disputes', async () => {
      const res = await request(adminApp.app).get('/api/admin/scrims/disputes');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('disputes');
    });

    it('PUT /api/admin/scrims/matches/:matchId/override', async () => {
      if (!matchId) return;
      const res = await request(adminApp.app)
        .put(`/api/admin/scrims/matches/${matchId}/override`)
        .send({ winner_team_id: null, score: '1-0', notes: 'Admin override' });
      expect(res.status).toBe(200);
    });

    it('PUT /api/admin/scrims/disputes/:disputeId/resolve', async () => {
      if (!disputeId) return;
      const res = await request(adminApp.app)
        .put(`/api/admin/scrims/disputes/${disputeId}/resolve`)
        .send({ resolution_note: 'Resolved by admin' });
      expect(res.status).toBe(200);
    });
  });

  describe('Error Handling', () => {
    it('PUT /api/admin/scrims/matches/:matchId/override - 404 for unknown match', async () => {
      const adminApp = await createTestApp({ testSessionUserId: adminUserId });
      const res = await request(adminApp.app)
        .put('/api/admin/scrims/matches/999999/override')
        .send({ winner_team_id: null });
      expect(res.status).toBe(404);
      await adminApp.pool.end();
    });

    it('PUT /api/admin/scrims/disputes/:disputeId/resolve - 404 for unknown dispute', async () => {
      const adminApp = await createTestApp({ testSessionUserId: adminUserId });
      const res = await request(adminApp.app)
        .put('/api/admin/scrims/disputes/999999/resolve')
        .send({ resolution_note: 'test' });
      expect(res.status).toBe(404);
      await adminApp.pool.end();
    });
  });
});
