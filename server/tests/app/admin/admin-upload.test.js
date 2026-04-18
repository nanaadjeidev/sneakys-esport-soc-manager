import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let adminUserId;
let regularUserId;

beforeAll(async () => {
  ctx = await createTestApp();
  
  // Get admin user
  const adminResult = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  adminUserId = adminResult.rows[0]?.user_id;
  if (adminUserId) {
    await ctx.pool.query('UPDATE "User" SET is_platform_admin = TRUE WHERE user_id = $1', [adminUserId]);
  }

  // Get/Create a regular user for 403 testing
  const userResult = await ctx.pool.query('SELECT user_id FROM "User" WHERE is_platform_admin = FALSE LIMIT 1');
  regularUserId = userResult.rows[0]?.user_id;
});

afterAll(async () => {
  if (!ctx?.pool) return;
  await ctx.pool.end();
});

describe('Admin Upload', () => {
  const uploadPath = '/api/admin/upload/logo';

  it('POST /api/admin/upload/logo - returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).post(uploadPath);
    expect(res.status).toBe(401);
  });

  it('POST /api/admin/upload/logo - returns 403 when authenticated as non-admin', async () => {
    const authed = await createTestApp({ testSessionUserId: regularUserId });
    const res = await request(authed.app).post(uploadPath);
    expect(res.status).toBe(403);
    await authed.pool.end();
  });

  it('POST /api/admin/upload/logo - returns 400 with no file', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).post(uploadPath);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('No file uploaded');
    await authed.pool.end();
  });

  it('POST /api/admin/upload/logo - returns 200 on successful upload', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .post(uploadPath)
      .attach('logo', Buffer.from('fake image content'), 'test.png');
    
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.path).toContain('/public/logos/');
    expect(res.body.filename).toContain('test');
    await authed.pool.end();
  });

  it('POST /api/admin/upload/logo - returns 500/400 for invalid file types (handled by multer)', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .post(uploadPath)
      .attach('logo', Buffer.from('fake text content'), 'test.txt');
    
    // Multer filter throws error which might result in 500 depending on error handler
    expect([400, 500]).toContain(res.status);
    await authed.pool.end();
  });
});
