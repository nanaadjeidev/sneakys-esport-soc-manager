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
  describe('auth boundaries - trials', () => {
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

  describe('POST /:uni_id/trials - validation', () => {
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

  // ─── PUT /api/committee/:uni_id/trials/signups/:signup_id ─────────────────
  describe('PUT /:uni_id/trials/signups/:signup_id (rating / seeding update)', () => {
    it('rejects unauthenticated → 401', async () => {
      const res = await request(ctx.app)
        .put(`/api/committee/${uniId}/trials/signups/${signupId}`)
        .send({ rating: 7.0 });
      expect(res.status).toBe(401);
    });

    it('rejects rating below 1 → 400', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/trials/signups/${signupId}`)
        .send({ rating: 0.5 });
      expect(res.status).toBe(400);
      await authed.pool.end();
    });

    it('rejects rating above 10 → 400', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/trials/signups/${signupId}`)
        .send({ rating: 10.5 });
      expect(res.status).toBe(400);
      await authed.pool.end();
    });

    it('rejects missing rating field → 400', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/trials/signups/${signupId}`)
        .send({});
      expect(res.status).toBe(400);
      await authed.pool.end();
    });

    it('rejects signup from a different university → 404', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/999999/trials/signups/${signupId}`)
        .send({ rating: 7.0 });
      expect(res.status).toBe(404);
      await authed.pool.end();
    });

    it('sets rating and initial_seeding together → 200', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/trials/signups/${signupId}`)
        .send({ rating: 7.5 });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Verify both columns were written to the database
      const row = await authed.pool.query(
        'SELECT rating, initial_seeding FROM TrialSignup WHERE signup_id = $1',
        [signupId]
      );
      expect(parseFloat(row.rows[0].rating)).toBe(7.5);
      expect(parseFloat(row.rows[0].initial_seeding)).toBe(7.5);
      await authed.pool.end();
    });

    it('accepts boundary values 1.0 and 10.0 → 200', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      for (const boundary of [1.0, 10.0]) {
        const res = await request(authed.app)
          .put(`/api/committee/${uniId}/trials/signups/${signupId}`)
          .send({ rating: boundary });
        expect(res.status).toBe(200);
      }
      await authed.pool.end();
    });
  });

  // ─── GET /api/committee/:uni_id/trials/:id/pre-trial ─────────────────────
  describe('GET /:uni_id/trials/:id/pre-trial', () => {
    let acceptedSignupId;

    beforeAll(async () => {
      // Create an accepted signup so the endpoint returns it (it filters by status)
      acceptedSignupId = await createSignup(ctx.pool, trialId, userId, {
        status: 'accepted',
        player_name: 'Pre-Trial Player',
        player_email: 'pretrial_player@example.com',
        custom_responses: JSON.stringify({ in_game_name: 'PTPlayer99' }),
      });
      // Give the signup a seeding via the rating column + initial_seeding
      await ctx.pool.query(
        'UPDATE TrialSignup SET rating = 8.0, initial_seeding = 8.0 WHERE signup_id = $1',
        [acceptedSignupId]
      );
    });

    afterAll(async () => {
      if (acceptedSignupId) {
        await ctx.pool.query('DELETE FROM TrialSignup WHERE signup_id = $1', [acceptedSignupId]);
      }
    });

    it('rejects unauthenticated → 401', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/trials/${trialId}/pre-trial`);
      expect(res.status).toBe(401);
    });

    it('returns 404 for non-existent trial', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/999999/pre-trial`);
      expect(res.status).toBe(404);
      await authed.pool.end();
    });

    it('returns correct shape → 200', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${trialId}/pre-trial`);
      expect(res.status).toBe(200);

      const { trial, teamSize, templateSettings, signups } = res.body;
      expect(trial.trial_session_id).toBe(trialId);
      expect(typeof trial.title).toBe('string');
      expect(typeof trial.game_name).toBe('string');
      expect(typeof teamSize).toBe('number');
      expect(Array.isArray(templateSettings.metrics)).toBe(true);
      expect(Array.isArray(signups)).toBe(true);
      await authed.pool.end();
    });

    it('signups include seeding field (not raw TrueSkill rating)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });

      // Simulate TrueSkill overwriting rating mid-trial (0-100 scale)
      await authed.pool.query(
        'UPDATE TrialSignup SET rating = 72.3 WHERE signup_id = $1',
        [acceptedSignupId]
      );

      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${trialId}/pre-trial`);
      expect(res.status).toBe(200);

      const found = res.body.signups.find(s => s.signup_id === acceptedSignupId);
      expect(found).toBeDefined();
      // seeding must reflect initial_seeding (8.0), NOT the TrueSkill-overwritten rating (72.3)
      expect(found.seeding).toBe(8.0);

      // Restore rating for other tests
      await authed.pool.query(
        'UPDATE TrialSignup SET rating = 8.0 WHERE signup_id = $1',
        [acceptedSignupId]
      );
      await authed.pool.end();
    });

    it('excludes no-show signups', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });

      await authed.pool.query(
        'UPDATE TrialSignup SET no_show = TRUE WHERE signup_id = $1',
        [acceptedSignupId]
      );

      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${trialId}/pre-trial`);
      expect(res.status).toBe(200);
      const found = res.body.signups.find(s => s.signup_id === acceptedSignupId);
      expect(found).toBeUndefined();

      // Restore
      await authed.pool.query(
        'UPDATE TrialSignup SET no_show = FALSE WHERE signup_id = $1',
        [acceptedSignupId]
      );
      await authed.pool.end();
    });

    it('seeding is null when no rating has been set', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });

      // Create a signup with no rating/seeding
      const unratedId = await createSignup(authed.pool, trialId, userId, {
        status: 'accepted',
        player_name: 'Unrated Player',
        player_email: 'unrated_player@example.com',
      });

      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${trialId}/pre-trial`);
      expect(res.status).toBe(200);
      const found = res.body.signups.find(s => s.signup_id === unratedId);
      expect(found).toBeDefined();
      expect(found.seeding).toBeNull();

      await authed.pool.query('DELETE FROM TrialSignup WHERE signup_id = $1', [unratedId]);
      await authed.pool.end();
    });
  });
});
