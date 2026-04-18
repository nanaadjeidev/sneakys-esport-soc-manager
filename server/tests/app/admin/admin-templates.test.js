import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let adminUserId;

beforeAll(async () => {
  ctx = await createTestApp();
  const result = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  adminUserId = result.rows[0]?.user_id;
  if (adminUserId) {
    await ctx.pool.query('UPDATE "User" SET is_platform_admin = TRUE WHERE user_id = $1', [adminUserId]);
  }
});

afterAll(async () => {
  if (!ctx?.pool) return;
  await ctx.pool.end();
});

describe('Admin Templates', () => {
  it('GET /api/admin/templates - returns templates', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/templates');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.templates)).toBe(true);
    await authed.pool.end();
  });

  it('PUT /api/admin/templates/:id/flags - updates flags', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const templateRes = await authed.pool.query('SELECT template_id FROM TrialTemplate LIMIT 1');
    if (templateRes.rows.length > 0) {
      const templateId = templateRes.rows[0].template_id;
      const res = await request(authed.app)
        .put(`/api/admin/templates/${templateId}/flags`)
        .send({ is_featured: true });
      expect(res.status).toBe(200);
    }
    await authed.pool.end();
  });

  it('DELETE /api/admin/templates/:id - deletes template', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    // Create a dummy template to delete
    const gameRes = await authed.pool.query('SELECT game_id FROM Game LIMIT 1');
    const gameId = gameRes.rows[0].game_id;
    const insertRes = await authed.pool.query(
      'INSERT INTO TrialTemplate (template_name, game_id, created_by) VALUES ($1, $2, $3) RETURNING template_id',
      ['Test Template for Deletion', gameId, adminUserId]
    );
    const templateId = insertRes.rows[0].template_id;

    const res = await request(authed.app).delete(`/api/admin/templates/${templateId}`);
    expect(res.status).toBe(200);
    await authed.pool.end();
  });
});
