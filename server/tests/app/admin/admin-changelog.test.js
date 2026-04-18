import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';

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

it.todo('changelog admin routes — placeholder for future tests');
