import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let userId;
let uniId;
let presidentRoleId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query('SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']);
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

describe('committee-tasks', () => {
  describe('auth boundaries', () => {
    it('GET /tasks → 401 unauthenticated', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/tasks`);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /:uni_id/tasks', () => {
    it('returns tasks array (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/tasks`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.tasks)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('POST /:uni_id/tasks', () => {
    it('creates task → 201', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/tasks`)
        .send({
          title: 'Test Task',
          description: 'Task description',
          status: 'pending',
          priority: 'medium',
          due_date: new Date(Date.now() + 86400000).toISOString()
        });
      expect(res.status).toBe(201);
      expect(res.body.task_id).toBeDefined();
      await authed.pool.end();
    });

    it('rejects missing title → 400', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/tasks`)
        .send({ status: 'pending' });
      expect(res.status).toBe(400);
      await authed.pool.end();
    });
  });

  describe('PUT /:uni_id/tasks/:id', () => {
    it('updates task status → 200', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      
      // Create a task first
      const createRes = await request(authed.app)
        .post(`/api/committee/${uniId}/tasks`)
        .send({ title: 'Task to Update', status: 'pending' });
      const taskId = createRes.body.task_id;

      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/tasks/${taskId}`)
        .send({ status: 'completed' });
      
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });

  describe('DELETE /:uni_id/tasks/:id', () => {
    it('deletes task → 200', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      
      // Create a task first
      const createRes = await request(authed.app)
        .post(`/api/committee/${uniId}/tasks`)
        .send({ title: 'Task to Delete', status: 'pending' });
      const taskId = createRes.body.task_id;

      const res = await request(authed.app).delete(`/api/committee/${uniId}/tasks/${taskId}`);
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });
});
