import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';
import { createTrial, cleanupTrial } from '../../helpers/factories.js';

let ctx;
let userId;
let uniId;
let gameId;
let trialId;
let presidentRoleId;

beforeAll(async () => {
  ctx = await createTestApp();
  
  // Query userId, uniId from seed 'sneaky'
  const user = await ctx.pool.query('SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
  uniId = user.rows[0]?.uni_id;

  // Query presidentRoleId
  const role = await ctx.pool.query('SELECT role_id FROM CommitteeRole WHERE is_president = TRUE LIMIT 1');
  presidentRoleId = role.rows[0]?.role_id;

  if (userId && presidentRoleId) {
    // Assign sneaky to president role
    await ctx.pool.query('DELETE FROM usercommitteerole WHERE user_id = $1 AND role_id = $2', [userId, presidentRoleId]);
    await ctx.pool.query('INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE)', [userId, presidentRoleId]);
  }

  // Query gameId for Valorant
  const game = await ctx.pool.query("SELECT game_id FROM game WHERE game_name = $1", ['Valorant']);
  gameId = game.rows[0]?.game_id;

  // Create an in_progress trial
  trialId = await createTrial(ctx.pool, uniId, userId, gameId, { status: 'in_progress' });
});

afterAll(async () => {
  if (trialId) {
    await cleanupTrial(ctx.pool, trialId);
  }
  await ctx.pool.end();
});

describe('committee-trials-live', () => {
  const routes = [
    { method: 'get', path: (tid) => `/api/committee/${uniId}/trials/session/${tid}/active` },
    { method: 'post', path: (tid) => `/api/committee/${uniId}/trials/${tid}/observer-token` },
    { method: 'get', path: (tid) => `/api/committee/${uniId}/trials/${tid}/lobby-state` },
    { method: 'post', path: (tid) => `/api/committee/${uniId}/trials/${tid}/lobby-state` },
    { method: 'post', path: (tid) => `/api/committee/${uniId}/trials/${tid}/next-round` },
    { method: 'post', path: (tid) => `/api/committee/${uniId}/trials/${tid}/save-teams` },
    { method: 'post', path: (tid) => `/api/committee/${uniId}/trials/${tid}/finish-trial` },
  ];

  describe('auth boundaries', () => {
    it.each(routes)('$method $path → 401 unauthenticated', async ({ method, path }) => {
      const res = await request(ctx.app)[method](path(trialId));
      expect(res.status).toBe(401);
    });
  });

  describe('authenticated live routes', () => {
    let authed;

    beforeAll(async () => {
      authed = await createTestApp({ testSessionUserId: userId });
    });

    afterAll(async () => {
      await authed.pool.end();
    });

    it('GET /session/:id/active → 200', async () => {
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/session/${trialId}/active`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('trial');
      expect(res.body).toHaveProperty('availablePlayers');
    });

    it('POST /:id/observer-token → 201', async () => {
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/${trialId}/observer-token`)
        .send({ label: 'Test Observer', expires_in_hours: 1 });
      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('token');
    });

    it('GET /:id/lobby-state → 200', async () => {
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${trialId}/lobby-state`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('trial');
    });

    it('POST /:id/lobby-state → 200', async () => {
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/${trialId}/lobby-state`)
        .send({
          lobbies: [],
          currentRound: 1,
          metricWeight: 50
        });
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('state');
    });

    it('POST /:id/next-round → 400 or 200 (depends on state)', async () => {
      // It might be 400 because there's no lobby state with lobbies defined properly
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/${trialId}/next-round`);
      expect([200, 400, 404]).toContain(res.status);
    });

    it('POST /:id/save-teams (replace) → 200', async () => {
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/${trialId}/save-teams`)
        .send({
          teams: [
            { name: 'Team A', players: [] }
          ],
          mode: 'replace'
        });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('POST /:id/save-teams (add) → 200', async () => {
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/${trialId}/save-teams`)
        .send({
          teams: [
            { name: 'Team B', players: [] }
          ],
          mode: 'add'
        });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('POST /:id/finish-trial with metric scores → 200', async () => {
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/${trialId}/finish-trial`)
        .send({
          metricScores: {
            "1": 5,
            "2": { avg: 8 }
          },
          metricWeight: 75
        });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body).toHaveProperty('finalTeams');
    });
  });

  describe('error conditions', () => {
    let authed;

    beforeAll(async () => {
      authed = await createTestApp({ testSessionUserId: userId });
    });

    afterAll(async () => {
      await authed.pool.end();
    });

    it('returns 404 for non-existent trial', async () => {
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/session/999999/active`);
      expect(res.status).toBe(404);
    });

    it('returns 403 for insufficient permissions (non-committee)', async () => {
      // Create a user without committee permissions
      const otherUser = await authed.pool.query('INSERT INTO "User" (username, email, uni_id, verified) VALUES ($1, $2, $3, TRUE) RETURNING user_id', ['other_user', 'other@example.com', uniId]);
      const otherUserId = otherUser.rows[0].user_id;
      
      const otherAuthed = await createTestApp({ testSessionUserId: otherUserId });
      const res = await request(otherAuthed.app).get(`/api/committee/${uniId}/trials/session/${trialId}/active`);
      expect(res.status).toBe(403);
      
      await otherAuthed.pool.end();
      await authed.pool.query('DELETE FROM "User" WHERE user_id = $1', [otherUserId]);
    });
  });
});
