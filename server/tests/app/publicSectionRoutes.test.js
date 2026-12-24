/**
 * Tests for new public section endpoints:
 *   GET /api/university/:slug/games-showcase
 *   GET /api/university/:slug/match-results
 *   GET /api/university/twitch-live
 *   GET /api/university/youtube-live
 *   GET /api/university/oembed
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

// Bypass rate limiters
vi.mock('express-rate-limit', () => ({
  default: () => (req, res, next) => next(),
  rateLimit: () => (req, res, next) => next(),
}));

let ctx;
const slug = 'university-of-portsmouth';

beforeAll(async () => {
  ctx = await createTestApp();
});

afterAll(async () => {
  await ctx.pool.end();
});

// ─── Games Showcase ───────────────────────────────────────────────────────────
describe('GET /api/university/:slug/games-showcase', () => {
  it('returns 404 for unknown slug', async () => {
    const res = await request(ctx.app).get('/api/university/not-a-real-uni/games-showcase');
    expect(res.status).toBe(404);
  });

  it('returns games array for valid slug', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/games-showcase`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.games)).toBe(true);
    if (res.body.games.length > 0) {
      const g = res.body.games[0];
      expect(g).toHaveProperty('game_id');
      expect(g).toHaveProperty('game_name');
      expect(g).toHaveProperty('team_count');
      expect(typeof g.team_count).toBe('number');
    }
  });
});

// ─── Match Results ────────────────────────────────────────────────────────────
describe('GET /api/university/:slug/match-results', () => {
  it('returns 404 for unknown slug', async () => {
    const res = await request(ctx.app).get('/api/university/not-a-real-uni/match-results');
    expect(res.status).toBe(404);
  });

  it('returns results array for valid slug', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/match-results`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.results)).toBe(true);
  });

  it('respects limit parameter (max 50)', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/match-results?limit=5`);
    expect(res.status).toBe(200);
    expect(res.body.results.length).toBeLessThanOrEqual(5);
  });

  it('clamps limit to 50 when above max', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/match-results?limit=999`);
    expect(res.status).toBe(200);
    expect(res.body.results.length).toBeLessThanOrEqual(50);
  });

  it('each result has expected shape', async () => {
    const res = await request(ctx.app).get(`/api/university/${slug}/match-results`);
    expect(res.status).toBe(200);
    for (const r of res.body.results) {
      expect(r).toHaveProperty('match_id');
      expect(r).toHaveProperty('challenger_name');
      expect(r).toHaveProperty('challenged_name');
      expect(r).toHaveProperty('game_name');
    }
  });
});

// ─── Twitch Live ──────────────────────────────────────────────────────────────
describe('GET /api/university/twitch-live', () => {
  it('returns 400 when channel is missing', async () => {
    const res = await request(ctx.app).get('/api/university/twitch-live');
    expect(res.status).toBe(400);
  });

  it('returns is_live: false when Twitch is not configured', async () => {
    // TWITCH_CLIENT_ID is not set in test env
    const res = await request(ctx.app).get('/api/university/twitch-live?channel=testchannel');
    expect(res.status).toBe(200);
    expect(res.body.is_live).toBe(false);
  });

  it('sanitises channel parameter (strips special chars)', async () => {
    // Malicious input should not cause errors
    const res = await request(ctx.app).get('/api/university/twitch-live?channel=test%3Cscript%3E');
    expect(res.status).toBe(200);
    expect(res.body.is_live).toBe(false);
  });
});

// ─── YouTube Live ─────────────────────────────────────────────────────────────
describe('GET /api/university/youtube-live', () => {
  it('returns 400 when type is missing', async () => {
    const res = await request(ctx.app).get('/api/university/youtube-live?value=test');
    expect(res.status).toBe(400);
  });

  it('returns 400 for invalid type', async () => {
    const res = await request(ctx.app).get('/api/university/youtube-live?type=evil&value=test');
    expect(res.status).toBe(400);
  });

  it('returns 400 when value is missing', async () => {
    const res = await request(ctx.app).get('/api/university/youtube-live?type=handle');
    expect(res.status).toBe(400);
  });

  it('returns is_live: false when YouTube not configured', async () => {
    // YOUTUBE_API_KEY is not set in test env
    const res = await request(ctx.app).get('/api/university/youtube-live?type=handle&value=testchannel');
    expect(res.status).toBe(200);
    expect(res.body.is_live).toBe(false);
  });
});

// ─── oEmbed proxy ─────────────────────────────────────────────────────────────
describe('GET /api/university/oembed', () => {
  it('returns 400 when url is missing', async () => {
    const res = await request(ctx.app).get('/api/university/oembed');
    expect(res.status).toBe(400);
  });

  it('returns 400 for a URL not in the allowlist', async () => {
    const res = await request(ctx.app).get(
      '/api/university/oembed?url=' + encodeURIComponent('https://example.com/some-post')
    );
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/allowlist/i);
  });

  it('accepts twitter.com URLs (allowlist check)', async () => {
    // Will fail at fetch step (502) since we won't actually call Twitter in tests,
    // but it passes the URL allowlist validation and we see 502, not 400.
    // This confirms the allowlist check works correctly.
    const twitterUrl = 'https://twitter.com/twitter/status/1';
    // We mock the global fetch to simulate a provider error
    const origFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({ ok: false });
    const res = await request(ctx.app).get('/api/university/oembed?url=' + encodeURIComponent(twitterUrl));
    global.fetch = origFetch;
    expect(res.status).toBe(502);
  });

  it('accepts x.com URLs (allowlist check)', async () => {
    const xUrl = 'https://x.com/twitter/status/1';
    const origFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({ ok: false });
    const res = await request(ctx.app).get('/api/university/oembed?url=' + encodeURIComponent(xUrl));
    global.fetch = origFetch;
    expect(res.status).toBe(502);
  });

  it('accepts tiktok.com URLs (allowlist check)', async () => {
    const tiktokUrl = 'https://www.tiktok.com/@user/video/123456789';
    const origFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({ ok: false });
    const res = await request(ctx.app).get('/api/university/oembed?url=' + encodeURIComponent(tiktokUrl));
    global.fetch = origFetch;
    expect(res.status).toBe(502);
  });

  it('only returns safe fields from oEmbed response', async () => {
    const twitterUrl = 'https://twitter.com/twitter/status/1';
    const origFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        html: '<blockquote>tweet</blockquote>',
        author_name: 'Test Author',
        provider_name: 'Twitter',
        // Potentially unsafe fields that should NOT be forwarded
        url: 'https://twitter.com/secret',
        version: '1.0',
        cache_age: '3153600000',
      }),
    });
    const res = await request(ctx.app).get('/api/university/oembed?url=' + encodeURIComponent(twitterUrl));
    global.fetch = origFetch;
    expect(res.status).toBe(200);
    expect(res.body.html).toBeDefined();
    expect(res.body.author_name).toBeDefined();
    expect(res.body.provider_name).toBeDefined();
    // These should not be in the response
    expect(res.body.url).toBeUndefined();
    expect(res.body.version).toBeUndefined();
    expect(res.body.cache_age).toBeUndefined();
  });
});
