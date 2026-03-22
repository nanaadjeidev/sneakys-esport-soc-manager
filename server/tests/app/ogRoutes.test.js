import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

const ctx = await createTestApp();
const app = ctx.app;
const teamResult = await ctx.pool.query('SELECT team_id FROM Team LIMIT 1');
const teamId = teamResult.rows[0]?.team_id || 1;

afterAll(async () => {
  await ctx.pool.end();
});

describe('OG preview routes', () => {
  const ua = { 'User-Agent': 'Discordbot/2.0' };

  it('returns OG HTML for university page', async () => {
    const res = await request(app).get('/university/university-of-portsmouth').set(ua);
    expect(res.status).toBe(200);
    expect(res.text).toContain('og:title');
  });

  it('returns OG HTML for user page', async () => {
    const res = await request(app).get('/user/sneaky').set(ua);
    expect(res.status).toBe(200);
    expect(res.text).toContain('og:title');
  });

  it('returns OG HTML for team page', async () => {
    const res = await request(app).get(`/team/${teamId}`).set(ua);
    expect(res.status).toBe(200);
    expect(res.text).toContain('og:title');
  });
});

describe('OG canonical tags', () => {
  const ua = { 'User-Agent': 'Discordbot/2.0' };

  it('university page OG includes rel="canonical"', async () => {
    const res = await request(app).get('/university/university-of-portsmouth').set(ua);
    expect(res.status).toBe(200);
    expect(res.text).toContain('rel="canonical"');
  });

  it('team page OG includes rel="canonical"', async () => {
    const res = await request(app).get(`/team/${teamId}`).set(ua);
    expect(res.status).toBe(200);
    expect(res.text).toContain('rel="canonical"');
  });

  it('user page OG includes rel="canonical"', async () => {
    const res = await request(app).get('/user/sneaky').set(ua);
    expect(res.status).toBe(200);
    expect(res.text).toContain('rel="canonical"');
  });
});

describe('OG article route', () => {
  const ua = { 'User-Agent': 'Discordbot/2.0' };

  it('returns non-500 for bot on article URL (route exists and handles the path)', async () => {
    // If no article exists in test DB, falls through to next() - not a 500.
    const res = await request(app)
      .get('/university/university-of-portsmouth/articles/test-article-slug')
      .set(ua);
    expect(res.status).not.toBe(500);
  });
});

describe('OG universities listing (dynamic count)', () => {
  const ua = { 'User-Agent': 'Discordbot/2.0' };

  it('universities page OG description contains a digit (dynamic count)', async () => {
    const res = await request(app).get('/universities').set(ua);
    expect(res.status).toBe(200);
    expect(res.text).toContain('og:description');
    expect(res.text).toMatch(/\d+ university/i);
  });
});
