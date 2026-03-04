import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

let ctx;
let userId;

beforeAll(async () => {
  ctx = await createTestApp();
  const result = await ctx.pool.query('SELECT user_id, username FROM \"User\" WHERE username = $1', ['sneaky']);
  userId = result.rows[0]?.user_id;
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('user routes', () => {
  it('returns public profile', async () => {
    const res = await request(ctx.app).get('/api/users/sneaky');
    expect(res.status).toBe(200);
    expect(res.body.profile).toBeDefined();
  });

  it('returns current user when authenticated', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/users/me');
    expect(res.status).toBe(200);
    expect(res.body.user).toBeDefined();
    await authed.pool.end();
  });
});
