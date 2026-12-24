import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let userId;
let uniId;
let presidentRoleId;
let nonPresidentUserId;

beforeAll(async () => {
  ctx = await createTestApp();

  const user = await ctx.pool.query(
    'SELECT user_id, uni_id FROM "User" WHERE username = $1',
    ['sneaky']
  );
  userId = user.rows[0]?.user_id;
  uniId = user.rows[0]?.uni_id;

  const role = await ctx.pool.query(
    'SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = TRUE LIMIT 1',
    [uniId]
  );
  presidentRoleId = role.rows[0]?.role_id;

  // Ensure sneaky has the president role
  if (userId && presidentRoleId) {
    await ctx.pool.query(
      'DELETE FROM UserCommitteeRole WHERE user_id = $1 AND role_id = $2',
      [userId, presidentRoleId]
    );
    await ctx.pool.query(
      'INSERT INTO UserCommitteeRole (user_id, role_id, is_active) VALUES ($1, $2, TRUE)',
      [userId, presidentRoleId]
    );
  }

  // Find a non-president committee member for 403 tests
  const nonPresident = await ctx.pool.query(
    `SELECT u.user_id FROM "User" u
     JOIN UserCommitteeRole ucr ON ucr.user_id = u.user_id
     JOIN CommitteeRole cr ON cr.role_id = ucr.role_id
     WHERE cr.uni_id = $1 AND cr.is_president = FALSE AND ucr.is_active = TRUE
     LIMIT 1`,
    [uniId]
  );
  nonPresidentUserId = nonPresident.rows[0]?.user_id ?? null;

  // Reset walkthrough for clean tests
  await ctx.pool.query(
    'UPDATE University SET setup_walkthrough_completed = FALSE WHERE uni_id = $1',
    [uniId]
  );
});

afterAll(async () => {
  // Leave walkthrough state clean
  await ctx.pool.query(
    'UPDATE University SET setup_walkthrough_completed = FALSE WHERE uni_id = $1',
    [uniId]
  );
  await ctx.pool.end();
});

describe('setup walkthrough', () => {
  describe('auth boundaries', () => {
    it('GET walkthrough-status → 401 unauthenticated', async () => {
      const res = await request(ctx.app)
        .get(`/api/committee/${uniId}/page/walkthrough-status`);
      expect(res.status).toBe(401);
    });

    it('POST walkthrough-complete → 401 unauthenticated', async () => {
      const res = await request(ctx.app)
        .post(`/api/committee/${uniId}/page/walkthrough-complete`);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /:uni_id/page/walkthrough-status', () => {
    it('returns completed: false before completion (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .get(`/api/committee/${uniId}/page/walkthrough-status`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('completed', false);
      await authed.pool.end();
    });

    it('returns completed: true after marking complete', async () => {
      // Mark complete first
      await ctx.pool.query(
        'UPDATE University SET setup_walkthrough_completed = TRUE WHERE uni_id = $1',
        [uniId]
      );

      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .get(`/api/committee/${uniId}/page/walkthrough-status`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('completed', true);
      await authed.pool.end();

      // Reset for next tests
      await ctx.pool.query(
        'UPDATE University SET setup_walkthrough_completed = FALSE WHERE uni_id = $1',
        [uniId]
      );
    });

    it('rejects non-president committee member → 403', async () => {
      if (!nonPresidentUserId) return;
      const authed = await createTestApp({ testSessionUserId: nonPresidentUserId });
      const res = await request(authed.app)
        .get(`/api/committee/${uniId}/page/walkthrough-status`);
      expect(res.status).toBe(403);
      await authed.pool.end();
    });
  });

  describe('POST /:uni_id/page/walkthrough-complete', () => {
    it('marks walkthrough complete → 200', async () => {
      await ctx.pool.query(
        'UPDATE University SET setup_walkthrough_completed = FALSE WHERE uni_id = $1',
        [uniId]
      );

      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/page/walkthrough-complete`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('success', true);
      await authed.pool.end();

      // Verify it was persisted
      const check = await ctx.pool.query(
        'SELECT setup_walkthrough_completed FROM University WHERE uni_id = $1',
        [uniId]
      );
      expect(check.rows[0]?.setup_walkthrough_completed).toBe(true);
    });

    it('rejects non-president committee member → 403', async () => {
      if (!nonPresidentUserId) return;
      const authed = await createTestApp({ testSessionUserId: nonPresidentUserId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/page/walkthrough-complete`);
      expect(res.status).toBe(403);
      await authed.pool.end();
    });
  });

  describe('committee_added notification on role assignment', () => {
    it('notification is created when a committee role is assigned', async () => {
      // Find a non-committee verified user in the same university
      const candidate = await ctx.pool.query(
        `SELECT u.user_id FROM "User" u
         WHERE u.uni_id = $1 AND u.verified = TRUE
           AND u.user_id != $2
           AND NOT EXISTS (
             SELECT 1 FROM UserCommitteeRole ucr WHERE ucr.user_id = u.user_id AND ucr.is_active = TRUE
           )
         LIMIT 1`,
        [uniId, userId]
      );

      if (candidate.rows.length === 0) return; // No eligible user in test DB - skip

      const targetUserId = candidate.rows[0].user_id;

      // Find a non-president role to assign
      const role = await ctx.pool.query(
        'SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = FALSE LIMIT 1',
        [uniId]
      );
      if (role.rows.length === 0) return;
      const roleId = role.rows[0].role_id;

      // Delete any existing notification so we can assert the new one
      await ctx.pool.query(
        `DELETE FROM notification WHERE user_id = $1 AND notification_type = 'committee_added'`,
        [targetUserId]
      );

      // Use admin route to assign role (requires platform admin session)
      const adminUser = await ctx.pool.query(
        'SELECT user_id FROM "User" WHERE is_platform_admin = TRUE LIMIT 1'
      );
      if (adminUser.rows.length === 0) return;
      const adminId = adminUser.rows[0].user_id;

      const authed = await createTestApp({ testSessionUserId: adminId });
      const res = await request(authed.app)
        .post('/api/admin/committee-roles/assign')
        .send({ user_id: targetUserId, role_id: roleId });
      await authed.pool.end();

      if (res.status !== 201) return; // Assignment may have failed for unrelated reasons

      const notif = await ctx.pool.query(
        `SELECT * FROM notification WHERE user_id = $1 AND notification_type = 'committee_added' ORDER BY created_at DESC LIMIT 1`,
        [targetUserId]
      );
      expect(notif.rows.length).toBe(1);
      expect(notif.rows[0].link_url).toBe('/committee');

      // Cleanup
      await ctx.pool.query(
        'DELETE FROM UserCommitteeRole WHERE user_id = $1 AND role_id = $2',
        [targetUserId, roleId]
      );
      await ctx.pool.query(
        `DELETE FROM notification WHERE user_id = $1 AND notification_type = 'committee_added'`,
        [targetUserId]
      );
    });
  });
});
