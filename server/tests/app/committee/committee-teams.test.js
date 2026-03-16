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

  // President role (is_president = TRUE — set by migration 081)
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
    await ctx.pool.end();
  }
});

describe('Committee Teams Domain', () => {
  describe('auth boundaries', () => {
    it('unauthenticated GET /teams returns 401', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/teams`);
      expect(res.status).toBe(401);
    });

    it('unauthenticated GET /team-categories returns 401', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/team-categories`);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /:uni_id/teams', () => {
    it('returns teams array for authed user', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/teams`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.teams)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('GET /:uni_id/team-categories', () => {
    it('returns categories array for authed user', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/team-categories`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.categories || res.body)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('Team Categories CRUD (president-gated)', () => {
    let testCategoryId;

    it('POST /team-categories rejects non-president', async () => {
      // Find a non-president user or just use a session without roles (if possible)
      // For simplicity, we trust the middleware hasPermission/requirePresident works if we don't have the role.
      // But sneaky HAS the role now. Let's use a fresh app with no session user to test 401, 
      // or a user without the role for 403.
      
      // Create a user without roles
      const newUser = await ctx.pool.query(
        'INSERT INTO "User" (username, email, password_hash, uni_id) VALUES ($1, $2, $3, $4) RETURNING user_id',
        ['no_role_teams', 'no_role_teams@test.com', 'hash', uniId]
      );
      const noRoleUserId = newUser.rows[0].user_id;

      const authed = await createTestApp({ testSessionUserId: noRoleUserId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/team-categories`)
        .send({ name: 'Forbidden Category' });
      
      expect(res.status).toBe(403);
      await authed.pool.end();
      
      // Cleanup
      await ctx.pool.query('DELETE FROM "User" WHERE user_id = $1', [noRoleUserId]);
    });

    it('POST /team-categories creates a category', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/team-categories`)
        .send({ name: 'Test Category', description: 'Test Description' });
      
      expect(res.status).toBe(201);
      expect(res.body.category_id).toBeDefined();
      testCategoryId = res.body.category_id;
      await authed.pool.end();
    });

    it('PUT /team-categories/:id updates a category', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/team-categories/${testCategoryId}`)
        .send({ name: 'Updated Category', description: 'Updated Description' });
      
      expect(res.status).toBe(200);
      await authed.pool.end();
    });

    it('DELETE /team-categories/:id deletes a category', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .delete(`/api/committee/${uniId}/team-categories/${testCategoryId}`);
      
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });
});
