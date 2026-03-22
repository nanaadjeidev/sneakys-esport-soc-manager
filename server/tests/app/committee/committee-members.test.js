import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx, userId, uniId, presidentRoleId;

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
  if (ctx && ctx.pool) {
    await ctx.pool.end();
  }
});

describe('committee-members', () => {
  describe('auth boundaries', () => {
    it('rejects unauthenticated GET /members', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/members`);
      expect(res.status).toBe(401);
    });

    it('rejects unauthenticated GET /all-members', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/all-members`);
      expect(res.status).toBe(401);
    });

    it('rejects unauthenticated GET /my-permissions', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/my-permissions`);
      expect(res.status).toBe(401);
    });

    it('rejects unauthenticated GET /my-roles', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/my-roles`);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /:uni_id/members', () => {
    it('returns members array', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/members`);
      expect(res.status).toBe(200);
      expect(res.body.members).toBeDefined();
      expect(Array.isArray(res.body.members)).toBe(true);
      expect(res.body.members.length).toBeGreaterThan(0);
      await authed.pool.end();
    });
  });

  describe('GET /:uni_id/all-members', () => {
    it('returns all members including non-active', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/all-members`);
      expect(res.status).toBe(200);
      expect(res.body.members).toBeDefined();
      expect(Array.isArray(res.body.members)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('GET /:uni_id/my-permissions', () => {
    it('returns permissions object', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/my-permissions`);
      expect(res.status).toBe(200);
      expect(res.body.permissions).toBeDefined();
      await authed.pool.end();
    });
  });

  describe('GET /:uni_id/my-roles', () => {
    it('returns roles for the logged-in user', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/my-roles`);
      expect(res.status).toBe(200);
      expect(res.body.roles).toBeDefined();
      await authed.pool.end();
    });
  });

  describe('POST /:uni_id/members (president-gated)', () => {
    it('rejects non-president', async () => {
      // Create a user without president role
      const newUser = await ctx.pool.query(
        'INSERT INTO "User" (username, display_name, university_email, personal_email, uni_id) VALUES ($1, $1, $2, $2, $3) RETURNING user_id',
        ['testuser_nomember', 'test_nomember@myport.ac.uk', uniId]
      );
      const testUserId = newUser.rows[0].user_id;

      const authed = await createTestApp({ testSessionUserId: testUserId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/members`)
        .send({ user_id: userId });
      expect(res.status).toBe(403);
      await authed.pool.end();

      // Cleanup
      await ctx.pool.query('DELETE FROM "User" WHERE user_id = $1', [testUserId]);
    });

    it('rejects missing user_id body', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/members`)
        .send({});
      expect(res.status).toBe(400);
      await authed.pool.end();
    });

    it('adds existing user_id or returns 409 if already member', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      // sneaky is already a member - sending with their president role_id
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/members`)
        .send({ user_id: userId, role_id: presidentRoleId });
      expect([200, 409]).toContain(res.status);
      await authed.pool.end();
    });
  });

  describe('DELETE /:uni_id/members/:user_id/:role_id (president-gated)', () => {
    it('rejects non-president', async () => {
      const newUser = await ctx.pool.query(
        'INSERT INTO "User" (username, display_name, university_email, personal_email, uni_id) VALUES ($1, $1, $2, $2, $3) RETURNING user_id',
        ['testuser_nomember_del', 'test_nomember_del@myport.ac.uk', uniId]
      );
      const testUserId = newUser.rows[0].user_id;

      const authed = await createTestApp({ testSessionUserId: testUserId });
      // Route requires /:user_id/:role_id - provide both
      const res = await request(authed.app)
        .delete(`/api/committee/${uniId}/members/${userId}/${presidentRoleId}`);
      expect(res.status).toBe(403);
      await authed.pool.end();

      // Cleanup
      await ctx.pool.query('DELETE FROM "User" WHERE user_id = $1', [testUserId]);
    });
  });
});
