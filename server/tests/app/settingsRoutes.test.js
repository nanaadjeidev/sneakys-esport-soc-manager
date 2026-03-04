import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

let ctx;
let userId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('settings routes', () => {
  it('rejects unauthenticated GET', async () => {
    const res = await request(ctx.app).get('/api/settings');
    expect(res.status).toBe(401);
  });

  it('returns settings when authenticated', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/settings');
    expect(res.status).toBe(200);
    expect(res.body.user_id).toBeDefined();
    await authed.pool.end();
  });

  it('rejects invalid email in personal-email', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/settings/personal-email')
      .send({ personal_email: 'not-an-email' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('updates personal email successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/settings/personal-email')
      .send({ personal_email: 'test@example.com' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('clears personal email when empty', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/settings/personal-email')
      .send({ personal_email: '' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('rejects notifications update without preferences object', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/settings/notifications')
      .send({ notification_preferences: null });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('updates notification preferences successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/settings/notifications')
      .send({ notification_preferences: { team_invites: false, match_results: true } });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('rejects privacy update with non-boolean', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/settings/privacy')
      .send({ hide_from_member_list: 'yes' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('updates privacy settings successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/settings/privacy')
      .send({ hide_from_member_list: true });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('rejects university-email with unknown domain', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/settings/university-email')
      .send({ university_email: 'user@notauni.invalid' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('rejects active-university switch with non-number', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/settings/active-university')
      .send({ active_uni_id: 'abc' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });
});
