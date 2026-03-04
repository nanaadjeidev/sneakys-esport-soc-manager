import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

let ctx;
let userId;
let gameId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
  const game = await ctx.pool.query('SELECT game_id FROM game WHERE game_name = $1', ['Valorant']);
  gameId = game.rows[0]?.game_id;
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('scrims routes', () => {
  it('returns scrim board', async () => {
    const res = await request(ctx.app).get('/api/scrims/board');
    expect(res.status).toBe(200);
    expect(res.body.requests).toBeDefined();
  });

  it('returns scrim universities', async () => {
    const res = await request(ctx.app).get(`/api/scrims/universities?game_id=${gameId}`);
    expect(res.status).toBe(200);
  });

  it('returns scrim teams', async () => {
    const res = await request(ctx.app).get(`/api/scrims/teams?game_id=${gameId}`);
    expect(res.status).toBe(200);
  });

  it('rejects my-matches when unauthenticated', async () => {
    const res = await request(ctx.app).get('/api/scrims/my-matches');
    expect(res.status).toBe(401);
  });

  it('returns my-matches when authenticated', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/scrims/my-matches');
    expect(res.status).toBe(200);
    await authed.pool.end();
  });
});
