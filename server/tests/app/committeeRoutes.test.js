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

  it('returns committee roles', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/roles`);
    expect(res.status).toBe(200);
    expect(res.body.roles).toBeDefined();
    await authed.pool.end();
  });

  it('returns my-permissions', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/my-permissions`);
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('returns my-roles', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/my-roles`);
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('returns committee tasks', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/tasks`);
    expect(res.status).toBe(200);
    expect(res.body.tasks).toBeDefined();
    await authed.pool.end();
  });

  it('returns committee teams', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/teams`);
    expect(res.status).toBe(200);
    expect(res.body.teams).toBeDefined();
    await authed.pool.end();
  });

  it('returns committee page config', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/page/config`);
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('returns committee page sections', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/page/sections`);
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('returns page achievements', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/page/achievements`);
    expect(res.status).toBe(200);
    expect(res.body.achievements).toBeDefined();
    await authed.pool.end();
  });

  it('returns page events', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/page/events`);
    expect(res.status).toBe(200);
    expect(res.body.events).toBeDefined();
    await authed.pool.end();
  });

  it('returns page articles', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/page/articles`);
    expect(res.status).toBe(200);
    expect(res.body.articles).toBeDefined();
    await authed.pool.end();
  });

  it('returns welfare tickets list', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/welfare-tickets`);
    // Welfare is premium-gated; accept 200 or 403
    expect([200, 403]).toContain(res.status);
    await authed.pool.end();
  });

  it('returns audit log', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/audit-log`);
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('returns trials list (or 403 if role has no permissions)', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/trials`);
    expect([200, 403]).toContain(res.status);
    await authed.pool.end();
  });

  it('returns team categories', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/committee/${uniId}/team-categories`);
    expect(res.status).toBe(200);
    await authed.pool.end();
  });
});
