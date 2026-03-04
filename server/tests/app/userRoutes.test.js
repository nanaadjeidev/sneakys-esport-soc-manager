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

  it('rejects /me/profile-private when unauthenticated', async () => {
    const res = await request(ctx.app).get('/api/users/me/profile-private');
    expect(res.status).toBe(401);
  });

  it('returns private profile fields when authenticated', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/users/me/profile-private');
    expect(res.status).toBe(200);
    expect('graduation_year' in res.body).toBe(true);
    await authed.pool.end();
  });

  it('rejects profile update when unauthenticated', async () => {
    const res = await request(ctx.app).put('/api/users/me/profile').send({ display_name: 'Test' });
    expect(res.status).toBe(401);
  });

  it('updates display name', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/profile')
      .send({ display_name: 'Sneaky Updated' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('rejects bio over 500 chars for non-premium user', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/profile')
      .send({ bio: 'x'.repeat(501) });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('upserts game profile', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const game = await authed.pool.query('SELECT game_id FROM game LIMIT 1');
    const gameId = game.rows[0]?.game_id;
    const res = await request(authed.app)
      .put('/api/users/me/game-profile')
      .send({ game_id: gameId, rank_label: 'Gold', role_label: 'Duelist' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('deletes game profile', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const game = await authed.pool.query('SELECT game_id FROM game LIMIT 1');
    const gameId = game.rows[0]?.game_id;
    // Insert first
    await authed.pool.query(
      'INSERT INTO user_game_profile (user_id, game_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [userId, gameId]
    );
    const res = await request(authed.app).delete(`/api/users/me/game-profile/${gameId}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });
});
