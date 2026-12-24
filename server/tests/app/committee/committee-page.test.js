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

  const role = await ctx.pool.query('SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = TRUE LIMIT 1', [uniId]);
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
    const protectedRoutes = [
      ['GET', `/api/committee/UNI_ID/page/config`],
      ['PUT', `/api/committee/UNI_ID/page/config`],
      ['GET', `/api/committee/UNI_ID/page/sections`],
      ['PUT', `/api/committee/UNI_ID/page/sections`],
      ['GET', `/api/committee/UNI_ID/page/achievements`],
      ['POST', `/api/committee/UNI_ID/page/achievements`, [401, 403]],
      ['PUT', `/api/committee/UNI_ID/page/achievements/1`, [401, 403]],
      ['DELETE', `/api/committee/UNI_ID/page/achievements/1`, [401, 403]],
      ['POST', `/api/committee/UNI_ID/page/achievements/import-nse`, [401, 403]],
      ['POST', `/api/committee/UNI_ID/page/achievements/bulk`, [401, 403]],
      ['POST', `/api/committee/UNI_ID/page/achievements/bulk-delete`, [401, 403]],
      ['GET', `/api/committee/UNI_ID/page/articles`],
      ['POST', `/api/committee/UNI_ID/page/articles`, [401, 403]],
      ['GET', `/api/committee/UNI_ID/page/articles/1`],
      ['PUT', `/api/committee/UNI_ID/page/articles/1`],
      ['PATCH', `/api/committee/UNI_ID/page/articles/1/publish`],
      ['DELETE', `/api/committee/UNI_ID/page/articles/1`],
      ['POST', `/api/committee/UNI_ID/page/upload-image`, [400, 401]],
      ['GET', `/api/committee/UNI_ID/page/contact`],
      ['PUT', `/api/committee/UNI_ID/page/contact`],
      ['GET', `/api/committee/UNI_ID/page/walkthrough-status`],
      ['POST', `/api/committee/UNI_ID/page/walkthrough-complete`],
    ];

    it.each(protectedRoutes)('%s %s → 401 unauthenticated', async (method, route, expected = 401) => {
      const res = await request(ctx.app)[method.toLowerCase()](route.replace('UNI_ID', uniId));
      expect([expected].flat()).toContain(res.status);
    });
  });

  describe('Page Config', () => {
    it('GET /page/config returns config', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/page/config`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('config');
      await authed.pool.end();
    });

    it('PUT /page/config updates config', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/page/config`)
        .send({ hero_title: 'Updated Title', hero_subtitle: 'Updated Subtitle' });
      expect(res.status).toBe(200);
      expect(res.body.config.hero_title).toBe('Updated Title');
      await authed.pool.end();
    });
  });

  describe('Sections', () => {
    it('GET /page/sections returns sections', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/page/sections`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.sections)).toBe(true);
      await authed.pool.end();
    });

    it('PUT /page/sections updates sections', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/page/sections`)
        .send({
          sections: [
            { section_type: 'hero', is_visible: true, config: {} },
            { section_type: 'rich_text', is_visible: true, config: {} }
          ]
        });
      expect(res.status).toBe(200);
      expect(res.body.sections.length).toBe(2);
      await authed.pool.end();
    });
  });

  describe('Achievements', () => {
    let achievementId;
    it('POST /page/achievements creates achievement', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/page/achievements`)
        .send({ competition: 'NSE', placement: '1st', season: 'Winter 2023' });
      expect(res.status).toBe(201);
      achievementId = res.body.achievement.achievement_id;
      await authed.pool.end();
    });

    it('PUT /page/achievements/:id updates achievement', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/page/achievements/${achievementId}`)
        .send({ competition: 'NSE', placement: '2nd', season: 'Winter 2023' });
      expect(res.status).toBe(200);
      expect(res.body.achievement.placement).toBe('2nd');
      await authed.pool.end();
    });

    it('POST /page/achievements/bulk-delete deletes achievements', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/page/achievements/bulk-delete`)
        .send({ ids: [achievementId] });
      expect(res.status).toBe(200);
      expect(res.body.deleted).toBe(1);
      await authed.pool.end();
    });
  });

  describe('Articles', () => {
    let articleId;
    it('POST /page/articles creates article', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/page/articles`)
        .send({ title: 'New Article', content: 'Content here', is_published: false });
      expect(res.status).toBe(201);
      articleId = res.body.article.article_id;
      await authed.pool.end();
    });

    it('GET /page/articles/:id returns article', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/page/articles/${articleId}`);
      expect(res.status).toBe(200);
      expect(res.body.article.title).toBe('New Article');
      await authed.pool.end();
    });

    it('PATCH /page/articles/:id/publish publishes article', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .patch(`/api/committee/${uniId}/page/articles/${articleId}/publish`)
        .send({ is_published: true });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });

    it('DELETE /page/articles/:id deletes article', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).delete(`/api/committee/${uniId}/page/articles/${articleId}`);
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });

  describe('Contact Info', () => {
    it('GET /page/contact returns contact info', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/page/contact`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('contact_info');
      await authed.pool.end();
    });

    it('PUT /page/contact updates contact info', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/page/contact`)
        .send({ email: 'new@test.com', discord_username: 'test#1234' });
      expect(res.status).toBe(200);
      expect(res.body.contact_info.email).toBe('new@test.com');
      await authed.pool.end();
    });
  });

  describe('Walkthrough', () => {
    it('GET /page/walkthrough-status returns status', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/page/walkthrough-status`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('completed');
      await authed.pool.end();
    });

    it('POST /page/walkthrough-complete marks as complete', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).post(`/api/committee/${uniId}/page/walkthrough-complete`);
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });
});
