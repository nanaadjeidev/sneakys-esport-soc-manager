import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let adminUserId;
let uniId;

beforeAll(async () => {
  ctx = await createTestApp();
  const result = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  adminUserId = result.rows[0]?.user_id;
  if (adminUserId) {
    await ctx.pool.query('UPDATE "User" SET is_platform_admin = TRUE WHERE user_id = $1', [adminUserId]);
  }
  const uniResult = await ctx.pool.query("SELECT uni_id FROM University WHERE url_slug = 'university-of-portsmouth'");
  uniId = uniResult.rows[0]?.uni_id;
});

afterAll(async () => {
  if (!ctx?.pool) return;
  await ctx.pool.end();
});

describe('Admin Teams & Games', () => {
  it('returns admin games list', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/games');
    expect(res.status).toBe(200);
    expect(res.body.games.length).toBeGreaterThan(0);
    await authed.pool.end();
  });

  it('GET /api/admin/games/:game_id - returns game details', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const gameRes = await authed.pool.query('SELECT game_id FROM Game LIMIT 1');
    const gameId = gameRes.rows[0].game_id;
    const res = await request(authed.app).get(`/api/admin/games/${gameId}`);
    expect(res.status).toBe(200);
    expect(res.body.game.game_id).toBe(gameId);
    await authed.pool.end();
  });

  it('GET /api/admin/games/:game_id - returns 404 for non-existent game', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/games/99999');
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('GET /api/admin/teams - returns teams', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/teams');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.teams)).toBe(true);
    await authed.pool.end();
  });

  it('PATCH /api/admin/teams/:id/active - toggles team status', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    // Find a team id first
    const teamRes = await authed.pool.query('SELECT team_id FROM Team LIMIT 1');
    if (teamRes.rows.length > 0) {
      const teamId = teamRes.rows[0].team_id;
      const res = await request(authed.app)
        .patch(`/api/admin/teams/${teamId}/active`)
        .send({ is_active: false });
      expect(res.status).toBe(200);
      expect(res.body.team.is_active).toBe(false);
    }
    await authed.pool.end();
  });

  it('POST /api/admin/teams - creates team', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const gameRes = await authed.pool.query('SELECT game_id FROM Game LIMIT 1');
    const gameId = gameRes.rows[0].game_id;
    const res = await request(authed.app)
      .post('/api/admin/teams')
      .send({
        team_name: 'New Test Team',
        uni_id: uniId,
        game_id: gameId
      });
    expect(res.status).toBe(201);
    await authed.pool.end();
  });

  it('DELETE /api/admin/teams/:team_id - deletes team', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const teamRes = await authed.pool.query('SELECT team_id FROM Team LIMIT 1');
    if (teamRes.rows.length > 0) {
      const teamId = teamRes.rows[0].team_id;
      const res = await request(authed.app).delete(`/api/admin/teams/${teamId}`);
      expect(res.status).toBe(200);
    }
    await authed.pool.end();
  });
});
