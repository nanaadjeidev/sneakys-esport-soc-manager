import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let userId;
let uniId;
let presidentRoleId;
let gameId;

beforeAll(async () => {
  ctx = await createTestApp();
  
  // Get uni and sneaky
  const uni = await ctx.pool.query('SELECT uni_id FROM university LIMIT 1');
  uniId = uni.rows[0].uni_id;

  const user = await ctx.pool.query('SELECT user_id FROM \"User\" WHERE username = $1', ['sneaky']);
  userId = user.rows[0].user_id;

  const game = await ctx.pool.query('SELECT game_id FROM game LIMIT 1');
  gameId = game.rows[0].game_id;

  const role = await ctx.pool.query('SELECT role_id FROM CommitteeRole WHERE is_president = TRUE LIMIT 1');
  presidentRoleId = role.rows[0]?.role_id;

  if (userId && presidentRoleId) {
    await ctx.pool.query('DELETE FROM usercommitteerole WHERE user_id = $1 AND role_id = $2', [userId, presidentRoleId]);
    await ctx.pool.query('INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE)', [userId, presidentRoleId]);
  }
});

afterAll(async () => {
  await ctx.pool.end();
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
    it('returns teams array (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/teams`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.teams)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('GET /:uni_id/team-categories', () => {
    it('returns categories array (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/team-categories`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.categories)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('Team Categories CRUD (president-gated)', () => {
    it('POST /team-categories rejects non-president', async () => {
      // Create a user without roles
      const newUser = await ctx.pool.query(
        'INSERT INTO "User" (username, display_name, university_email, personal_email, uni_id) VALUES ($1, $1, $2, $2, $3) RETURNING user_id',
        ['no_role_teams', 'no_role_teams@myport.ac.uk', uniId]
      );
      const noRoleUserId = newUser.rows[0].user_id;

      const authed = await createTestApp({ testSessionUserId: noRoleUserId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/team-categories`)
        .send({ name: 'Should Fail' });
      
      expect(res.status).toBe(403);
      await authed.pool.end();
    });

    it('POST /team-categories creates a category', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/team-categories`)
        .send({ name: 'Test Category', game_id: gameId });
      
      expect(res.status).toBe(200);
      expect(res.body.category).toBeDefined();
      await authed.pool.end();
    });
  });
});
