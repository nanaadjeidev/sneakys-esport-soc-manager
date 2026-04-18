import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let adminUserId;
let nonAdminUserId;
let gameId;
let characterId;
let reportId;

beforeAll(async () => {
  ctx = await createTestApp();
  const adminResult = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  adminUserId = adminResult.rows[0]?.user_id;
  if (adminUserId) {
    await ctx.pool.query('UPDATE "User" SET is_platform_admin = TRUE WHERE user_id = $1', [adminUserId]);
  }

  const nonAdminResult = await ctx.pool.query('SELECT user_id FROM "User" WHERE is_platform_admin = FALSE LIMIT 1');
  nonAdminUserId = nonAdminResult.rows[0]?.user_id;

  const gameResult = await ctx.pool.query('SELECT game_id FROM Game LIMIT 1');
  gameId = gameResult.rows[0]?.game_id;

  if (gameId) {
    const charResult = await ctx.pool.query('SELECT character_id FROM GameCharacter WHERE game_id = $1 LIMIT 1', [gameId]);
    characterId = charResult.rows[0]?.character_id;
  }

  const reportResult = await ctx.pool.query('SELECT report_id FROM platform_report LIMIT 1');
  reportId = reportResult.rows[0]?.report_id;
});

afterAll(async () => {
  if (!ctx?.pool) return;
  await ctx.pool.end();
});

describe('Admin Characters & Reports', () => {
  const routes = [
    { method: 'get', path: () => `/api/admin/games/${gameId || 1}/characters` },
    { method: 'post', path: () => `/api/admin/games/${gameId || 1}/characters` },
    { method: 'put', path: () => `/api/admin/games/${gameId || 1}/characters/${characterId || 1}` },
    { method: 'delete', path: () => `/api/admin/games/${gameId || 1}/characters/${characterId || 1}` },
    { method: 'get', path: () => '/api/admin/reports' },
    { method: 'put', path: () => `/api/admin/reports/${reportId || 1}` },
    { method: 'get', path: () => '/api/admin/server-logs' },
    { method: 'delete', path: () => '/api/admin/server-logs' },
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

    it('GET /api/admin/games/:game_id/characters', async () => {
      if (!gameId) return;
      const res = await request(adminApp.app).get(`/api/admin/games/${gameId}/characters`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('characters');
    });

    it('POST /api/admin/games/:game_id/characters', async () => {
      if (!gameId) return;
      const res = await request(adminApp.app)
        .post(`/api/admin/games/${gameId}/characters`)
        .send({ character_name: `New Char ${Date.now()}` });
      expect(res.status).toBe(201);
    });

    it('PUT /api/admin/games/:game_id/characters/:character_id', async () => {
      if (!gameId || !characterId) return;
      const res = await request(adminApp.app)
        .put(`/api/admin/games/${gameId}/characters/${characterId}`)
        .send({ character_name: 'Updated Name' });
      expect(res.status).toBe(200);
    });

    it('DELETE /api/admin/games/:game_id/characters/:character_id', async () => {
      if (!gameId || !characterId) return;
      const res = await request(adminApp.app).delete(`/api/admin/games/${gameId}/characters/${characterId}`);
      expect(res.status).toBe(200);
    });

    it('GET /api/admin/reports', async () => {
      const res = await request(adminApp.app).get('/api/admin/reports');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('reports');
    });

    it('PUT /api/admin/reports/:report_id', async () => {
      if (!reportId) {
         // Create a report if none exists
         await adminApp.pool.query(
           `INSERT INTO platform_report (report_type, target_id, reported_by, reason, status)
            VALUES ('user_profile', $1, $1, 'spam', 'open')`,
           [adminUserId]
         );
         const res2 = await adminApp.pool.query('SELECT report_id FROM platform_report LIMIT 1');
         reportId = res2.rows[0].report_id;
      }
      const res = await request(adminApp.app)
        .put(`/api/admin/reports/${reportId}`)
        .send({ status: 'resolved', resolution_note: 'Fixed' });
      expect(res.status).toBe(200);
    });

    it('GET /api/admin/server-logs', async () => {
      const res = await request(adminApp.app).get('/api/admin/server-logs');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('logs');
    });

    it('DELETE /api/admin/server-logs', async () => {
      const res = await request(adminApp.app).delete('/api/admin/server-logs');
      expect(res.status).toBe(200);
    });
  });
});
