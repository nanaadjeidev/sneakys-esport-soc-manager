import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

let ctx;
let adminUserId;

beforeAll(async () => {
  ctx = await createTestApp();
  const result = await ctx.pool.query('SELECT user_id FROM \"User\" WHERE username = $1', ['sneaky']);
  adminUserId = result.rows[0]?.user_id;
  if (adminUserId) {
    await ctx.pool.query('UPDATE \"User\" SET is_platform_admin = TRUE WHERE user_id = $1', [adminUserId]);
  }
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('admin routes', () => {
  it('rejects without session', async () => {
    const res = await request(ctx.app).get('/api/admin/universities');
    expect(res.status).toBe(401);
  });

  it('lists universities for admin', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/universities');
    expect(res.status).toBe(200);
    expect(res.body.universities.length).toBeGreaterThan(0);
    await authed.pool.end();
  });

  it('lists users for admin', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/users');
    expect(res.status).toBe(200);
    expect(res.body.users.length).toBeGreaterThan(0);
    await authed.pool.end();
  });

  it('returns admin stats', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/stats');
    expect(res.status).toBe(200);
    await authed.pool.end();
  });
});
