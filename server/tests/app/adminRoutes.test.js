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
  if (!ctx?.pool) return;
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
      .send({ uni_name: 'Test University CI', email_domains: ['testci.ac.uk', 'students.testci.ac.uk'], url_slug: 'test-university-ci' });
    expect(res.status).toBe(201);
    expect(res.body.university).toBeDefined();
    expect(res.body.university.email_domains).toEqual(['testci.ac.uk', 'students.testci.ac.uk']);
    await authed.pool.end();
  });

  it('rejects duplicate email domain', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    // UoP should already exist from seed
    const res = await request(authed.app)
      .post('/api/admin/universities')
      .send({ uni_name: 'Duplicate', email_domains: ['dept.myport.ac.uk', 'myport.ac.uk'], url_slug: 'duplicate-test' });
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

describe('Backup endpoints', () => {
  let authed;
  let nonAdminAuthed;
  let nonAdminUserId;

  beforeAll(async () => {
    authed = await createTestApp({ testSessionUserId: adminUserId });
    // Get any non-admin user
    const nonAdmin = await ctx.pool.query(
      'SELECT user_id FROM "User" WHERE is_platform_admin = FALSE LIMIT 1'
    );
    nonAdminUserId = nonAdmin.rows[0]?.user_id;
    if (nonAdminUserId) {
      nonAdminAuthed = await createTestApp({ testSessionUserId: nonAdminUserId });
    }
  });

  afterAll(async () => {
    if (authed?.pool) await authed.pool.end();
    if (nonAdminAuthed?.pool) await nonAdminAuthed.pool.end();
  });

  it('GET /api/admin/backups - returns 401 without session', async () => {
    const res = await request(ctx.app).get('/api/admin/backups');
    expect(res.status).toBe(401);
  });

  it('GET /api/admin/backups - returns 403 for non-admin', async () => {
    if (!nonAdminAuthed) return; // skip if no non-admin user in test DB
    const res = await request(nonAdminAuthed.app).get('/api/admin/backups');
    expect(res.status).toBe(403);
  });

  it('GET /api/admin/backups - returns 200 with backup list for admin', async () => {
    const res = await request(authed.app).get('/api/admin/backups');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('backups');
    expect(Array.isArray(res.body.backups)).toBe(true);
  });

  it('GET /api/admin/backups/disk-status - returns 200 with disk info', async () => {
    const res = await request(authed.app).get('/api/admin/backups/disk-status');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('available_bytes');
    expect(res.body).toHaveProperty('low_space');
  });

  it('POST /api/admin/backups/trigger - returns 401 without session', async () => {
    const res = await request(ctx.app).post('/api/admin/backups/trigger');
    expect(res.status).toBe(401);
  });

  it('POST /api/admin/backups/trigger - returns 202 with in_progress backup for admin', async () => {
    const res = await request(authed.app).post('/api/admin/backups/trigger');
    expect(res.status).toBe(202);
    expect(res.body).toHaveProperty('backup');
    expect(res.body.backup.status).toBe('in_progress');
    expect(res.body.backup.type).toBe('manual');
  });

  it('POST /api/admin/backups/trigger - returns 409 when one already in_progress', async () => {
    // Manually insert an in_progress row to guarantee conflict
    await authed.pool.query(
      "INSERT INTO backup_file (filename, file_path, type, status) VALUES ('test.sql.gz', '/tmp/test.sql.gz', 'manual', 'in_progress')"
    );
    
    // Second trigger while first is in_progress
    const res = await request(authed.app).post('/api/admin/backups/trigger');
    expect(res.status).toBe(409);
    
    // Clean up
    await authed.pool.query("DELETE FROM backup_file WHERE filename = 'test.sql.gz'");
  });

  it('GET /api/admin/backups/:id/download - returns 404 for nonexistent id', async () => {
    const res = await request(authed.app).get('/api/admin/backups/99999/download');
    expect(res.status).toBe(404);
  });

  it('DELETE /api/admin/backups/:id - returns 404 for nonexistent id', async () => {
    const res = await request(authed.app).delete('/api/admin/backups/99999');
    expect(res.status).toBe(404);
  });
});

describe('User Management Extensions', () => {
  it('PUT /api/admin/users/:user_id/secondary-university - rejects unauthenticated', async () => {
    const res = await request(ctx.app).put(`/api/admin/users/${adminUserId}/secondary-university`);
    expect(res.status).toBe(401);
  });

  it('PUT /api/admin/users/:user_id/secondary-university - returns 400 for invalid body', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .put(`/api/admin/users/${adminUserId}/secondary-university`)
      .send({ secondary_uni_id: 'not-a-number' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('PUT /api/admin/users/:user_id/secondary-university - updates secondary university', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    // Use the same uniId for testing (though it should ideally be different, it validates the endpoint)
    // We'll use a different one if possible, but for CI/test seed, uniId is safe to use.
    const res = await request(authed.app)
      .put(`/api/admin/users/${adminUserId}/secondary-university`)
      .send({ secondary_uni_id: null }); // Clear it first
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('PATCH /api/admin/users/:user_id/university - rejects same university', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .patch(`/api/admin/users/${adminUserId}/university`)
      .send({ uni_id: uniId });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });
});

describe('Server Logs Management', () => {
  it('DELETE /api/admin/server-logs - rejects unauthenticated', async () => {
    const res = await request(ctx.app).delete('/api/admin/server-logs');
    expect(res.status).toBe(401);
  });

  it('DELETE /api/admin/server-logs - clears logs', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).delete('/api/admin/server-logs');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });
});

describe('University & Committee Management', () => {
  it('PUT /api/admin/universities/:uni_id - updates university', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .put(`/api/admin/universities/${uniId}`)
      .send({ society_name: 'Updated Society Name' });
    expect(res.status).toBe(200);
    expect(res.body.university.society_name).toBe('Updated Society Name');
    await authed.pool.end();
  });

  it('DELETE /api/admin/universities/:uni_id - deletes university', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    // Create a new university for deletion to avoid deleting the seed one
    const newUniRes = await request(authed.app)
      .post('/api/admin/universities')
      .send({
        uni_name: `Temp Uni ${Date.now()}`,
        email_domain: `temp${Date.now()}.ac.uk`,
        url_slug: `temp-uni-${Date.now()}`
      });
    const newUniId = newUniRes.body.university.uni_id;

    const res = await request(authed.app).delete(`/api/admin/universities/${newUniId}`);
    expect(res.status).toBe(200);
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

  it('GET /api/admin/committee-roles/history - returns history', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/committee-roles/history');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.history)).toBe(true);
    await authed.pool.end();
  });

  it('POST /api/admin/committee-roles/assign - assigns a role', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    // We need a role and a user. Use existing uniId.
    const roleRes = await authed.pool.query('SELECT role_id FROM CommitteeRole WHERE uni_id = $1 LIMIT 1', [uniId]);
    if (roleRes.rows.length > 0) {
      const roleId = roleRes.rows[0].role_id;
      const res = await request(authed.app)
        .post('/api/admin/committee-roles/assign')
        .send({ user_id: adminUserId, role_id: roleId });
      // Might be 201 or 400 if already assigned
      expect([201, 400]).toContain(res.status);
    }
    await authed.pool.end();
  });

  it('POST /api/admin/committee-roles/end - ends a role assignment', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const activeRoleRes = await authed.pool.query(
      'SELECT user_id, role_id FROM UserCommitteeRole WHERE is_active = TRUE LIMIT 1'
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

describe('Team & Game Management', () => {
  it('GET /api/admin/teams - returns teams', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/teams');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.teams)).toBe(true);
    await authed.pool.end();
  });

  it('PATCH /api/admin/teams/:id/active - toggles team status', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    // Find a team id first
    const teamRes = await authed.pool.query('SELECT team_id FROM Team LIMIT 1');
    if (teamRes.rows.length > 0) {
      const teamId = teamRes.rows[0].team_id;
      const res = await request(authed.app)
        .patch(`/api/admin/teams/${teamId}/active`)
        .send({ is_active: false });
      expect(res.status).toBe(200);
      expect(res.body.team.is_active).toBe(false);
    }
    await authed.pool.end();
  });

  it('GET /api/admin/games/:game_id - returns game details', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const gameRes = await authed.pool.query('SELECT game_id FROM Game LIMIT 1');
    const gameId = gameRes.rows[0].game_id;
    const res = await request(authed.app).get(`/api/admin/games/${gameId}`);
    expect(res.status).toBe(200);
    expect(res.body.game.game_id).toBe(gameId);
    await authed.pool.end();
  });

  it('GET /api/admin/games/:game_id - returns 404 for non-existent game', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/games/99999');
    expect(res.status).toBe(404);
    await authed.pool.end();
  });
});

