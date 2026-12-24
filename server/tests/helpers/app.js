import { createApp } from '../../app.js';

export async function createTestApp(options = {}) {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('TEST_DATABASE_URL is required to run tests');
  }

  return createApp({
    databaseUrl,
    enableDiscordBot: false,
    enableCron: false,
    ...options
  });
}
