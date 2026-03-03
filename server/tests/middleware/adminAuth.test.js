import { describe, it, expect, vi } from 'vitest';
import { requirePlatformAdmin, createAuditLog } from '../../middleware/adminAuth.js';

function createRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

describe('adminAuth middleware', () => {
  it('rejects unauthenticated users', async () => {
    const req = { session: null, db: { query: vi.fn() } };
    const res = createRes();
    const next = vi.fn();
    await requirePlatformAdmin(req, res, next);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects non-admin users', async () => {
    const req = {
      session: { userId: 1 },
      db: { query: vi.fn().mockResolvedValue({ rows: [{ user_id: 1, username: 'x', is_platform_admin: false }] }) }
    };
    const res = createRes();
    const next = vi.fn();
    await requirePlatformAdmin(req, res, next);
    expect(res.statusCode).toBe(403);
  });

  it('allows admin users and attaches info', async () => {
    const req = {
      session: { userId: 1 },
      db: { query: vi.fn().mockResolvedValue({ rows: [{ user_id: 1, username: 'admin', is_platform_admin: true }] }) }
    };
    const res = createRes();
    const next = vi.fn();
    await requirePlatformAdmin(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(req.isAdmin).toBe(true);
    expect(req.adminUser.username).toBe('admin');
  });

  it('createAuditLog swallows errors', async () => {
    const db = { query: vi.fn().mockRejectedValue(new Error('fail')) };
    await createAuditLog(db, { adminUserId: 1, actionType: 'test' });
    expect(db.query).toHaveBeenCalled();
  });
});
