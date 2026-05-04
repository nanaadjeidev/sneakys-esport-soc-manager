import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let adminUserId;
let nonAdminUserId;
let uniId;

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
});

afterAll(async () => {
  if (!ctx?.pool) return;
  await ctx.pool.end();
});

describe('Admin Reverification', () => {
  const routes = [
    { method: 'get', path: () => `/api/admin/universities/${uniId}/reverification` },
    { method: 'post', path: () => `/api/admin/universities/${uniId}/reverification/start` },
    { method: 'post', path: () => `/api/admin/universities/${uniId}/reverification/convert` },
    { method: 'post', path: () => `/api/admin/universities/${uniId}/reverification/clear` },
    { method: 'get', path: () => '/api/admin/reverification/all' },
    { method: 'post', path: () => '/api/admin/reverification/all/start' },
    { method: 'post', path: () => '/api/admin/reverification/all/convert' },
    { method: 'post', path: () => '/api/admin/reverification/all/clear' },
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

    it('GET /api/admin/universities/:uni_id/reverification', async () => {
      const res = await request(adminApp.app).get(`/api/admin/universities/${uniId}/reverification`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('stats');
    });

    it('POST /api/admin/universities/:uni_id/reverification/start', async () => {
      const res = await request(adminApp.app).post(`/api/admin/universities/${uniId}/reverification/start`);
      expect([200, 404]).toContain(res.status);
    });

    it('POST /api/admin/universities/:uni_id/reverification/convert', async () => {
      const res = await request(adminApp.app).post(`/api/admin/universities/${uniId}/reverification/convert`);
      expect([200, 404]).toContain(res.status);
    });

    it('POST /api/admin/universities/:uni_id/reverification/clear', async () => {
      const res = await request(adminApp.app).post(`/api/admin/universities/${uniId}/reverification/clear`);
      expect(res.status).toBe(200);
    });

    it('GET /api/admin/reverification/all', async () => {
      const res = await request(adminApp.app).get('/api/admin/reverification/all');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('stats');
    });

    it('POST /api/admin/reverification/all/start', async () => {
      const res = await request(adminApp.app).post('/api/admin/reverification/all/start');
      expect(res.status).toBe(200);
    });

    it('POST /api/admin/reverification/all/convert', async () => {
      const res = await request(adminApp.app).post('/api/admin/reverification/all/convert');
      expect(res.status).toBe(200);
    });

    it('POST /api/admin/reverification/all/clear', async () => {
      const res = await request(adminApp.app).post('/api/admin/reverification/all/clear');
      expect(res.status).toBe(200);
    });
  });

  describe('Error Handling', () => {
    it('POST /api/admin/universities/:uni_id/reverification/start - 404 for unknown uni', async () => {
      const adminApp = await createTestApp({ testSessionUserId: adminUserId });
      const res = await request(adminApp.app).post('/api/admin/universities/99999/reverification/start');
      expect(res.status).toBe(404);
      await adminApp.pool.end();
    });

    it('POST /api/admin/universities/:uni_id/reverification/convert - 404 for unknown uni', async () => {
      const adminApp = await createTestApp({ testSessionUserId: adminUserId });
      const res = await request(adminApp.app).post('/api/admin/universities/99999/reverification/convert');
      expect(res.status).toBe(404);
      await adminApp.pool.end();
    });
  });
});