describe('Template Management Extensions', () => {
  it('GET /api/admin/templates - returns templates', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/templates');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.templates)).toBe(true);
    await authed.pool.end();
  });

  it('PUT /api/admin/templates/:id/flags - updates flags', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const templateRes = await authed.pool.query('SELECT template_id FROM TrialTemplate LIMIT 1');
    if (templateRes.rows.length > 0) {
      const templateId = templateRes.rows[0].template_id;
      const res = await request(authed.app)
        .put(`/api/admin/templates/${templateId}/flags`)
        .send({ is_featured: true });
      expect(res.status).toBe(200);
    }
    await authed.pool.end();
  });

  it('DELETE /api/admin/templates/:id - deletes template', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    // Create a dummy template to delete
    const gameRes = await authed.pool.query('SELECT game_id FROM Game LIMIT 1');
    const gameId = gameRes.rows[0].game_id;
    const insertRes = await authed.pool.query(
      'INSERT INTO TrialTemplate (template_name, game_id, created_by) VALUES ($1, $2, $3) RETURNING template_id',
      ['Test Template for Deletion', gameId, adminUserId]
    );
    const templateId = insertRes.rows[0].template_id;

    const res = await request(authed.app).delete(`/api/admin/templates/${templateId}`);
    expect(res.status).toBe(200);
    await authed.pool.end();
  });
});

