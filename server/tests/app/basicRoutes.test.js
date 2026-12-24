import { describe, it, expect, afterAll, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';
import { validateProductionEnv } from '../../app.js';

const ctx = await createTestApp();
const app = ctx.app;

afterAll(async () => {
  await ctx.pool.end();
});

describe('validateProductionEnv', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('throws Error containing SESSION_SECRET when missing', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.SESSION_SECRET;
    process.env.CORS_ORIGINS = 'http://localhost';
    expect(() => validateProductionEnv()).toThrow('SESSION_SECRET');
  });

  it('throws Error containing CORS_ORIGINS when missing', () => {
    process.env.NODE_ENV = 'production';
    process.env.SESSION_SECRET = 'secret';
    delete process.env.CORS_ORIGINS;
    expect(() => validateProductionEnv()).toThrow('CORS_ORIGINS');
  });

  it('does not throw when both vars are set', () => {
    process.env.NODE_ENV = 'production';
    process.env.SESSION_SECRET = 'secret';
    process.env.CORS_ORIGINS = 'http://localhost';
    expect(() => validateProductionEnv()).not.toThrow();
  });

  it('does not throw in development even if vars are unset', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.SESSION_SECRET;
    delete process.env.CORS_ORIGINS;
    expect(() => validateProductionEnv()).not.toThrow();
  });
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
