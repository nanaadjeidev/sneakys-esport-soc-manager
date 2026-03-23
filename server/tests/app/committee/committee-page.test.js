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

  describe('Contact info', () => {
    it('GET /page/contact → 401 unauthenticated', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/page/contact`);
      expect(res.status).toBe(401);
    });

    it('PUT /page/contact → 401 unauthenticated', async () => {
      const res = await request(ctx.app)
        .put(`/api/committee/${uniId}/page/contact`)
        .send({ email: 'test@example.com' });
      expect(res.status).toBe(401);
    });

    it('GET /page/contact returns contact_info object (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/page/contact`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('contact_info');
      await authed.pool.end();
    });

    it('PUT /page/contact saves and returns updated contact_info', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const payload = {
        email: 'esoc@test.ac.uk',
        discord_username: 'president#0001',
        discord_invite: null,
        website: null,
        other: null,
      };
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/page/contact`)
        .send(payload);
      expect(res.status).toBe(200);
      expect(res.body.contact_info.email).toBe('esoc@test.ac.uk');
      expect(res.body.contact_info.discord_username).toBe('president#0001');
      await authed.pool.end();
    });

    it('PUT /page/contact persists data so subsequent GET returns it', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const email = `persist-${Date.now()}@test.ac.uk`;
      await request(authed.app)
        .put(`/api/committee/${uniId}/page/contact`)
        .send({ email });

      const get = await request(authed.app).get(`/api/committee/${uniId}/page/contact`);
      expect(get.body.contact_info.email).toBe(email);
      await authed.pool.end();
    });

    it('PUT /page/contact rejects field values that are too long with 400', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/page/contact`)
        .send({ email: 'x'.repeat(300) });
      expect(res.status).toBe(400);
      await authed.pool.end();
    });
  });
});
