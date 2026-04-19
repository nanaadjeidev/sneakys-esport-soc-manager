import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';
import { createCommitteeRole, createTestUser } from '../../helpers/factories.js';

let ctx, userId, uniId, presidentRoleId, testRoleId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query(
    'SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']
  );
  userId = user.rows[0].user_id;
  uniId = user.rows[0].uni_id;

  // President role (is_president = TRUE - set by migration 081)
  const presidentRole = await ctx.pool.query(
    'SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = TRUE', [uniId]
  );
  presidentRoleId = presidentRole.rows[0]?.role_id;
  if (presidentRoleId) {
    await ctx.pool.query('DELETE FROM usercommitteerole WHERE user_id = $1 AND role_id = $2', [userId, presidentRoleId]);
    await ctx.pool.query('INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE)', [userId, presidentRoleId]);
  }
});

afterAll(async () => {
  if (testRoleId) {
    await ctx.pool.query('DELETE FROM rolepermission WHERE role_id = $1', [testRoleId]);
    await ctx.pool.query('DELETE FROM usercommitteerole WHERE role_id = $1', [testRoleId]);
    await ctx.pool.query('DELETE FROM CommitteeRole WHERE role_id = $1', [testRoleId]);
  }
  if (ctx && ctx.pool) {
    await ctx.pool.end();
  }
});

describe('committee-roles', () => {
  describe('auth boundaries', () => {
    const protectedRoutes = [
      ['GET', `/api/committee/UNI_ID/roles`],
      ['POST', `/api/committee/UNI_ID/roles`],
      ['PUT', `/api/committee/UNI_ID/roles/1`],
      ['DELETE', `/api/committee/UNI_ID/roles/1`],
      ['PATCH', `/api/committee/UNI_ID/roles/1/order`, [400, 401]],
      ['PATCH', `/api/committee/UNI_ID/roles/discord-mappings`],
      ['POST', `/api/committee/UNI_ID/roles/1/permissions`],
      ['DELETE', `/api/committee/UNI_ID/roles/1/permissions/1`],
      ['GET', `/api/committee/UNI_ID/roles/setup-status`],
      ['POST', `/api/committee/UNI_ID/roles/setup-dismiss`],
      ['POST', `/api/committee/UNI_ID/roles/bulk-create`],
      ['GET', `/api/committee/UNI_ID/audit-log`],
    ];

    it.each(protectedRoutes)('%s %s → 401 unauthenticated', async (method, route, expected = 401) => {
      const res = await request(ctx.app)[method.toLowerCase()](route.replace('UNI_ID', uniId));
      expect([expected].flat()).toContain(res.status);
    });
  });

  describe('GET /:uni_id/roles', () => {
    it('returns roles array', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/roles`);
      expect(res.status).toBe(200);
      expect(res.body.roles).toBeDefined();
      expect(Array.isArray(res.body.roles)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('Role CRUD (president-gated)', () => {
    it('POST /roles creates role', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/roles`)
        .send({ role_name: 'New Test Role', role_order: 100 });
      expect(res.status).toBe(201);
      testRoleId = res.body.role.role_id;
      await authed.pool.end();
    });

    it('PUT /roles/:id updates role', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/roles/${testRoleId}`)
        .send({ role_name: 'Updated Role Name', role_description: 'New Description' });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });

    it('PATCH /roles/:id/order updates order', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .patch(`/api/committee/${uniId}/roles/${testRoleId}/order`)
        .send({ role_order: 105 });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });

  describe('Discord Mappings', () => {
    it('PATCH /roles/discord-mappings updates multiple roles', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .patch(`/api/committee/${uniId}/roles/discord-mappings`)
        .send({
          mappings: [
            { role_id: testRoleId, discord_role_id: '99887766' }
          ]
        });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });

  describe('Permissions management', () => {
    let permId;
    it('POST /roles/:id/permissions adds permission', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/roles/${testRoleId}/permissions`)
        .send({ permission_type: 'manage_teams', game_id: null });
      expect(res.status).toBe(201);
      await authed.pool.end();
    });

    it('DELETE /roles/:id/permissions/:perm_id removes permission', async () => {
      // Find the permission ID
      const authed = await createTestApp({ testSessionUserId: userId });
      const rolesRes = await request(authed.app).get(`/api/committee/${uniId}/roles`);
      const testRole = rolesRes.body.roles.find(r => r.role_id === testRoleId);
      permId = testRole.permissions[0]?.permission_id;

      if (permId) {
        const res = await request(authed.app)
          .delete(`/api/committee/${uniId}/roles/${testRoleId}/permissions/${permId}`);
        expect(res.status).toBe(200);
      }
      await authed.pool.end();
    });
  });

  describe('Setup Wizard', () => {
    it('GET /roles/setup-status returns status', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/roles/setup-status`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('show');
      await authed.pool.end();
    });

    it('POST /roles/setup-dismiss dismisses wizard', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).post(`/api/committee/${uniId}/roles/setup-dismiss`);
      expect(res.status).toBe(200);
      await authed.pool.end();
    });

    it('POST /roles/bulk-create creates multiple roles', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/roles/bulk-create`)
        .send({
          roles: [
            { role_name: 'Bulk Role 1', role_order: 200, permissions: ['manage_teams'] },
            { role_name: 'Bulk Role 2', role_order: 201 }
          ]
        });
      expect(res.status).toBe(200);
      expect(res.body.created.length).toBeGreaterThan(0);
      // Cleanup
      const ids = res.body.created.map(r => r.role_id);
      await ctx.pool.query('DELETE FROM rolepermission WHERE role_id = ANY($1)', [ids]);
      await ctx.pool.query('DELETE FROM committeerole WHERE role_id = ANY($1)', [ids]);
      await authed.pool.end();
    });
  });

  describe('Audit Log', () => {
    it('GET /audit-log returns logs', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/audit-log`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.logs)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('DELETE /roles/:id', () => {
    it('deletes the role', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).delete(`/api/committee/${uniId}/roles/${testRoleId}`);
      expect(res.status).toBe(200);
      testRoleId = null;
      await authed.pool.end();
    });
  });
});
