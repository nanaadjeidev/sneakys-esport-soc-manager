import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

vi.mock('../../utils/email.js', () => ({
  sendEmailIfPreferred: vi.fn(),
  buildTrialSignupConfirmationEmail: vi.fn(() => ({ subject: 'test', html: '<p>test</p>' })),
}));

let ctx, userId, uniId, gameId, trialSessionId;
const urlSlug = 'university-of-portsmouth';
const gameName = 'valorant';

beforeAll(async () => {
  ctx = await createTestApp();

  const user = await ctx.pool.query('SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
  uniId = user.rows[0]?.uni_id;

  const game = await ctx.pool.query('SELECT game_id FROM Game WHERE LOWER(game_name) = $1', [gameName]);
  gameId = game.rows[0]?.game_id;

  // Create an open trial session for the tests
  const trial = await ctx.pool.query(
    `INSERT INTO TrialSession (uni_id, game_id, title, status, created_by)
     VALUES ($1, $2, 'Test Trial Session', 'open', $3)
     RETURNING trial_session_id`,
    [uniId, gameId, userId]
  );
  trialSessionId = trial.rows[0].trial_session_id;
});

afterAll(async () => {
  if (trialSessionId) {
    await ctx.pool.query('DELETE FROM TrialSignup WHERE trial_session_id = $1', [trialSessionId]);
    await ctx.pool.query('DELETE FROM TrialSession WHERE trial_session_id = $1', [trialSessionId]);
  }
  await ctx.pool.end();
});

describe('GET /api/trials/games/:game_id/characters', () => {
  it('returns characters for a game', async () => {
    const res = await request(ctx.app).get(`/api/trials/games/${gameId}/characters`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.characters)).toBe(true);
  });

  it('returns empty array for unknown game_id', async () => {
    const res = await request(ctx.app).get('/api/trials/games/99999/characters');
    expect(res.status).toBe(200);
    expect(res.body.characters).toHaveLength(0);
  });
});

describe('GET /api/trials/games/:game_id/ranks', () => {
  it('returns ranks for a game', async () => {
    const res = await request(ctx.app).get(`/api/trials/games/${gameId}/ranks`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.ranks)).toBe(true);
  });

  it('returns empty array for unknown game_id', async () => {
    const res = await request(ctx.app).get('/api/trials/games/99999/ranks');
    expect(res.status).toBe(200);
    expect(res.body.ranks).toHaveLength(0);
  });
});

describe('GET /api/trials/public/:url_slug/:game_name', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).get(`/api/trials/public/${urlSlug}/${gameName}`);
    expect(res.status).toBe(401);
  });

  it('returns 404 for unknown university slug', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/trials/public/not-a-real-uni/valorant');
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('returns 404 for unknown game name', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/trials/public/${urlSlug}/not-a-real-game`);
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('returns active trial info when authenticated', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/trials/public/${urlSlug}/${gameName}`);
    expect(res.status).toBe(200);
    expect(res.body.trial).toBeDefined();
    expect(res.body.trial.trial_session_id).toBe(trialSessionId);
    await authed.pool.end();
  });
});

describe('POST /api/trials/public/:url_slug/:game_name/signup', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .send({});
    expect(res.status).toBe(401);
  });

  it('returns 404 for unknown university slug', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post('/api/trials/public/not-a-real-uni/valorant/signup')
      .send({});
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('returns 404 for unknown game name', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/not-a-real-game/signup`)
      .send({});
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('signs up for a trial successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .send({ custom_responses: {} });
    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('returns 409 when already signed up', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .send({ custom_responses: {} });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already signed up/i);
    await authed.pool.end();
  });
});
