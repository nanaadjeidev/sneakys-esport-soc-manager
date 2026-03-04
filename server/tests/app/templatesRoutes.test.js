import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

let ctx, userId, otherUserId, gameId, templateId, otherTemplateId;

beforeAll(async () => {
  ctx = await createTestApp();

  const user = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;

  const other = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['player1']);
  otherUserId = other.rows[0]?.user_id;

  const game = await ctx.pool.query('SELECT game_id FROM Game WHERE game_name = $1', ['Valorant']);
  gameId = game.rows[0]?.game_id;

  // Insert a template owned by sneaky
  const t = await ctx.pool.query(
    `INSERT INTO TrialTemplate (template_name, game_id, created_by, custom_fields, custom_role_config, settings)
     VALUES ('Test Template', $1, $2, '[]', '{}', '{"version":1}')
     RETURNING template_id`,
    [gameId, userId]
  );
  templateId = t.rows[0].template_id;

  // Insert a template owned by another user (for ownership tests)
  const t2 = await ctx.pool.query(
    `INSERT INTO TrialTemplate (template_name, game_id, created_by, custom_fields, custom_role_config, settings)
     VALUES ('Other Template', $1, $2, '[]', '{}', '{"version":1}')
     RETURNING template_id`,
    [gameId, otherUserId]
  );
  otherTemplateId = t2.rows[0].template_id;
});

afterAll(async () => {
  await ctx.pool.query('DELETE FROM TrialTemplate WHERE template_name IN ($1, $2)', [
    'Test Template', 'Other Template'
  ]);
  await ctx.pool.end();
});

describe('GET /api/templates/games', () => {
  it('lists games', async () => {
    const res = await request(ctx.app).get('/api/templates/games');
    expect(res.status).toBe(200);
    expect(res.body.games).toBeDefined();
  });
});

