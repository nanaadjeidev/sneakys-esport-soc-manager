import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

let ctx;
let userId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query('SELECT user_id FROM \"User\" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('dashboard route', () => {
  it('rejects unauthenticated', async () => {
    const res = await request(ctx.app).get('/api/dashboard');
    expect(res.status).toBe(401);
  });

  it('returns dashboard data when authed', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/dashboard');
    expect(res.status).toBe(200);
    await authed.pool.end();
  });
});

describe('settings route', () => {
  it('rejects unauthenticated', async () => {
    const res = await request(ctx.app).get('/api/settings');
    expect(res.status).toBe(401);
  });

  it('returns settings when authed', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/settings');
    expect(res.status).toBe(200);
    await authed.pool.end();
  });
});
