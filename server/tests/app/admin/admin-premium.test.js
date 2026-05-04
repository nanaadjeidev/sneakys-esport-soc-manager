import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

let ctx;
let adminUserId;
let regularUserId;
let uniId;

beforeAll(async () => {
  ctx = await createTestApp();
  const result = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  adminUserId = result.rows[0]?.user_id;
  if (adminUserId) {
    await ctx.pool.query('UPDATE "User" SET is_platform_admin = TRUE WHERE user_id = $1', [adminUserId]);
  }

  const userResult = await ctx.pool.query('SELECT user_id FROM "User" WHERE is_platform_admin = FALSE LIMIT 1');
  regularUserId = userResult.rows[0]?.user_id;

  const uniResult = await ctx.pool.query("SELECT uni_id FROM University WHERE url_slug = 'university-of-portsmouth'");
  uniId = uniResult.rows[0]?.uni_id;
});

afterAll(async () => {
  if (!ctx?.pool) return;
  await ctx.pool.end();
});

describe('Admin Premium', () => {
  it('PUT /api/admin/users/:user_id/premium - toggles premium for a user', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .put(`/api/admin/users/${regularUserId}/premium`)
      .send({ grant: true });
    expect(res.status).toBe(200);
    expect(res.body.is_premium).toBe(true);
    await authed.pool.end();
  });

  it('PUT /api/admin/users/:user_id/secondary-university - sets secondary university', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const otherUni = await authed.pool.query('SELECT uni_id FROM University WHERE uni_id != $1 LIMIT 1', [uniId]);
    if (otherUni.rows.length > 0) {
      const res = await request(authed.app)
        .put(`/api/admin/users/${regularUserId}/secondary-university`)
        .send({ secondary_uni_id: otherUni.rows[0].uni_id });
      expect(res.status).toBe(200);
    }
    await authed.pool.end();
  });

  it('PUT /api/admin/universities/:uni_id/premium - toggles premium for a university', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .put(`/api/admin/universities/${uniId}/premium`)
      .send({ grant: true });
    expect(res.status).toBe(200);
    expect(res.body.is_premium).toBe(true);
    await authed.pool.end();
  });

  it('PUT /api/admin/universities/:uni_id/hide - toggles university visibility', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .put(`/api/admin/universities/${uniId}/hide`)
      .send({ hide: true });
    expect(res.status).toBe(200);
    expect(res.body.is_hidden).toBe(true);
    await authed.pool.end();
  });

  it('PUT /api/admin/universities/:uni_id/disable - toggles university disabled state', async () => {
    const authed = await createTestApp({ testSessionUserId: adminUserId });
    const res = await request(authed.app)
      .put(`/api/admin/universities/${uniId}/disable`)
      .send({ disable: true });
    expect(res.status).toBe(200);
    expect(res.body.is_disabled).toBe(true);
    await authed.pool.end();
  });
});
