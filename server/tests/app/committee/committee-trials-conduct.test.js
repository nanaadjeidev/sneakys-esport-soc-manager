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

beforeAll(async () => {
  ctx = await createTestApp();
  
  const user = await ctx.pool.query('SELECT user_id, uni_id FROM \"User\" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
  uniId = user.rows[0]?.uni_id;

  const game = await ctx.pool.query('SELECT game_id FROM game LIMIT 1');
  gameId = game.rows[0]?.game_id;

  // Need president role for some conduct actions
  const role = await ctx.pool.query('SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = TRUE LIMIT 1', [uniId]);
  const presidentRoleId = role.rows[0]?.role_id;
  if (userId && presidentRoleId) {
    await ctx.pool.query('INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE) ON CONFLICT DO NOTHING', [userId, presidentRoleId]);
  }

  trialId = await createTrial(ctx.pool, uniId, userId, gameId);
  signupId = await createSignup(ctx.pool, trialId, userId, { status: 'accepted' });
});

afterAll(async () => {
  if (trialId) {
    await cleanupTrial(ctx.pool, trialId);
  }
  await ctx.pool.end();
});

describe('committee-trials-conduct', () => {
  describe('auth boundaries', () => {
    const routes = [
      ['POST', `/api/committee/UNI_ID/trials/TRIAL_ID/start`],
      ['POST', `/api/committee/UNI_ID/trials/TRIAL_ID/close`],
      ['GET', `/api/committee/UNI_ID/trials/TRIAL_ID/pre-trial`],
      ['GET', `/api/committee/UNI_ID/trials/TRIAL_ID/rankings`],
      ['PUT', `/api/committee/UNI_ID/trials/TRIAL_ID/rankings`, [400, 401]],
    ];

    it.each(routes)('%s %s → 401 unauthenticated', async (method, route, expected = 401) => {
      const actualRoute = route.replace('UNI_ID', uniId).replace('TRIAL_ID', trialId);
      const res = await request(ctx.app)[method.toLowerCase()](actualRoute);
      expect([expected].flat()).toContain(res.status);
    });
  });

  describe('GET /:trial_session_id/pre-trial', () => {
    it('returns pre-trial data (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${trialId}/pre-trial`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('signups');
      expect(res.body.signups.length).toBeGreaterThan(0);
      await authed.pool.end();
    });
  });

  describe('POST /:trial_session_id/start', () => {
    it('starts the trial (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/${trialId}/start`)
        .send({ lobby_count: 1 });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });

    it('fails if trial already in_progress', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/${trialId}/start`)
        .send({ lobby_count: 1 });
      expect(res.status).toBe(400);
      await authed.pool.end();
    });
  });

  describe('Rankings management', () => {
    it('GET /:trial_session_id/rankings returns rankings', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${trialId}/rankings`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.signups)).toBe(true);
      await authed.pool.end();
    });

    it('PUT /:trial_session_id/rankings updates rankings', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/trials/${trialId}/rankings`)
        .send({
          rankings: [
            { signup_id: signupId, rank: 1 }
          ]
        });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });

  describe('POST /:trial_session_id/close', () => {
    it('closes the trial (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).post(`/api/committee/${uniId}/trials/${trialId}/close`);
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });
});
