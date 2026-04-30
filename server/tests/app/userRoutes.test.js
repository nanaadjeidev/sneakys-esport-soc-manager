import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

let ctx;
let userId;
let nonPremiumUserId;
let gameId;

beforeAll(async () => {
  ctx = await createTestApp();
  const result = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  userId = result.rows[0]?.user_id;

  const p1 = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['player1']);
  nonPremiumUserId = p1.rows[0]?.user_id;

  const game = await ctx.pool.query('SELECT game_id FROM Game LIMIT 1');
  gameId = game.rows[0]?.game_id;

  // Make sneaky premium for premium-gated tests
  await ctx.pool.query('UPDATE "User" SET is_premium = TRUE WHERE user_id = $1', [userId]);
  // Ensure player1 is not premium
  await ctx.pool.query('UPDATE "User" SET is_premium = FALSE WHERE user_id = $1', [nonPremiumUserId]);
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('GET /api/users/:username', () => {
  it('returns public profile', async () => {
    const res = await request(ctx.app).get('/api/users/sneaky');
    expect(res.status).toBe(200);
    expect(res.body.profile).toBeDefined();
  });

  it('returns 404 for unknown username', async () => {
    const res = await request(ctx.app).get('/api/users/no_such_user_xyz');
    expect(res.status).toBe(404);
  });
});

describe('GET /api/users/me', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).get('/api/users/me');
    expect(res.status).toBe(401);
  });

  it('returns current user when authenticated', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/users/me');
    expect(res.status).toBe(200);
    expect(res.body.user).toBeDefined();
    await authed.pool.end();
  });
});

describe('GET /api/users/me/profile-private', () => {
  it('returns 401 when unauthenticated', async () => {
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
});

describe('PUT /api/users/me/profile', () => {
  it('returns 401 when unauthenticated', async () => {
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
    const authed = await createTestApp({ testSessionUserId: nonPremiumUserId });
    const res = await request(authed.app)
      .put('/api/users/me/profile')
      .send({ bio: 'x'.repeat(501) });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('accepts bio up to 750 chars for premium user', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/profile')
      .send({ bio: 'x'.repeat(600) });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  // Full field coverage — ensures every field in UpdateProfileBody can be
  // sent through the endpoint without crashing validation or the handler.
  it('accepts all profile fields at once with valid values', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/profile')
      .send({
        display_name: 'Sneaky',
        bio: 'A short bio',
        social_links: { twitter: 'https://twitter.com/sneaky', discord: 'https://discord.gg/test' },
        real_name: 'John Doe',
        show_real_name: true,
        graduation_year: 2025,
        course: 'Computer Science',
        banner_color: '#ff6600',
        preferred_playstyle: 'competitive',
        pronouns: 'he/him',
      });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('accepts all nullable fields set to null', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/profile')
      .send({
        bio: null,
        real_name: null,
        graduation_year: null,
        course: null,
        banner_color: null,
        preferred_playstyle: null,
        pronouns: null,
      });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('accepts graduation_year as a coerced number string', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/profile')
      .send({ graduation_year: '2024' });
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('rejects graduation_year out of range', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/profile')
      .send({ graduation_year: 1980 });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('rejects invalid preferred_playstyle enum value', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/profile')
      .send({ preferred_playstyle: 'tryhard' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('accepts each valid preferred_playstyle value', async () => {
    for (const value of ['competitive', 'casual', 'social', 'for-fun']) {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put('/api/users/me/profile')
        .send({ preferred_playstyle: value });
      expect(res.status).toBe(200);
      await authed.pool.end();
    }
  });

  it('accepts show_real_name as false', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/profile')
      .send({ show_real_name: false });
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('rejects display_name over 100 chars', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/profile')
      .send({ display_name: 'a'.repeat(101) });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  // Regression: z.record(z.string().nullable()) (Zod v4 single-arg form) crashed
  // the JIT compiler at runtime with "Cannot read properties of undefined (reading '_zod')".
  // These tests ensure social_links payloads with null values are accepted without throwing.
  it('accepts social_links with string values', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/profile')
      .send({ social_links: { twitter: 'https://twitter.com/sneaky', discord: 'https://discord.gg/test' } });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('accepts social_links with null values (clears a link)', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/profile')
      .send({ social_links: { twitter: null, discord: 'https://discord.gg/test' } });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('accepts social_links with all fields nulled', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/profile')
      .send({ social_links: { twitter: null, discord: null, twitch: null } });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });
});

describe('PUT /api/users/me/game-profile', () => {
  it('upserts game profile', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/game-profile')
      .send({ game_id: gameId, rank_label: 'Gold', role_label: 'Duelist' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });
});

describe('DELETE /api/users/me/game-profile/:game_id', () => {
  it('deletes game profile', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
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

describe('PUT /api/users/me/accent-color', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .put('/api/users/me/accent-color')
      .send({ accent_color: '#ff6600' });
    expect(res.status).toBe(401);
  });

  it('returns 400 for invalid hex color', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/accent-color')
      .send({ accent_color: 'notacolor' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('returns 400 for missing accent_color', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/accent-color')
      .send({});
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('returns 403 when not premium', async () => {
    const authed = await createTestApp({ testSessionUserId: nonPremiumUserId });
    const res = await request(authed.app)
      .put('/api/users/me/accent-color')
      .send({ accent_color: '#ff6600' });
    expect(res.status).toBe(403);
    expect(res.body.premium_required).toBe(true);
    await authed.pool.end();
  });

  it('sets accent color when premium', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/accent-color')
      .send({ accent_color: '#ff6600' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.accent_color).toBe('#ff6600');
    await authed.pool.end();
  });
});

describe('PUT /api/users/me/spotlight', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .put('/api/users/me/spotlight')
      .send({ game_id: gameId });
    expect(res.status).toBe(401);
  });

  it('returns 403 when not premium', async () => {
    const authed = await createTestApp({ testSessionUserId: nonPremiumUserId });
    const res = await request(authed.app)
      .put('/api/users/me/spotlight')
      .send({ game_id: gameId });
    expect(res.status).toBe(403);
    expect(res.body.premium_required).toBe(true);
    await authed.pool.end();
  });

  it('returns 400 for invalid game_id', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/spotlight')
      .send({ game_id: 99999 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid game/i);
    await authed.pool.end();
  });

  it('sets spotlight when premium', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/spotlight')
      .send({ game_id: gameId, headline: 'Top ranked player' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('clears spotlight when game_id is null', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/users/me/spotlight')
      .send({ game_id: null });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });
});
