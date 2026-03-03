import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

const ctx = await createTestApp();
const app = ctx.app;

afterAll(async () => {
  await ctx.pool.end();
});

describe('public university routes', () => {
  const slug = 'university-of-portsmouth';

  it('returns university profile', async () => {
    const res = await request(app).get(`/api/university/${slug}`);
    expect(res.status).toBe(200);
    expect(res.body.university).toBeDefined();
  });

  it('returns university teams', async () => {
    const res = await request(app).get(`/api/university/${slug}/teams`);
    expect(res.status).toBe(200);
    expect(res.body.teams).toBeDefined();
  });

  it('returns university events (possibly empty)', async () => {
    const res = await request(app).get(`/api/university/${slug}/events`);
    expect(res.status).toBe(200);
    expect(res.body.events).toBeDefined();
  });

  it('returns university articles (possibly empty)', async () => {
    const res = await request(app).get(`/api/university/${slug}/articles`);
    expect(res.status).toBe(200);
    expect(res.body.articles).toBeDefined();
  });
});
