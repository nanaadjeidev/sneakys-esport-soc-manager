import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let adminUserId;
let nonAdminUserId;
let uniId;
let gameId;

beforeAll(async () => {
  ctx = await createTestApp();
  const adminResult = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  adminUserId = adminResult.rows[0]?.user_id;
  if (adminUserId) {
    await ctx.pool.query('UPDATE "User" SET is_platform_admin = TRUE WHERE user_id = $1', [adminUserId]);
  }

  const nonAdminResult = await ctx.pool.query('SELECT user_id FROM "User" WHERE is_platform_admin = FALSE LIMIT 1');
  nonAdminUserId = nonAdminResult.rows[0]?.user_id;

  const uniResult = await ctx.pool.query('SELECT uni_id FROM university LIMIT 1');
  uniId = uniResult.rows[0]?.uni_id;

  const gameResult = await ctx.pool.query('SELECT game_id FROM game LIMIT 1');
  gameId = gameResult.rows[0]?.game_id;
});

afterAll(async () => {
  if (!ctx?.pool) return;
  await ctx.pool.end();
});

describe('Admin Support & Server', () => {
  const routes = [
    { method: 'get', path: () => '/api/admin/server-stats' },
    { method: 'get', path: () => '/api/admin/support-server' },
    { method: 'put', path: () => '/api/admin/support-server' },
    { method: 'put', path: () => `/api/admin/support-server/university/${uniId || 1}/role` },
    { method: 'post', path: () => `/api/admin/support-server/university/${uniId || 1}/create-role` },
    { method: 'put', path: () => `/api/admin/support-server/game/${gameId || 1}/role` },
    { method: 'post', path: () => '/api/admin/support-server/games/create-all-roles' },
    { method: 'post', path: () => '/api/admin/support-server/sync-all' },
    { method: 'post', path: () => '/api/admin/support-server/post-scrim-roles' },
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

  describe('Server Stats', () => {
    it('GET /api/admin/server-stats - returns 200 with expected shape for admin', async () => {
      const authed = await createTestApp({ testSessionUserId: adminUserId });
      const res = await request(authed.app).get('/api/admin/server-stats');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('process');
      expect(res.body).toHaveProperty('memory');
      expect(res.body).toHaveProperty('cpu');
      expect(res.body).toHaveProperty('disk');
      expect(res.body).toHaveProperty('backups');
      await authed.pool.end();
    });
  });

  describe('Support Server Config', () => {
    let adminApp;

    beforeAll(async () => {
      adminApp = await createTestApp({ testSessionUserId: adminUserId });
    });

    afterAll(async () => {
      await adminApp.pool.end();
    });

    it('GET /api/admin/support-server', async () => {
      const res = await request(adminApp.app).get('/api/admin/support-server');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('universities');
      expect(res.body).toHaveProperty('games');
    });

    it('PUT /api/admin/support-server', async () => {
      const res = await request(adminApp.app)
        .put('/api/admin/support-server')
        .send({ support_server_name: 'Test Server' });
      expect(res.status).toBe(200);
    });

    it('PUT /api/admin/support-server/university/:uni_id/role', async () => {
      if (!uniId) return;
      const res = await request(adminApp.app)
        .put(`/api/admin/support-server/university/${uniId}/role`)
        .send({ support_server_role_id: '123456789' });
      expect(res.status).toBe(200);
    });

    it('PUT /api/admin/support-server/game/:game_id/role', async () => {
      if (!gameId) return;
      const res = await request(adminApp.app)
        .put(`/api/admin/support-server/game/${gameId}/role`)
        .send({ discord_role_id: '123456789' });
      expect(res.status).toBe(200);
    });
  });

  describe('Discord Bot Interaction (No Bot)', () => {
    let adminApp;

    beforeAll(async () => {
      // createTestApp by default has no bot
      adminApp = await createTestApp({ testSessionUserId: adminUserId });
    });

    afterAll(async () => {
      await adminApp.pool.end();
    });

    it('POST /api/admin/support-server/university/:uni_id/create-role - 503 when bot missing', async () => {
      if (!uniId) return;
      const res = await request(adminApp.app).post(`/api/admin/support-server/university/${uniId}/create-role`);
      expect(res.status).toBe(503);
    });

    it('POST /api/admin/support-server/games/create-all-roles - 503 when bot missing', async () => {
      const res = await request(adminApp.app).post('/api/admin/support-server/games/create-all-roles');
      expect(res.status).toBe(503);
    });

    it('POST /api/admin/support-server/sync-all - 503 when bot missing', async () => {
      const res = await request(adminApp.app).post('/api/admin/support-server/sync-all');
      expect(res.status).toBe(503);
    });

    it('POST /api/admin/support-server/post-scrim-roles - 503 when bot missing', async () => {
      const res = await request(adminApp.app).post('/api/admin/support-server/post-scrim-roles');
      expect(res.status).toBe(503);
    });
  });
});
