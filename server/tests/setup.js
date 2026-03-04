import { afterAll, beforeAll } from 'vitest';
import { initTestDb } from './helpers/db.js';

process.env.NODE_ENV = 'test';
process.env.TZ = 'UTC';

if (!process.env.TEST_DATABASE_URL) {
  console.warn('TEST_DATABASE_URL not set. Tests will fail without a Postgres test database.');
}

let dbCleanup = null;

beforeAll(async () => {
  dbCleanup = await initTestDb();
});

afterAll(async () => {
  if (dbCleanup) {
    await dbCleanup();
  }
});
