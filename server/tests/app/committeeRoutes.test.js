import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

let ctx;
let userId;
let uniId;
let roleId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query('SELECT user_id, uni_id FROM \"User\" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
  uniId = user.rows[0]?.uni_id;
  const role = await ctx.pool.query('SELECT role_id FROM CommitteeRole WHERE uni_id = $1 ORDER BY role_order ASC LIMIT 1', [uniId]);
  roleId = role.rows[0]?.role_id;
  if (roleId) {
    await ctx.pool.query(
      'INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE) ON CONFLICT DO NOTHING',
      [userId, roleId]
    );
  }
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('committee routes', () => {
  it('rejects unauthenticated', async () => {
    const res = await request(ctx.app).get(`/api/committee/${uniId}/members`);
    expect(res.status).toBe(401);
  });

  it('returns committee members when authed', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/members`);
    expect(res.status).toBe(200);
    expect(res.body.members).toBeDefined();
    await authed.pool.end();
  });

  it('returns all members when authed', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/all-members`);
    expect(res.status).toBe(200);
    expect(res.body.users).toBeDefined();
    await authed.pool.end();
  });
});
