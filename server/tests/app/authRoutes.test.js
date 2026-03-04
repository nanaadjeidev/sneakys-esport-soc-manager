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

describe('auth routes', () => {
  it('rejects user info when unauthenticated', async () => {
    const res = await request(ctx.app).get('/api/auth/user');
    expect(res.status).toBe(401);
  });

  it('returns user info when authenticated', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/auth/user');
    expect(res.status).toBe(200);
    expect(res.body.user).toBeDefined();
    await authed.pool.end();
  });

  it('logout succeeds', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).post('/api/auth/logout');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });
});
