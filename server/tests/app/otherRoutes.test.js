import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

let ctx;
let valorantId;
let teamId;
let userId;

beforeAll(async () => {
  ctx = await createTestApp();
  const game = await ctx.pool.query('SELECT game_id FROM Game WHERE game_name = $1', ['Valorant']);
  valorantId = game.rows[0]?.game_id;
  const team = await ctx.pool.query('SELECT team_id FROM Team LIMIT 1');
  teamId = team.rows[0]?.team_id;
  const user = await ctx.pool.query('SELECT user_id FROM \"User\" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('misc public routes', () => {
  it('returns team public page', async () => {
    const res = await request(ctx.app).get(`/api/teams/${teamId}`);
    expect(res.status).toBe(200);
    expect(res.body.team).toBeDefined();
  });

  it('returns stats', async () => {
    const res = await request(ctx.app).get('/api/stats');
    expect(res.status).toBe(200);
    expect(res.body).toBeDefined();
  });
});

describe('trials public routes', () => {
  it('returns characters for a game', async () => {
    const res = await request(ctx.app).get(`/api/trials/games/${valorantId}/characters`);
    expect(res.status).toBe(200);
    expect(res.body.characters).toBeDefined();
  });

  it('returns ranks for a game', async () => {
    const res = await request(ctx.app).get(`/api/trials/games/${valorantId}/ranks`);
    expect(res.status).toBe(200);
    expect(res.body.ranks).toBeDefined();
  });

  it('requires auth for public trial details', async () => {
    const res = await request(ctx.app).get('/api/trials/public/university-of-portsmouth/valorant');
    expect(res.status).toBe(401);
  });

  it('returns no active trial when authed', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/trials/public/university-of-portsmouth/valorant');
    expect([200, 404, 400]).toContain(res.status);
    await authed.pool.end();
  });
});
