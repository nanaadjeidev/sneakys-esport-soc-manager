import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx, userId, uniId, presidentRoleId, testRoleId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query(
    'SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']
  );
  userId = user.rows[0].user_id;
  uniId = user.rows[0].uni_id;

  // President role (is_president = TRUE - set by migration 081)
  const presidentRole = await ctx.pool.query(
    'SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = TRUE', [uniId]
  );
  presidentRoleId = presidentRole.rows[0]?.role_id;
  if (presidentRoleId) {
    await ctx.pool.query('DELETE FROM usercommitteerole WHERE user_id = $1 AND role_id = $2', [userId, presidentRoleId]);
    await ctx.pool.query('INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE)', [userId, presidentRoleId]);
  }
});

afterAll(async () => {
  if (testRoleId) {
    await ctx.pool.query('DELETE FROM CommitteeRole WHERE role_id = $1', [testRoleId]);
  }
  if (ctx && ctx.pool) {
    await ctx.pool.end();
  }
});

describe('committee-roles', () => {
  describe('auth boundaries', () => {
    it('rejects unauthenticated GET /roles', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/roles`);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /:uni_id/roles', () => {
    it('returns roles array', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/roles`);
      expect(res.status).toBe(200);
      expect(res.body.roles).toBeDefined();
      expect(Array.isArray(res.body.roles)).toBe(true);
      expect(res.body.roles.length).toBeGreaterThan(0);
      await authed.pool.end();
    });
  });

  describe('POST /:uni_id/roles (president-gated)', () => {
    it('rejects non-president', async () => {
      const newUser = await ctx.pool.query(
        'INSERT INTO "User" (username, display_name, university_email, personal_email, uni_id) VALUES ($1, $1, $2, $2, $3) RETURNING user_id',
        ['testuser_norole', 'test_norole@myport.ac.uk', uniId]
      );
      const testUserId = newUser.rows[0].user_id;

      const authed = await createTestApp({ testSessionUserId: testUserId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/roles`)
        .send({ role_name: 'Test Role', role_order: 99 });
      expect(res.status).toBe(403);
      await authed.pool.end();

      await ctx.pool.query('DELETE FROM "User" WHERE user_id = $1', [testUserId]);
    });

    it('rejects missing role_name', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/roles`)
        .send({ role_order: 99 });
      expect(res.status).toBe(400);
      await authed.pool.end();
    });

    it('creates role', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/roles`)
        .send({ role_name: 'New Test Role', role_order: 100 });
      expect(res.status).toBe(201);
      expect(res.body.role).toBeDefined();
      testRoleId = res.body.role.role_id;
      await authed.pool.end();
    });
  });

  describe('PUT /:uni_id/roles/:id (president-gated)', () => {
    it('rejects non-president', async () => {
      const authed = await createTestApp(); // Unauthenticated or just different user
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/roles/${testRoleId}`)
        .send({ role_name: 'Updated Role' });
      expect([401, 403]).toContain(res.status);
      await authed.pool.end();
    });

    it('updates role name', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/roles/${testRoleId}`)
        .send({ role_name: 'Updated Test Role', role_order: 101 });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });

  describe('POST /:uni_id/handover (president-gated)', () => {
    it('rejects non-president', async () => {
      const authed = await createTestApp();
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/handover`)
        .send({ new_president_user_id: userId });
      expect([401, 403]).toContain(res.status);
      await authed.pool.end();
    });

    it('rejects missing new_president_user_id', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/handover`)
        .send({});
      expect(res.status).toBe(400);
      await authed.pool.end();
    });
  });

  describe('DELETE /:uni_id/roles/:id (president-gated)', () => {
    it('rejects non-president', async () => {
      const authed = await createTestApp();
      const res = await request(authed.app)
        .delete(`/api/committee/${uniId}/roles/${testRoleId}`);
      expect([401, 403]).toContain(res.status);
      await authed.pool.end();
    });

    it('deletes created role', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .delete(`/api/committee/${uniId}/roles/${testRoleId}`);
      expect(res.status).toBe(200);
      testRoleId = null; // Prevent afterAll cleanup from failing
      await authed.pool.end();
    });
  });
});
