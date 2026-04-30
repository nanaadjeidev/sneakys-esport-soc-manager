/**
 * Changelog route tests
 * Covers:
 *  - Public GET /api/changelog (no auth)
 *  - Admin GET /api/admin/changelog (requires admin)
 *  - Admin POST /api/admin/changelog (publish + notify users)
 *  - Admin PUT /api/admin/changelog/:id (edit entry)
 *  - Admin DELETE /api/admin/changelog/:id (delete entry)
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

let ctx;
let adminUserId;
let createdId;

beforeAll(async () => {
  ctx = await createTestApp();

  const result = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  adminUserId = result.rows[0]?.user_id;

  // Ensure the user has admin rights for admin-route tests
  if (adminUserId) {
    await ctx.pool.query('UPDATE "User" SET is_platform_admin = TRUE WHERE user_id = $1', [adminUserId]);
  }

  // Clean up any leftover test entries from previous runs
  await ctx.pool.query("DELETE FROM platform_changelog WHERE version LIKE 'test-%'");
});

afterAll(async () => {
  // Clean up entries created during tests
  await ctx.pool.query("DELETE FROM platform_changelog WHERE version LIKE 'test-%'");
  await ctx.pool.end();
});

// ─── Public endpoint ──────────────────────────────────────────────────────────

describe('GET /api/changelog', () => {
  it('returns 200 with entries array (no auth required)', async () => {
    const res = await request(ctx.app).get('/api/changelog');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.entries)).toBe(true);
  });
});

// ─── Admin list ───────────────────────────────────────────────────────────────

describe('GET /api/admin/changelog', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(ctx.app).get('/api/admin/changelog');
    expect(res.status).toBe(401);
  });

  it('returns entries array for admin (200)', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).get('/api/admin/changelog');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.entries)).toBe(true);
    await authed.pool.end();
  });
});

// ─── Admin publish ────────────────────────────────────────────────────────────

describe('POST /api/admin/changelog', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(ctx.app)
      .post('/api/admin/changelog')
      .send({ version: 'test-0.0.1', title: 'Test', content: 'Hello' });
    expect(res.status).toBe(401);
  });

  it('rejects request with missing fields (400)', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .post('/api/admin/changelog')
      .send({ version: 'test-0.0.1' }); // missing title and content
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('creates changelog entry and returns it (201)', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .post('/api/admin/changelog')
      .send({ version: 'test-1.0.0', title: 'Test Release', content: '## Changes\n- Added stuff' });
    expect(res.status).toBe(201);
    expect(res.body.entry).toMatchObject({
      version: 'test-1.0.0',
      title: 'Test Release',
    });
    createdId = res.body.entry.changelog_id;
    await authed.pool.end();
  });

  it('sends in-app notifications to all active users on publish', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });

    // Count users before
    const userCount = await ctx.pool.query('SELECT COUNT(*) FROM "User" WHERE is_deleted = FALSE');
    const expected = parseInt(userCount.rows[0].count);

    const res = await request(authed.app)
      .post('/api/admin/changelog')
      .send({ version: 'test-1.0.1', title: 'Notification Test', content: 'notif test' });
    expect(res.status).toBe(201);

    // Check notifications were created with correct link url
    const notifResult = await ctx.pool.query(
      "SELECT COUNT(*), MAX(link_url) AS link_url FROM notification WHERE notification_type = 'platform_update' AND title = $1",
      ['Platform Update test-1.0.1'],
    );
    const notifCount = parseInt(notifResult.rows[0].count);
    expect(notifCount).toBe(expected);
    expect(notifResult.rows[0].link_url).toBe('/about?tab=changelog&v=test-1.0.1');

    await authed.pool.end();
  });

  it('published entry appears in public GET /api/changelog', async () => {
    const res = await request(ctx.app).get('/api/changelog');
    expect(res.status).toBe(200);
    const versions = res.body.entries.map(e => e.version);
    expect(versions).toContain('test-1.0.0');
  });
});

// ─── Admin edit ───────────────────────────────────────────────────────────────

describe('PUT /api/admin/changelog/:changelog_id', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(ctx.app)
      .put(`/api/admin/changelog/${createdId}`)
      .send({ version: 'test-1.0.0', title: 'Updated', content: 'Updated content' });
    expect(res.status).toBe(401);
  });

  it('rejects request with missing fields (400)', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .put(`/api/admin/changelog/${createdId}`)
      .send({ version: 'test-1.0.0' }); // missing title and content
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('rejects empty version string (400)', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .put(`/api/admin/changelog/${createdId}`)
      .send({ version: '', title: 'Title', content: 'Content' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('returns 404 for non-existent entry', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .put('/api/admin/changelog/9999999')
      .send({ version: 'test-1.0.0', title: 'Title', content: 'Content' });
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('updates the entry and returns it with new values (200)', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .put(`/api/admin/changelog/${createdId}`)
      .send({ version: 'test-1.0.0-edited', title: 'Edited Title', content: '## Edited\n- new bullet' });
    expect(res.status).toBe(200);
    expect(res.body.entry).toMatchObject({
      changelog_id: createdId,
      version: 'test-1.0.0-edited',
      title: 'Edited Title',
      content: '## Edited\n- new bullet',
    });
    await authed.pool.end();
  });

  it('updated values are reflected in the public GET endpoint', async () => {
    const res = await request(ctx.app).get('/api/changelog');
    expect(res.status).toBe(200);
    const entry = res.body.entries.find(e => e.changelog_id === createdId);
    expect(entry).toBeDefined();
    expect(entry.version).toBe('test-1.0.0-edited');
    expect(entry.title).toBe('Edited Title');
  });

  it('does not alter notifications sent at publish time', async () => {
    // Editing an entry should not create new notifications or remove existing ones
    const before = await ctx.pool.query(
      "SELECT COUNT(*) FROM notification WHERE notification_type = 'platform_update' AND title = $1",
      ['Platform Update test-1.0.0'],
    );
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    await request(authed.app)
      .put(`/api/admin/changelog/${createdId}`)
      .send({ version: 'test-1.0.0-edited', title: 'Edited Title Again', content: 'Content' });
    const after = await ctx.pool.query(
      "SELECT COUNT(*) FROM notification WHERE notification_type = 'platform_update' AND title = $1",
      ['Platform Update test-1.0.0'],
    );
    expect(after.rows[0].count).toBe(before.rows[0].count);
    await authed.pool.end();
  });
});

// ─── Admin delete ─────────────────────────────────────────────────────────────

describe('DELETE /api/admin/changelog/:changelog_id', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(ctx.app).delete(`/api/admin/changelog/${createdId}`);
    expect(res.status).toBe(401);
  });

  it('returns 404 for non-existent entry', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).delete('/api/admin/changelog/9999999');
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('deletes the entry (200)', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app).delete(`/api/admin/changelog/${createdId}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('deleted entry no longer appears in public GET', async () => {
    const res = await request(ctx.app).get('/api/changelog');
    const ids = res.body.entries.map(e => e.changelog_id);
    expect(ids).not.toContain(createdId);
  });
});
