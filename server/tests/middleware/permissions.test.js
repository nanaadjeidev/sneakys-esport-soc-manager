import { describe, it, expect, vi } from 'vitest';
import {
  hasPermission,
  isPresident,
  getUserPermissions,
  requirePermission,
  requirePresident
} from '../../middleware/permissions.js';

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

describe('permissions utils', () => {
  it('returns true for elevated access', async () => {
    const db = { query: vi.fn().mockResolvedValueOnce({ rows: [{ is_elevated: true }] }) };
    const res = await hasPermission(db, 1, 1, 'manage_teams');
    expect(res).toBe(true);
  });

  it('returns false on errors', async () => {
    const db = { query: vi.fn().mockRejectedValue(new Error('fail')) };
    const res = await hasPermission(db, 1, 1, 'manage_teams');
    expect(res).toBe(false);
  });

  it('checks president role', async () => {
    const db = { query: vi.fn().mockResolvedValue({ rows: [{ is_president: true }] }) };
    const res = await isPresident(db, 1, 1);
    expect(res).toBe(true);
  });

  it('returns permissions list', async () => {
    const db = { query: vi.fn().mockResolvedValue({ rows: [{ permission_type: 'manage_teams' }] }) };
    const res = await getUserPermissions(db, 1, 1);
    expect(res.length).toBe(1);
  });
});

describe('permissions middleware', () => {
  it('rejects unauthenticated', async () => {
    const req = { session: {}, db: {} };
    const res = createRes();
    const next = vi.fn();
    await requirePermission('manage_teams')(req, res, next);
    expect(res.statusCode).toBe(401);
  });

  it('rejects missing university context', async () => {
    const req = { session: { userId: 1 }, db: {} , body: {}, params: {}, query: {}};
    const res = createRes();
    const next = vi.fn();
    await requirePermission('manage_teams')(req, res, next);
    expect(res.statusCode).toBe(400);
  });

  it('allows when permission granted', async () => {
    const req = {
      session: { userId: 1 },
      db: { query: vi.fn().mockResolvedValueOnce({ rows: [{ is_elevated: true }] }) },
      body: { uni_id: 1 }
    };
    const res = createRes();
    const next = vi.fn();
    await requirePermission('manage_teams')(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  it('requirePresident allows platform admin', async () => {
    const req = {
      session: { userId: 1 },
      db: { query: vi.fn().mockResolvedValue({ rows: [{ is_platform_admin: true }] }) },
      body: { uni_id: 1 }
    };
    const res = createRes();
    const next = vi.fn();
    await requirePresident()(req, res, next);
    expect(next).toHaveBeenCalled();
  });
});
