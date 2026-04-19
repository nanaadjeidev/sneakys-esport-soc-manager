import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';
import { createTrial, cleanupTrial, createSignup } from '../../helpers/factories.js';

let ctx;
let userId;
let uniId;
let gameId;
let trialId;
let signupId;
let presidentRoleId;

beforeAll(async () => {
  ctx = await createTestApp();
  
  // Query userId, uniId from seed 'sneaky'
  const user = await ctx.pool.query('SELECT user_id, uni_id FROM \"User\" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
  uniId = user.rows[0]?.uni_id;

  // Query presidentRoleId
  const role = await ctx.pool.query('SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = TRUE LIMIT 1', [uniId]);
  presidentRoleId = role.rows[0]?.role_id;

  if (userId && presidentRoleId) {
    // Assign sneaky to president role
    await ctx.pool.query('DELETE FROM usercommitteerole WHERE user_id = $1 AND role_id = $2', [userId, presidentRoleId]);
    await ctx.pool.query('INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE)', [userId, presidentRoleId]);
  }

  // Query gameId
  const game = await ctx.pool.query('SELECT game_id FROM game LIMIT 1');
  gameId = game.rows[0]?.game_id;

  // Create a test trial
  trialId = await createTrial(ctx.pool, uniId, userId, gameId);
  
  // Create a test signup
  signupId = await createSignup(ctx.pool, trialId, userId);
});

afterAll(async () => {
  if (trialId) {
    await cleanupTrial(ctx.pool, trialId);
  }
  await ctx.pool.end();
});

describe('committee-trials', () => {
  describe('auth boundaries - trials', () => {
    const protectedRoutes = [
      ['GET', `/api/committee/UNI_ID/trials`],
      ['GET', `/api/committee/UNI_ID/trials/GAME_ID/active`],
      ['POST', `/api/committee/UNI_ID/trials`, [400, 401]],
      ['PUT', `/api/committee/UNI_ID/trials/TRIAL_ID`],
      ['GET', `/api/committee/UNI_ID/trials/TRIAL_ID/detail`],
      ['DELETE', `/api/committee/UNI_ID/trials/TRIAL_ID`],
    ];

    it.each(protectedRoutes)('%s %s → 401 unauthenticated', async (method, route, expected = 401) => {
      const actualRoute = route
        .replace('UNI_ID', uniId)
        .replace('GAME_ID', gameId)
        .replace('TRIAL_ID', trialId);
      const res = await request(ctx.app)[method.toLowerCase()](actualRoute);
      expect([expected].flat()).toContain(res.status);
    });
  });

  describe('GET /:uni_id/trials', () => {
    it('returns trials array (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.trials)).toBe(true);
      expect(res.body.trials.some(t => t.trial_session_id === trialId)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('GET /:uni_id/trials/:game_id/active', () => {
    it('returns active trial (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${gameId}/active`);
      expect(res.status).toBe(200);
      expect(res.body.trial.trial_session_id).toBe(trialId);
      await authed.pool.end();
    });
  });

  describe('POST /:uni_id/trials', () => {
    it('creates trial (201)', async () => {
      // Close existing trial to avoid free-tier "one active trial" limit
      await ctx.pool.query('UPDATE TrialSession SET status = $1 WHERE trial_session_id = $2', ['closed', trialId]);
      const authed = await createTestApp({ testSessionUserId: userId });
      const otherGame = await authed.pool.query('SELECT game_id FROM game WHERE game_id != $1 LIMIT 1', [gameId]);
      const otherGameId = otherGame.rows[0]?.game_id;

      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials`)
        .send({ title: 'New Trial', game_id: otherGameId });
      expect(res.status).toBe(201);
      // Cleanup: reopen original trial for subsequent tests, delete new trial
      await ctx.pool.query('UPDATE TrialSession SET status = $1 WHERE trial_session_id = $2', ['open', trialId]);
      await ctx.pool.query('DELETE FROM TrialSession WHERE trial_session_id = $1', [res.body.trial_session_id]);
      await authed.pool.end();
    });
  });

  describe('PUT /:uni_id/trials/:id', () => {
    it('updates trial (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/trials/${trialId}`)
        .send({ title: 'Updated Trial Title' });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });

  describe('GET /:uni_id/trials/:id/detail', () => {
    it('returns trial detail (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${trialId}/detail`);
      expect(res.status).toBe(200);
      expect(res.body.trial.trial_session_id).toBe(trialId);
      await authed.pool.end();
    });
  });

  describe('DELETE /:uni_id/trials/:id', () => {
    it('deletes trial (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      // Create a temporary trial to delete
      const tempId = await createTrial(authed.pool, uniId, userId, gameId, { title: 'Temp', status: 'closed' });
      const res = await request(authed.app).delete(`/api/committee/${uniId}/trials/${tempId}`);
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });
});
