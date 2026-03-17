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
  const role = await ctx.pool.query('SELECT role_id FROM CommitteeRole WHERE is_president = TRUE LIMIT 1');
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
  describe('auth boundaries — trials', () => {
    it('GET /:uni_id/trials → 401 unauthenticated', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/trials`);
      expect(res.status).toBe(401);
    });

    it('POST /:uni_id/trials → 401 unauthenticated', async () => {
      // Send a valid body so body validation passes and auth check runs
      const res = await request(ctx.app)
        .post(`/api/committee/${uniId}/trials`)
        .send({ title: 'Test Trial', game_id: gameId });
      expect(res.status).toBe(401);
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

  describe('GET /:uni_id/trials/:id', () => {
    it('returns single trial (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${trialId}/detail`);
      expect(res.status).toBe(200);
      expect(res.body.trial.trial_session_id).toBe(trialId);
      await authed.pool.end();
    });

    it('returns 404 for non-existent id', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/999999/detail`);
      expect(res.status).toBe(404);
      await authed.pool.end();
    });
  });

  describe('POST /:uni_id/trials — validation', () => {
    it('rejects missing title → 400', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials`)
        .send({ game_id: gameId });
      expect(res.status).toBe(400);
      await authed.pool.end();
    });

    it('creates trial with valid body → 201', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      // Use a different game to avoid the per-game active-trial conflict
      const otherGame = await authed.pool.query(
        'SELECT game_id FROM game WHERE game_id != $1 LIMIT 1', [gameId]
      );
      const otherGameId = otherGame.rows[0]?.game_id;
      // Temporarily mark university as premium to bypass the active-trial limit
      await authed.pool.query('UPDATE University SET is_premium = TRUE WHERE uni_id = $1', [uniId]);
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials`)
        .send({ title: 'Test Trial', game_id: otherGameId });
      expect(res.status).toBe(201);
      const secondTrialId = res.body.trial_session_id;
      if (secondTrialId) {
        await cleanupTrial(authed.pool, secondTrialId);
      }
      await authed.pool.query('UPDATE University SET is_premium = FALSE WHERE uni_id = $1', [uniId]);
      await authed.pool.end();
    });
  });

  describe('PUT /:uni_id/trials/:id', () => {
    it('updates trial title → 200', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/trials/${trialId}`)
        .send({ title: 'Updated Trial' });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });

  describe('GET /:uni_id/trials/:id/signups', () => {
    it('rejects unauthenticated → 401', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/trials/${trialId}/signups`);
      expect(res.status).toBe(401);
    });

    it('returns signups array (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${trialId}/signups`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.signups)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('PATCH /api/committee/:uni_id/trials/:trial_id/signups/:signup_id/no-show', () => {
    it('marks no-show with missing body (defaults to true) → 200', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .patch(`/api/committee/${uniId}/trials/${trialId}/signups/${signupId}/no-show`)
        .send({});
      expect(res.status).toBe(200);
      await authed.pool.end();
    });

    it('marks no-show → 200', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .patch(`/api/committee/${uniId}/trials/${trialId}/signups/${signupId}/no-show`)
        .send({ no_show: true });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });

    it('unmarks no-show → 200', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .patch(`/api/committee/${uniId}/trials/${trialId}/signups/${signupId}/no-show`)
        .send({ no_show: false });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });

  describe('POST /:uni_id/trials/:id/start', () => {
    it('rejects unauthenticated → 401', async () => {
      const res = await request(ctx.app).post(`/api/committee/${uniId}/trials/${trialId}/start`);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /:uni_id/trials/:id/rankings', () => {
    it('returns rankings (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${trialId}/rankings`);
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });
});