describe('Admin Coverage Extensions', () => {
  it('GET /api/admin/university-users/:uni_id - returns users', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get(`/api/admin/university-users/${uniId}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.users)).toBe(true);
    await authed.pool.end();
  });

  it('POST /api/admin/users/:user_id/assign-manager - assigns manager', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .post(`/api/admin/users/${adminUserId}/assign-manager`)
      .send({ uni_id: uniId });
    expect([201, 400, 409]).toContain(res.status); // 409 if already manager
    await authed.pool.end();
  });

  it('DELETE /api/admin/users/:user_id/university-manager/:uni_id - removes manager', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).delete(`/api/admin/users/${adminUserId}/university-manager/${uniId}`);
    expect([200, 404]).toContain(res.status);
    await authed.pool.end();
  });

  it('POST /api/admin/universities/:uni_id/roles/:role_id/permissions - rejects missing type', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const roleRes = await authed.pool.query('SELECT role_id FROM CommitteeRole LIMIT 1');
    if (roleRes.rows.length > 0) {
      const roleId = roleRes.rows[0].role_id;
      const res = await request(authed.app)
        .post(`/api/admin/universities/${uniId}/roles/${roleId}/permissions`)
        .send({});
      expect(res.status).toBe(400);
    }
    await authed.pool.end();
  });

  it('GET /api/admin/games/:game_id/characters - returns characters', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const gameRes = await authed.pool.query('SELECT game_id FROM Game LIMIT 1');
    const gameId = gameRes.rows[0].game_id;
    const res = await request(authed.app).get(`/api/admin/games/${gameId}/characters`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.characters)).toBe(true);
    await authed.pool.end();
  });

  it('POST /api/admin/games/:game_id/characters - creates character', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const gameRes = await authed.pool.query('SELECT game_id FROM Game LIMIT 1');
    const gameId = gameRes.rows[0].game_id;
    const res = await request(authed.app)
      .post(`/api/admin/games/${gameId}/characters`)
      .send({ character_name: 'Test Character' });
    expect(res.status).toBe(201);
    await authed.pool.end();
  });

  it('PUT /api/admin/reports/:report_id - updates report', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    // Insert a dummy report using the correct platform_report table schema
    await authed.pool.query(
      `INSERT INTO platform_report (report_type, target_id, reported_by, reason, status)
       VALUES ('user_profile', $1, $1, 'spam', 'open')
       ON CONFLICT DO NOTHING`,
      [adminUserId]
    );
    const reportRes = await authed.pool.query('SELECT report_id FROM platform_report LIMIT 1');
    const reportId = reportRes.rows[0].report_id;

    const res = await request(authed.app)
      .put(`/api/admin/reports/${reportId}`)
      .send({ status: 'resolved', resolution_note: 'Fixed' });
    expect(res.status).toBe(200);
    await authed.pool.end();
  });

  it('POST /api/admin/teams - creates team', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const gameRes = await authed.pool.query('SELECT game_id FROM Game LIMIT 1');
    const gameId = gameRes.rows[0].game_id;
    const res = await request(authed.app)
      .post('/api/admin/teams')
      .send({
        team_name: 'New Test Team',
        uni_id: uniId,
        game_id: gameId
      });
    expect(res.status).toBe(201);
    await authed.pool.end();
  });

  it('DELETE /api/admin/teams/:team_id - deletes team', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const teamRes = await authed.pool.query('SELECT team_id FROM Team LIMIT 1');
    if (teamRes.rows.length > 0) {
      const teamId = teamRes.rows[0].team_id;
      const res = await request(authed.app).delete(`/api/admin/teams/${teamId}`);
      expect(res.status).toBe(200);
    }
    await authed.pool.end();
  });

  it('POST /api/admin/upload/logo - returns 400 with no file', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).post('/api/admin/upload/logo');
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('GET /api/admin/reports - returns 403 for non-admin', async () => {
    const nonAdmin = await ctx.pool.query('SELECT user_id FROM "User" WHERE is_platform_admin = FALSE LIMIT 1');
    if (nonAdmin.rows.length > 0) {
      const nonAdminAuthed = await createTestApp({ testSessionUserId: nonAdmin.rows[0].user_id });
      const res = await request(nonAdminAuthed.app).get('/api/admin/reports');
      expect(res.status).toBe(403);
      await nonAdminAuthed.pool.end();
    }
  });

  it('GET /api/admin/server-logs - returns 403 for non-admin', async () => {
    const nonAdmin = await ctx.pool.query('SELECT user_id FROM "User" WHERE is_platform_admin = FALSE LIMIT 1');
    if (nonAdmin.rows.length > 0) {
      const nonAdminAuthed = await createTestApp({ testSessionUserId: nonAdmin.rows[0].user_id });
      const res = await request(nonAdminAuthed.app).get('/api/admin/server-logs');
      expect(res.status).toBe(403);
      await nonAdminAuthed.pool.end();
    }
  });
});

describe('Server Stats', () => {
  it('GET /api/admin/server-stats - rejects unauthenticated request with 401', async () => {
    const res = await request(ctx.app).get('/api/admin/server-stats');
    expect(res.status).toBe(401);
  });

  it('GET /api/admin/server-stats - returns 200 with expected shape for admin', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/server-stats');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('process');
    expect(res.body).toHaveProperty('memory');
    expect(res.body).toHaveProperty('cpu');
    expect(res.body).toHaveProperty('disk');
    expect(res.body).toHaveProperty('backups');
    expect(res.body.process).toHaveProperty('uptime_human');
    expect(res.body.process).toHaveProperty('node_version');
    expect(res.body.memory).toHaveProperty('heap_used_bytes');
    expect(res.body.cpu).toHaveProperty('load_1');
    expect(res.body.disk).toHaveProperty('total_bytes');
    expect(res.body.backups).toHaveProperty('file_count');
    await authed.pool.end();
  });
});
