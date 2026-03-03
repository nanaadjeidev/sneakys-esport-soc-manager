import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

const ctx = await createTestApp();
const app = ctx.app;

afterAll(async () => {
  await ctx.pool.end();
});

describe('basic routes', () => {
  it('health check', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('trials init returns players', async () => {
    const res = await request(app).get('/api/trials/init?game=valorant');
    expect(res.status).toBe(200);
    expect(res.body.availablePlayers).toBeDefined();
  });

  it('characters unknown game returns 404', async () => {
    const res = await request(app).get('/api/characters/unknown');
    expect(res.status).toBe(404);
  });

  it('games list returns seeded games', async () => {
    const res = await request(app).get('/api/games');
    expect(res.status).toBe(200);
    expect(res.body.games.length).toBeGreaterThan(0);
  });

  it('universities list returns seeded university', async () => {
    const res = await request(app).get('/api/universities');
    expect(res.status).toBe(200);
    expect(res.body.universities.length).toBeGreaterThan(0);
  });
});
