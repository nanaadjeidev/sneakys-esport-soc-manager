import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let adminUserId;
let nonAdminUserId;
let uniId;

beforeAll(async () => {
  ctx = await createTestApp();
  const result = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  adminUserId = result.rows[0]?.user_id;
  if (adminUserId) {
    await ctx.pool.query('UPDATE "User" SET is_platform_admin = TRUE WHERE user_id = $1', [adminUserId]);
  }

  const nonAdminResult = await ctx.pool.query('SELECT user_id FROM "User" WHERE is_platform_admin = FALSE LIMIT 1');
  nonAdminUserId = nonAdminResult.rows[0]?.user_id;

  const uniResult = await ctx.pool.query("SELECT uni_id FROM University WHERE url_slug = 'university-of-portsmouth'");
  uniId = uniResult.rows[0]?.uni_id;
});

afterAll(async () => {
  if (!ctx?.pool) return;
  await ctx.pool.end();
});

describe('Admin Universities', () => {
  const routes = [
    { method: 'get', path: () => '/api/admin/universities' },
    { method: 'post', path: () => '/api/admin/universities' },
    { method: 'put', path: () => `/api/admin/universities/${uniId || 1}` },
    { method: 'delete', path: () => `/api/admin/universities/${uniId || 1}` },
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

    it('lists universities for admin', async () => {
      const res = await request(adminApp.app).get('/api/admin/universities');
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.universities)).toBe(true);
    });

    it('creates a new university', async () => {
      const res = await request(adminApp.app)
        .post('/api/admin/universities')
        .send({
          uni_name: `Test University ${Date.now()}`,
          email_domains: [`test${Date.now()}.ac.uk`],
          url_slug: `test-uni-slug-${Date.now()}`
        });
      expect(res.status).toBe(201);
    });

    it('updates university', async () => {
      if (!uniId) return;
      const res = await request(adminApp.app)
        .put(`/api/admin/universities/${uniId}`)
        .send({ society_name: 'Updated Society Name' });
      expect(res.status).toBe(200);
    });

    it('deletes university', async () => {
      // Create one first
      const newUniRes = await request(adminApp.app)
        .post('/api/admin/universities')
        .send({
          uni_name: `Delete Me ${Date.now()}`,
          email_domains: [`del${Date.now()}.ac.uk`],
          url_slug: `delete-me-${Date.now()}`
        });
      const newUniId = newUniRes.body.university.uni_id;
      const res = await request(adminApp.app).delete(`/api/admin/universities/${newUniId}`);
      expect(res.status).toBe(200);
    });
  });

  describe('Error Handling', () => {
    it('rejects creating university with missing fields', async () => {
      const adminApp = await createTestApp({ testSessionUserId: adminUserId });
      const res = await request(adminApp.app)
        .post('/api/admin/universities')
        .send({ uni_name: 'Test Uni' });
      expect(res.status).toBe(400);
      await adminApp.pool.end();
    });

    it('rejects duplicate email domain', async () => {
      const adminApp = await createTestApp({ testSessionUserId: adminUserId });
      // UoP should already exist from seed
      const res = await request(adminApp.app)
        .post('/api/admin/universities')
        .send({
          uni_name: 'Duplicate',
          email_domains: ['myport.ac.uk'],
          url_slug: 'duplicate-test-slug'
        });
      expect(res.status).toBe(409);
      await adminApp.pool.end();
    });
  });
});
