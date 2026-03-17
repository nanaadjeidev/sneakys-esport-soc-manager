import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let userId;
let uniId;
let presidentRoleId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query('SELECT user_id, uni_id FROM \"User\" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
  uniId = user.rows[0]?.uni_id;

  const role = await ctx.pool.query('SELECT role_id FROM CommitteeRole WHERE is_president = TRUE LIMIT 1');
  presidentRoleId = role.rows[0]?.role_id;

  if (userId && presidentRoleId) {
    await ctx.pool.query('DELETE FROM usercommitteerole WHERE user_id = $1 AND role_id = $2', [userId, presidentRoleId]);
    await ctx.pool.query('INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE)', [userId, presidentRoleId]);
  }
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('committee-page', () => {
  describe('auth boundaries', () => {
    it('GET /page/config → 401 unauthenticated', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/page/config`);
      expect(res.status).toBe(401);
    });

    it('GET /page/sections → 401 unauthenticated', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/page/sections`);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /:uni_id/page/config', () => {
    it('returns page config object (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/page/config`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('config');
      await authed.pool.end();
    });
  });

  describe('PUT /:uni_id/page/config', () => {
    it('updates page config → 200', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/page/config`)
        .send({ hero_title: 'Updated Hero Title' });
      expect(res.status).toBe(200);
      expect(res.body.config.hero_title).toBe('Updated Hero Title');
      await authed.pool.end();
    });
  });

  describe('GET /:uni_id/page/sections', () => {
    it('returns sections array (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/page/sections`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.sections)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('PUT /:uni_id/page/sections', () => {
    it('updates sections → 200', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const sections = [
        { section_type: 'hero', is_visible: true, config: {} },
        { section_type: 'rich_text', is_visible: true, config: { content: 'test' } }
      ];
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/page/sections`)
        .send({ sections });
      expect(res.status).toBe(200);
      expect(res.body.sections.length).toBe(2);
      await authed.pool.end();
    });
  });

  describe('Achievements', () => {
    it('GET /page/achievements returns array', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/page/achievements`);
      expect(res.status).toBe(200);
      expect(res.body.achievements).toBeDefined();
      await authed.pool.end();
    });

    it('POST /page/achievements creates achievement', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/page/achievements`)
        .send({ competition: 'Test Comp', placement: '1st' });
      expect(res.status).toBe(201);
      await authed.pool.end();
    });
  });

  describe('Articles', () => {
    it('GET /page/articles returns array', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/page/articles`);
      expect(res.status).toBe(200);
      expect(res.body.articles).toBeDefined();
      await authed.pool.end();
    });

    it('POST /page/articles creates article', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/page/articles`)
        .send({ title: 'Test Article', content: 'Some content' });
      expect(res.status).toBe(201);
      await authed.pool.end();
    });
  });
});
