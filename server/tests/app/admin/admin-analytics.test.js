import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let adminUserId;
let nonAdminUserId;

beforeAll(async () => {
  ctx = await createTestApp();
  const adminResult = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  adminUserId = adminResult.rows[0]?.user_id;
  if (adminUserId) {
    await ctx.pool.query('UPDATE "User" SET is_platform_admin = TRUE WHERE user_id = $1', [adminUserId]);
  }

  const nonAdminResult = await ctx.pool.query('SELECT user_id FROM "User" WHERE is_platform_admin = FALSE LIMIT 1');
  nonAdminUserId = nonAdminResult.rows[0]?.user_id;
});

afterAll(async () => {
  if (!ctx?.pool) return;
  await ctx.pool.end();
});

describe('Admin Analytics', () => {
  const routes = [
    { method: 'get', path: () => '/api/admin/analytics' },
    { method: 'get', path: () => '/api/admin/audit-logs' },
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

    it('GET /api/admin/analytics - returns stats', async () => {
      const res = await request(adminApp.app).get('/api/admin/analytics');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('stats');
      expect(res.body.stats).toHaveProperty('users');
    });

    it('GET /api/admin/audit-logs - returns logs', async () => {
      const res = await request(adminApp.app).get('/api/admin/audit-logs');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('logs');
      expect(Array.isArray(res.body.logs)).toBe(true);
    });

    it('GET /api/admin/audit-logs - filters by admin_user_id', async () => {
      const res = await request(adminApp.app).get(`/api/admin/audit-logs?admin_user_id=${adminUserId}`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('logs');
    });
  });
});
