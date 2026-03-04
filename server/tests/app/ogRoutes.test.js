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
