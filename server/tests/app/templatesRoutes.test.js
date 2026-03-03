import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

const ctx = await createTestApp();
const app = ctx.app;

afterAll(async () => {
  await ctx.pool.end();
});

describe('templates routes', () => {
  it('lists games', async () => {
    const res = await request(app).get('/api/templates/games');
    expect(res.status).toBe(200);
    expect(res.body.games).toBeDefined();
  });

  it('lists official templates', async () => {
    const res = await request(app).get('/api/templates/official');
    expect(res.status).toBe(200);
    expect(res.body.templates).toBeDefined();
  });

  it('lists templates', async () => {
    const res = await request(app).get('/api/templates');
    expect(res.status).toBe(200);
    expect(res.body.templates).toBeDefined();
  });

  it('returns character role mappings for game', async () => {
    const game = await ctx.pool.query('SELECT game_id FROM Game WHERE game_name = $1', ['Valorant']);
    const gameId = game.rows[0]?.game_id;
    const res = await request(app).get(`/api/templates/games/${gameId}/character-roles`);
    expect(res.status).toBe(200);
    expect(res.body.mappings).toBeDefined();
  });
});
