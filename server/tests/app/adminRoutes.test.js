import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

let ctx;
let adminUserId;
let uniId;

beforeAll(async () => {
  ctx = await createTestApp();
  const result = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  adminUserId = result.rows[0]?.user_id;
  if (adminUserId) {
    await ctx.pool.query('UPDATE "User" SET is_platform_admin = TRUE WHERE user_id = $1', [adminUserId]);
  }
  const uniResult = await ctx.pool.query("SELECT uni_id FROM University WHERE url_slug = 'university-of-portsmouth'");
  uniId = uniResult.rows[0]?.uni_id;
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('admin routes', () => {
  it('rejects without session', async () => {
    const res = await request(ctx.app).get('/api/admin/universities');
    expect(res.status).toBe(401);
  });

  it('lists universities for admin', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/universities');
    expect(res.status).toBe(200);
    expect(res.body.universities.length).toBeGreaterThan(0);
    await authed.pool.end();
  });

  it('lists users for admin', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/users');
    expect(res.status).toBe(200);
    expect(res.body.users.length).toBeGreaterThan(0);
    await authed.pool.end();
  });

  it('returns admin stats', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/stats');
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('returns single user detail', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get(`/api/admin/users/${adminUserId}`);
    expect(res.status).toBe(200);
    expect(res.body.user.user_id).toBe(adminUserId);
    await authed.pool.end();
  });

  it('returns 404 for non-existent user', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/users/999999');
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('rejects creating university with missing fields', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .post('/api/admin/universities')
      .send({ uni_name: 'Test Uni' }); // missing email_domain
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('creates a new university', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .post('/api/admin/universities')
      .send({ uni_name: 'Test University CI', email_domain: 'testci.ac.uk', url_slug: 'test-university-ci' });
    expect(res.status).toBe(201);
    expect(res.body.university).toBeDefined();
    await authed.pool.end();
  });

  it('rejects duplicate email domain', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    // UoP should already exist from seed
    const res = await request(authed.app)
      .post('/api/admin/universities')
      .send({ uni_name: 'Duplicate', email_domain: 'myport.ac.uk', url_slug: 'duplicate-test' });
    expect(res.status).toBe(409);
    await authed.pool.end();
  });

  it('returns 400 when promoting already-admin user', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).post(`/api/admin/users/${adminUserId}/promote-admin`);
    expect(res.status).toBe(400); // already admin
    await authed.pool.end();
  });

  it('returns 400 when self-demoting', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).post(`/api/admin/users/${adminUserId}/demote-admin`);
    expect(res.status).toBe(400); // cannot demote yourself
    await authed.pool.end();
  });

  it('toggles alumni status', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .patch(`/api/admin/users/${adminUserId}/toggle-alumni`)
      .send({ is_alumni: true });
    expect(res.status).toBe(200);
    expect(res.body.user).toBeDefined();
    await authed.pool.end();
  });

  it('toggles premium for a user', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .put(`/api/admin/users/${adminUserId}/premium`)
      .send({ grant: true });
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('toggles premium for a university', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .put(`/api/admin/universities/${uniId}/premium`)
      .send({ grant: true });
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('returns university committee for admin', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get(`/api/admin/universities/${uniId}/committee`);
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('returns admin audit logs', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/audit-logs');
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('returns admin reports list', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/reports');
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('returns admin games list', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/games');
    expect(res.status).toBe(200);
    expect(res.body.games.length).toBeGreaterThan(0);
    await authed.pool.end();
  });

  it('returns server logs', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/server-logs');
    expect(res.status).toBe(200);
    await authed.pool.end();
  });
});
