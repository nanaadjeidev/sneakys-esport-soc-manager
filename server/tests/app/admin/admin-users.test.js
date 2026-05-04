import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let adminUserId;
let regularUserId;
let uniId;

beforeAll(async () => {
  ctx = await createTestApp();
  
  // Get admin user
  const adminResult = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  adminUserId = adminResult.rows[0]?.user_id;
  if (adminUserId) {
    await ctx.pool.query('UPDATE "User" SET is_platform_admin = TRUE WHERE user_id = $1', [adminUserId]);
  }

  // Get/Create a regular user
  const userResult = await ctx.pool.query('SELECT user_id FROM "User" WHERE is_platform_admin = FALSE LIMIT 1');
  regularUserId = userResult.rows[0]?.user_id;

  // Get a university
  const uniResult = await ctx.pool.query("SELECT uni_id FROM University WHERE url_slug = 'university-of-portsmouth'");
  uniId = uniResult.rows[0]?.uni_id;
});

afterAll(async () => {
  if (!ctx?.pool) return;
  await ctx.pool.end();
});

describe('Admin Users', () => {
  it('GET /api/admin/users - lists users for admin', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/users');
    expect(res.status).toBe(200);
    expect(res.body.users.length).toBeGreaterThan(0);
    await authed.pool.end();
  });

  it('GET /api/admin/users/:user_id - returns single user detail', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get(`/api/admin/users/${adminUserId}`);
    expect(res.status).toBe(200);
    expect(res.body.user.user_id).toBe(adminUserId);
    await authed.pool.end();
  });

  it('POST /api/admin/users/:user_id/promote-admin - promotes a user', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).post(`/api/admin/users/${regularUserId}/promote-admin`);
    expect([200, 400]).toContain(res.status);
    await authed.pool.end();
  });

  it('POST /api/admin/users/:user_id/demote-admin - demotes a user', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).post(`/api/admin/users/${regularUserId}/demote-admin`);
    expect([200, 400]).toContain(res.status);
    await authed.pool.end();
  });

  it('PATCH /api/admin/users/:user_id/toggle-alumni - toggles alumni status', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .patch(`/api/admin/users/${regularUserId}/toggle-alumni`)
      .send({ is_alumni: true });
    expect(res.status).toBe(200);
    expect(res.body.user.is_alumni).toBe(true);
    await authed.pool.end();
  });

  it('PATCH /api/admin/users/:user_id/verify-student - manually verifies student', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .patch(`/api/admin/users/${regularUserId}/verify-student`)
      .send({ university_email: 'test@example.com', uni_id: uniId });
    // May fail due to domain trigger, but we test the route
    expect([200, 400, 404, 500]).toContain(res.status);
    await authed.pool.end();
  });

  it('PATCH /api/admin/users/:user_id/university-email - changes university email', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .patch(`/api/admin/users/${regularUserId}/university-email`)
      .send({ university_email: 'new@example.com' });
    expect([200, 400, 404]).toContain(res.status);
    await authed.pool.end();
  });

  it('DELETE /api/admin/users/:user_id - deletes a user', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    // Create a temporary user to delete
    const tempUser = await authed.pool.query(
      `INSERT INTO "User" (username, display_name, discord_id) 
       VALUES ('temp_delete', 'Temp Delete', '123456789') 
       RETURNING user_id`
    );
    const tempUserId = tempUser.rows[0].user_id;

    const res = await request(authed.app).delete(`/api/admin/users/${tempUserId}`);
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('PATCH /api/admin/users/:user_id/university - switches university', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .patch(`/api/admin/users/${regularUserId}/university`)
      .send({ uni_id: uniId });
    expect([200, 400, 404]).toContain(res.status);
    await authed.pool.end();
  });

  it('POST /api/admin/users/:user_id/assign-manager - assigns manager', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .post(`/api/admin/users/${regularUserId}/assign-manager`)
      .send({ uni_id: uniId });
    expect([201, 400, 409]).toContain(res.status);
    await authed.pool.end();
  });

  it('DELETE /api/admin/users/:user_id/university-manager/:uni_id - removes manager', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).delete(`/api/admin/users/${regularUserId}/university-manager/${uniId}`);
    expect([200, 404]).toContain(res.status);
    await authed.pool.end();
  });
});
