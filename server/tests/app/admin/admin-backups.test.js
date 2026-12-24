import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

vi.mock('../../utils/backup.js', () => ({
  getBackupList: vi.fn().mockResolvedValue([]),
  triggerBackup: vi.fn().mockResolvedValue({ id: 1, status: 'in_progress' }),
  getDiskStatus: vi.fn().mockResolvedValue({ free: 1000, total: 5000 }),
  deleteBackup: vi.fn().mockResolvedValue(true),
  getBackupPath: vi.fn().mockReturnValue('/tmp/fake-backup.tar.gz')
}));

let ctx;
let adminUserId;

beforeAll(async () => {
  ctx = await createTestApp();
  const result = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  adminUserId = result.rows[0]?.user_id;
  if (adminUserId) {
    await ctx.pool.query('UPDATE "User" SET is_platform_admin = TRUE WHERE user_id = $1', [adminUserId]);
  }
});

afterAll(async () => {
  if (!ctx?.pool) return;
  await ctx.pool.end();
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
