import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';
import { createCommitteeRole, assignCommitteeRole, createTestUser } from '../../helpers/factories.js';

let ctx, userId, uniId, presidentRoleId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query(
    'SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']
  );
  userId = user.rows[0].user_id;
  uniId = user.rows[0].uni_id;

  // Ensure sneaky has president role
  const presidentRole = await ctx.pool.query(
    'SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = TRUE', [uniId]
  );
  presidentRoleId = presidentRole.rows[0]?.role_id;
  if (presidentRoleId) {
    await ctx.pool.query('INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE) ON CONFLICT DO NOTHING', [userId, presidentRoleId]);
  } else {
    presidentRoleId = await createCommitteeRole(ctx.pool, uniId, { is_president: true, name: 'President' });
    await assignCommitteeRole(ctx.pool, userId, presidentRoleId);
  }
});

afterAll(async () => {
  if (ctx && ctx.pool) {
    await ctx.pool.end();
  }
});

describe('committee-members', () => {
  describe('auth boundaries', () => {
    const protectedRoutes = [
      ['get', `/api/committee/${uniId}/members`],
      ['post', `/api/committee/${uniId}/members`],
      ['get', `/api/committee/${uniId}/all-members`],
      ['get', `/api/committee/${uniId}/my-permissions`],
      ['get', `/api/committee/${uniId}/my-roles`],
      ['get', `/api/committee/${uniId}/members/pending`],
      ['post', `/api/committee/${uniId}/members/pending`],
      ['delete', `/api/committee/${uniId}/members/pending/1`],
      ['patch', `/api/committee/${uniId}/members/pending/1`],
      ['delete', `/api/committee/${uniId}/members/1/1`],
      ['post', `/api/committee/${uniId}/handover`],
      ['get', `/api/committee/${uniId}/years`],
      ['post', `/api/committee/${uniId}/years`],
      ['patch', `/api/committee/${uniId}/years/1`],
      ['post', `/api/committee/${uniId}/years/year-handover`],
      ['get', `/api/committee/${uniId}/portal-members`],
      ['delete', `/api/committee/${uniId}/portal-members/1`],
      ['patch', `/api/committee/${uniId}/portal-members/1/alumni`],
      ['get', `/api/committee/${uniId}/alumni-applications`],
      ['patch', `/api/committee/${uniId}/alumni-applications/1`],
      ['patch', `/api/committee/${uniId}/members/${userId}/${presidentRoleId}/description`],
    ];

    it.each(protectedRoutes)('%s %s → 401 unauthenticated', async (method, route) => {
      const res = await request(ctx.app)[method](route);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /:uni_id/members', () => {
    it('returns members array', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/members`);
      expect(res.status).toBe(200);
      expect(res.body.members).toBeDefined();
      expect(Array.isArray(res.body.members)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('POST & DELETE /members', () => {
    it('assigns and removes a role', async () => {
      const tempUser = await createTestUser(ctx.pool, uniId);
      const authed = await createTestApp({ testSessionUserId: userId });
      
      // Assign
      const assignRes = await request(authed.app)
        .post(`/api/committee/${uniId}/members`)
        .send({ user_id: tempUser, role_id: presidentRoleId });
      // Might be 400 if already president, but let's assume it works or we use a different role if needed.
      // Actually president role only allows one. Let's create a non-president role for this.
      const staffRoleId = await createCommitteeRole(ctx.pool, uniId, { name: 'Staff' });
      
      const assignRes2 = await request(authed.app)
        .post(`/api/committee/${uniId}/members`)
        .send({ user_id: tempUser, role_id: staffRoleId });
      expect(assignRes2.status).toBe(201);

      // Remove
      const removeRes = await request(authed.app)
        .delete(`/api/committee/${uniId}/members/${tempUser}/${staffRoleId}`);
      expect(removeRes.status).toBe(200);

      await ctx.pool.query('DELETE FROM "User" WHERE user_id = $1', [tempUser]);
      await ctx.pool.query('DELETE FROM CommitteeRole WHERE role_id = $1', [staffRoleId]);
      await authed.pool.end();
    });
  });

  describe('GET /all-members', () => {
    it('returns all university members', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/all-members`);
      expect(res.status).toBe(200);
      expect(res.body.members).toBeDefined();
      await authed.pool.end();
    });
  });

  describe('My Info', () => {
    it('GET /my-permissions - returns permissions', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/my-permissions`);
      expect(res.status).toBe(200);
      expect(res.body.permissions).toBeDefined();
      await authed.pool.end();
    });

    it('GET /my-roles - returns roles', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/my-roles`);
      expect(res.status).toBe(200);
      expect(res.body.roles).toBeDefined();
      await authed.pool.end();
    });
  });

  describe('Pending Invites', () => {
    let inviteId;
    it('GET /members/pending - returns empty or list', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/members/pending`);
      expect(res.status).toBe(200);
      expect(res.body.invites).toBeDefined();
      await authed.pool.end();
    });

    it('POST /members/pending - creates invite', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/members/pending`)
        .send({ discord_username: 'test_invitee', role_id: presidentRoleId });
      expect(res.status).toBe(201);
      inviteId = res.body.id;
      await authed.pool.end();
    });

    it('PATCH /members/pending/:invite_id - updates role', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .patch(`/api/committee/${uniId}/members/pending/${inviteId}`)
        .send({ role_id: presidentRoleId });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });

    it('DELETE /members/pending/:invite_id - cancels invite', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).delete(`/api/committee/${uniId}/members/pending/${inviteId}`);
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });

  describe('President Handover', () => {
    it('POST /handover - completes handover flow', async () => {
      const secondUserId = await createTestUser(ctx.pool, uniId);
      // Target must be a committee member
      await assignCommitteeRole(ctx.pool, secondUserId, presidentRoleId);
      
      const targetUser = await ctx.pool.query('SELECT username FROM "User" WHERE user_id = $1', [secondUserId]);
      const targetUsername = targetUser.rows[0].username;

      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/handover`)
        .send({ target_user_id: secondUserId, confirm_username: targetUsername });
      
      expect(res.status).toBe(200);
      
      // Cleanup: revert handover (sneaky needs to be president for other tests)
      await ctx.pool.query('UPDATE usercommitteerole SET is_active = FALSE WHERE user_id = $1 AND role_id = $2', [secondUserId, presidentRoleId]);
      await ctx.pool.query('UPDATE usercommitteerole SET is_active = TRUE WHERE user_id = $1 AND role_id = $2', [userId, presidentRoleId]);
      await ctx.pool.query('DELETE FROM "User" WHERE user_id = $1', [secondUserId]);
      
      await authed.pool.end();
    });
  });

  describe('Year Management', () => {
    let yearId;
    it('GET /years - returns list', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/years`);
      expect(res.status).toBe(200);
      expect(res.body.years).toBeDefined();
      await authed.pool.end();
    });

    it('POST /years - creates new year', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/years`)
        .send({ year_label: '2025-26', set_current: false });
      expect(res.status).toBe(201);
      yearId = res.body.year.year_id;
      await authed.pool.end();
    });

    it('PATCH /years/:year_id - renames year', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .patch(`/api/committee/${uniId}/years/${yearId}`)
        .send({ year_label: '2025-26 Updated' });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });

    it('POST /years/year-handover - bulk handover', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/years/year-handover`)
        .send({ new_year_label: '2026-27', confirm: true });
      expect(res.status).toBe(200);
      
      // Since year-handover ends roles, we must re-assign sneaky's president role for subsequent tests
      await assignCommitteeRole(ctx.pool, userId, presidentRoleId);
      
      await authed.pool.end();
    });
  });

  describe('Portal Members', () => {
    it('GET /portal-members - returns members', async () => {
      // requires manage_members permission. President role usually has it.
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/portal-members`);
      expect(res.status).toBe(200);
      expect(res.body.members).toBeDefined();
      await authed.pool.end();
    });

    it('PATCH /portal-members/:user_id/alumni - marks as alumni', async () => {
      const tempUser = await createTestUser(ctx.pool, uniId);
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).patch(`/api/committee/${uniId}/portal-members/${tempUser}/alumni`);
      expect(res.status).toBe(200);
      await ctx.pool.query('DELETE FROM "User" WHERE user_id = $1', [tempUser]);
      await authed.pool.end();
    });

    it('DELETE /portal-members/:user_id - removes member from uni', async () => {
      const tempUser = await createTestUser(ctx.pool, uniId);
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).delete(`/api/committee/${uniId}/portal-members/${tempUser}`);
      expect(res.status).toBe(200);
      await ctx.pool.query('DELETE FROM "User" WHERE user_id = $1', [tempUser]);
      await authed.pool.end();
    });
  });

  describe('Alumni Applications', () => {
    it('GET /alumni-applications - returns applications', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/alumni-applications`);
      expect(res.status).toBe(200);
      expect(res.body.applications).toBeDefined();
      await authed.pool.end();
    });

    it('PATCH /alumni-applications/:application_id - reviews application', async () => {
      const tempUser = await createTestUser(ctx.pool, 0); // User with no uni
      const appRes = await ctx.pool.query(
        'INSERT INTO alumni_applications (user_id, uni_id, status, message) VALUES ($1, $2, \'pending\', \'test\') RETURNING application_id',
        [tempUser, uniId]
      );
      const applicationId = appRes.rows[0].application_id;

      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .patch(`/api/committee/${uniId}/alumni-applications/${applicationId}`)
        .send({ action: 'approved', review_notes: 'Looks good' });
      
      expect(res.status).toBe(200);
      expect(res.body.action).toBe('approved');
      
      await ctx.pool.query('DELETE FROM alumni_applications WHERE application_id = $1', [applicationId]);
      await ctx.pool.query('DELETE FROM "User" WHERE user_id = $1', [tempUser]);
      await authed.pool.end();
    });
  });

  describe('Description Update', () => {
    it('PATCH /members/:user_id/:role_id/description - updates own description', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .patch(`/api/committee/${uniId}/members/${userId}/${presidentRoleId}/description`)
        .send({ custom_description: 'Best President Ever' });
      expect(res.status).toBe(200);
      expect(res.body.custom_description).toBe('Best President Ever');
      await authed.pool.end();
    });
  });
});