describe('GET /api/templates/official', () => {
  it('lists official templates', async () => {
    const res = await request(ctx.app).get('/api/templates/official');
    expect(res.status).toBe(200);
    expect(res.body.templates).toBeDefined();
  });

  it('filters by game_id', async () => {
    const res = await request(ctx.app).get(`/api/templates/official?game_id=${gameId}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.templates)).toBe(true);
  });
});

describe('GET /api/templates', () => {
  it('lists templates (default sort: popular)', async () => {
    const res = await request(ctx.app).get('/api/templates');
    expect(res.status).toBe(200);
    expect(res.body.templates).toBeDefined();
    expect(res.body.pagination).toBeDefined();
  });

  it('sorts by recent', async () => {
    const res = await request(ctx.app).get('/api/templates?sort=recent');
    expect(res.status).toBe(200);
  });

  it('sorts by most_used', async () => {
    const res = await request(ctx.app).get('/api/templates?sort=most_used');
    expect(res.status).toBe(200);
  });

  it('filters by game_id', async () => {
    const res = await request(ctx.app).get(`/api/templates?game_id=${gameId}`);
    expect(res.status).toBe(200);
  });

  it('filters by search term', async () => {
    const res = await request(ctx.app).get('/api/templates?search=test');
    expect(res.status).toBe(200);
  });

  it('filters by featured_only', async () => {
    const res = await request(ctx.app).get('/api/templates?featured_only=true');
    expect(res.status).toBe(200);
  });
});

describe('GET /api/templates/:id', () => {
  it('returns 404 for a non-existent template', async () => {
    const res = await request(ctx.app).get('/api/templates/99999');
    expect(res.status).toBe(404);
  });

  it('returns template details', async () => {
    const res = await request(ctx.app).get(`/api/templates/${templateId}`);
    expect(res.status).toBe(200);
    expect(res.body.template.template_id).toBe(templateId);
  });
});

describe('GET /api/templates/games/:game_id/character-roles', () => {
  it('returns character role mappings', async () => {
    const res = await request(ctx.app).get(`/api/templates/games/${gameId}/character-roles`);
    expect(res.status).toBe(200);
    expect(res.body.roles).toBeDefined();
  });
});

describe('POST /api/templates', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).post('/api/templates').send({ template_name: 'New', game_id: gameId });
    expect(res.status).toBe(401);
  });

  it('returns 400 when template_name is missing', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).post('/api/templates').send({ game_id: gameId });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('returns 400 when game_id is missing', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).post('/api/templates').send({ template_name: 'Valid Name' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/game is required/i);
    await authed.pool.end();
  });

  it('returns 400 for an invalid game_id', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).post('/api/templates').send({ template_name: 'Valid Name', game_id: 99999 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid game/i);
    await authed.pool.end();
  });

  it('creates a template successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).post('/api/templates').send({
      template_name: 'Created By Test',
      game_id: gameId,
    });
    expect(res.status).toBe(201);
    expect(res.body.template_id).toBeDefined();
    // Clean up
    await ctx.pool.query('DELETE FROM TrialTemplate WHERE template_id = $1', [res.body.template_id]);
    await authed.pool.end();
  });
});

describe('PUT /api/templates/:id', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).put(`/api/templates/${templateId}`).send({ template_name: 'Updated' });
    expect(res.status).toBe(401);
  });

  it('returns 403 when not the template owner', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put(`/api/templates/${otherTemplateId}`)
      .send({ template_name: 'Should Fail' });
    expect(res.status).toBe(403);
    await authed.pool.end();
  });

  it('returns 400 when no fields are provided', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).put(`/api/templates/${templateId}`).send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/no fields/i);
    await authed.pool.end();
  });

  it('updates template successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put(`/api/templates/${templateId}`)
      .send({ template_description: 'Updated description' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });
});

describe('DELETE /api/templates/:id', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).delete(`/api/templates/${templateId}`);
    expect(res.status).toBe(401);
  });

  it('returns 403 when not the template owner', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).delete(`/api/templates/${otherTemplateId}`);
    expect(res.status).toBe(403);
    await authed.pool.end();
  });

  it('deletes template successfully', async () => {
    // Create a fresh template to delete
    const t = await ctx.pool.query(
      `INSERT INTO TrialTemplate (template_name, game_id, created_by, custom_fields, custom_role_config, settings)
       VALUES ('To Delete', $1, $2, '[]', '{}', '{"version":1}')
       RETURNING template_id`,
      [gameId, userId]
    );
    const deleteId = t.rows[0].template_id;

    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).delete(`/api/templates/${deleteId}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });
});

describe('POST /api/templates/:id/favourite', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).post(`/api/templates/${templateId}/favourite`);
    expect(res.status).toBe(401);
  });

  it('returns 404 for non-existent template', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).post('/api/templates/99999/favourite');
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('adds a favourite', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).post(`/api/templates/${templateId}/favourite`);
    expect(res.status).toBe(200);
    expect(res.body.favourited).toBe(true);
    await authed.pool.end();
  });

  it('removes favourite when toggled again', async () => {
    // favourite already set from previous test
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).post(`/api/templates/${templateId}/favourite`);
    expect(res.status).toBe(200);
    expect(res.body.favourited).toBe(false);
    await authed.pool.end();
  });
});

describe('POST /api/templates/:id/report', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).post(`/api/templates/${templateId}/report`).send({ reason: 'spam' });
    expect(res.status).toBe(401);
  });

  it('returns 400 for an invalid reason', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/templates/${templateId}/report`)
      .send({ reason: 'not-a-valid-reason' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('returns 404 for non-existent template', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post('/api/templates/99999/report')
      .send({ reason: 'spam' });
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('submits a report successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: otherUserId });
    const res = await request(authed.app)
      .post(`/api/templates/${templateId}/report`)
      .send({ reason: 'spam', description: 'Test report' });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('returns 409 when reporting the same template twice', async () => {
    const authed = await createTestApp({ testSessionUserId: otherUserId });
    const res = await request(authed.app)
      .post(`/api/templates/${templateId}/report`)
      .send({ reason: 'spam' });
    expect(res.status).toBe(409);
    await authed.pool.end();
  });
});
