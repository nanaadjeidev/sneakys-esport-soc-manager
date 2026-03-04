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

describe('notifications routes', () => {
  it('rejects unauthenticated access', async () => {
    const res = await request(ctx.app).get('/api/notifications');
    expect(res.status).toBe(401);
  });

  it('returns notifications for authed user', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/notifications');
    expect(res.status).toBe(200);
    expect(res.body.unread_count).toBeDefined();
    await authed.pool.end();
  });

  it('returns notification count', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/notifications/count');
    expect(res.status).toBe(200);
    expect(res.body.unread_count).toBeDefined();
    await authed.pool.end();
  });

  it('rejects mark-read when unauthenticated', async () => {
    const res = await request(ctx.app).post('/api/notifications/mark-read').send({});
    expect(res.status).toBe(401);
  });

  it('marks all notifications as read', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post('/api/notifications/mark-read')
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('marks specific notification ids as read', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post('/api/notifications/mark-read')
      .send({ notification_ids: [1, 2, 3] });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });
});
