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

  // Create a trial
  trialId = await createTrial(ctx.pool, uniId, userId, gameId);
  
  // Create a signup
  signupId = await createSignup(ctx.pool, trialId, userId, { player_name: 'Test Player' });
});

afterAll(async () => {
  if (trialId) {
    await cleanupTrial(ctx.pool, trialId);
  }
  await ctx.pool.end();
});

describe('committee-trials-signups', () => {
  const routes = [
    { method: 'get', path: (tid, sid) => `/api/committee/${uniId}/trials/${tid}/signups` },
    { method: 'patch', path: (tid, sid) => `/api/committee/${uniId}/trials/${tid}/signups/${sid}/accept` },
    { method: 'patch', path: (tid, sid) => `/api/committee/${uniId}/trials/${tid}/signups/${sid}/reject` },
    { method: 'patch', path: (tid, sid) => `/api/committee/${uniId}/trials/${tid}/signups/${sid}/no-show` },
    { method: 'get', path: (tid, sid) => `/api/committee/${uniId}/trials/signups/${sid}` },
    { method: 'post', path: (tid, sid) => `/api/committee/${uniId}/trials/signups/${sid}/comments` },
    { method: 'put', path: (tid, sid) => `/api/committee/${uniId}/trials/signups/${sid}` },
    { method: 'post', path: (tid, sid) => `/api/committee/${uniId}/trials/${tid}/signups/manual` },
  ];

  describe('auth boundaries', () => {
    it.each(routes)('$method $path → 401 unauthenticated', async ({ method, path }) => {
      const res = await request(ctx.app)[method](path(trialId, signupId));
      expect(res.status).toBe(401);
    });
  });

  describe('authenticated signup routes', () => {
    let authed;

    beforeAll(async () => {
      authed = await createTestApp({ testSessionUserId: userId });
    });

    afterAll(async () => {
      await authed.pool.end();
    });

    it('GET /:trial_session_id/signups → 200', async () => {
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${trialId}/signups`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('signups');
      expect(res.body).toHaveProperty('stats');
    });

    it('PATCH /:trial_session_id/signups/:signup_id/accept → 200', async () => {
      const res = await request(authed.app).patch(`/api/committee/${uniId}/trials/${trialId}/signups/${signupId}/accept`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('PATCH /:trial_session_id/signups/:signup_id/reject → 200', async () => {
      const res = await request(authed.app).patch(`/api/committee/${uniId}/trials/${trialId}/signups/${signupId}/reject`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('PATCH /:trial_session_id/signups/:signup_id/no-show → 200', async () => {
      const res = await request(authed.app)
        .patch(`/api/committee/${uniId}/trials/${trialId}/signups/${signupId}/no-show`)
        .send({ no_show: true });
      expect(res.status).toBe(200);
      expect(res.body.no_show).toBe(true);
    });

    it('GET /signups/:signup_id → 200', async () => {
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/signups/${signupId}`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('signup');
      expect(res.body).toHaveProperty('comments');
    });

    it('POST /signups/:signup_id/comments → 200', async () => {
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/signups/${signupId}/comments`)
        .send({ comment: 'Test comment' });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('PUT /signups/:signup_id → 200 (rating update)', async () => {
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/trials/signups/${signupId}`)
        .send({ rating: 7 });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('PUT /signups/:signup_id → 200 (status update)', async () => {
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/trials/signups/${signupId}`)
        .send({ status: 'waitlist' });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('POST /:trial_session_id/signups/manual → 201', async () => {
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/${trialId}/signups/manual`)
        .send({
          player_name: 'Manual Player',
          player_email: 'manual@example.com',
          status: 'accepted'
        });
      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body).toHaveProperty('signup_id');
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

    it('returns 404 for non-existent signup', async () => {
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/signups/999999`);
      expect(res.status).toBe(404);
    });

    it('returns 400 for empty comment', async () => {
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/signups/${signupId}/comments`)
        .send({ comment: '' });
      expect(res.status).toBe(400);
    });

    it('returns 400 for invalid manual signup body', async () => {
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/${trialId}/signups/manual`)
        .send({
          // missing player_name
          player_email: 'invalid'
        });
      expect(res.status).toBe(400);
    });

    it('returns 403 for insufficient permissions (non-committee)', async () => {
      // Create a user without committee permissions
      const otherUser = await authed.pool.query('INSERT INTO "User" (username, email, uni_id, verified) VALUES ($1, $2, $3, TRUE) RETURNING user_id', ['other_user_2', 'other2@example.com', uniId]);
      const otherUserId = otherUser.rows[0].user_id;
      
      const otherAuthed = await createTestApp({ testSessionUserId: otherUserId });
      const res = await request(otherAuthed.app).get(`/api/committee/${uniId}/trials/${trialId}/signups`);
      expect(res.status).toBe(403);
      
      await otherAuthed.pool.end();
      await authed.pool.query('DELETE FROM "User" WHERE user_id = $1', [otherUserId]);
    });
  });
});
