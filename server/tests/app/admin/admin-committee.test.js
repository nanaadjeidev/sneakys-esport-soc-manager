import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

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
  if (!ctx?.pool) return;
  await ctx.pool.end();
});

describe('Admin Committee', () => {
  it('GET /api/admin/universities/:uni_id/committee - returns committee structure', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get(`/api/admin/universities/${uniId}/committee`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.committee)).toBe(true);
    await authed.pool.end();
  });

  it('GET /api/admin/universities/:uni_id/roles - returns roles', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get(`/api/admin/universities/${uniId}/roles`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.roles)).toBe(true);
    await authed.pool.end();
  });

  it('POST /api/admin/universities/:uni_id/roles - creates a role', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const roleName = `Test Role ${Date.now()}`;
    const res = await request(authed.app)
      .post(`/api/admin/universities/${uniId}/roles`)
      .send({ role_name: roleName, role_description: 'Test Description' });
    expect(res.status).toBe(201);
    expect(res.body.role.role_name).toBe(roleName);
    await authed.pool.end();
  });

  it('POST /api/admin/universities/:uni_id/roles/:role_id/permissions - adds permission', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const roleRes = await authed.pool.query('SELECT role_id FROM CommitteeRole WHERE uni_id = $1 LIMIT 1', [uniId]);
    if (roleRes.rows.length > 0) {
      const roleId = roleRes.rows[0].role_id;
      const res = await request(authed.app)
        .post(`/api/admin/universities/${uniId}/roles/${roleId}/permissions`)
        .send({ permission_type: 'manage_teams' });
      expect([201, 400]).toContain(res.status); // 400 if already exists
    }
    await authed.pool.end();
  });

  it('DELETE /api/admin/universities/:uni_id/roles/:role_id/permissions/:permission_id - removes permission', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const permRes = await authed.pool.query(`
      SELECT rp.permission_id, rp.role_id 
      FROM RolePermission rp
      JOIN CommitteeRole cr ON rp.role_id = cr.role_id
      WHERE cr.uni_id = $1 AND cr.is_president = FALSE
      LIMIT 1
    `, [uniId]);
    
    if (permRes.rows.length > 0) {
      const { permission_id, role_id } = permRes.rows[0];
      const res = await request(authed.app).delete(`/api/admin/universities/${uniId}/roles/${role_id}/permissions/${permission_id}`);
      expect(res.status).toBe(200);
    }
    await authed.pool.end();
  });

  it('GET /api/admin/committee-roles/history - returns history', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/committee-roles/history');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.history)).toBe(true);
    await authed.pool.end();
  });

  it('POST /api/admin/committee-roles/assign - assigns a role', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const roleRes = await authed.pool.query('SELECT role_id FROM CommitteeRole WHERE uni_id = $1 LIMIT 1', [uniId]);
    if (roleRes.rows.length > 0) {
      const roleId = roleRes.rows[0].role_id;
      const res = await request(authed.app)
        .post('/api/admin/committee-roles/assign')
        .send({ user_id: adminUserId, role_id: roleId });
      expect([201, 400]).toContain(res.status);
    }
    await authed.pool.end();
  });

  it('POST /api/admin/committee-roles/end - ends a role assignment', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const activeRoleRes = await authed.pool.query(
      'SELECT ucr.user_id, ucr.role_id FROM UserCommitteeRole ucr JOIN CommitteeRole cr ON ucr.role_id = cr.role_id WHERE ucr.is_active = TRUE AND cr.uni_id = $1 LIMIT 1',
      [uniId]
    );
    if (activeRoleRes.rows.length > 0) {
      const { user_id, role_id } = activeRoleRes.rows[0];
      const res = await request(authed.app)
        .post('/api/admin/committee-roles/end')
        .send({ user_id, role_id });
      expect(res.status).toBe(200);
    }
    await authed.pool.end();
  });
});
