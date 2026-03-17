import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';

describe('event reminder cron', () => {
  let pool;
  let testData = {
    uniId: null,
    userId1: null,
    userId2: null,
    eventId: null,
    reminderId: null,
  };

  beforeAll(async () => {
    const databaseUrl = process.env.TEST_DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('TEST_DATABASE_URL is required to run tests');
    }
    const { Pool } = pg;
    pool = new Pool({ connectionString: databaseUrl });
  });

  afterAll(async () => {
    // Cleanup in reverse FK order
    if (testData.reminderId) await pool.query('DELETE FROM event_reminder WHERE reminder_id = $1', [testData.reminderId]);
    if (testData.eventId) {
       await pool.query('DELETE FROM event_rsvp WHERE event_id = $1', [testData.eventId]);
       await pool.query('DELETE FROM universityevent WHERE event_id = $1', [testData.eventId]);
    }
    if (testData.userId1) {
       await pool.query('DELETE FROM "User" WHERE user_id = $1', [testData.userId1]);
    }
    if (testData.userId2) {
       await pool.query('DELETE FROM "User" WHERE user_id = $1', [testData.userId2]);
    }
    if (testData.uniId) await pool.query('DELETE FROM university WHERE uni_id = $1', [testData.uniId]);
    await pool.end();
  });

  const seedData = async (sent = false, remindInPast = true) => {
    const timestamp = Date.now();
    const suffix = timestamp.toString().slice(-6);
    
    // 1. University
    const uniRes = await pool.query(
      'INSERT INTO university (uni_name, url_slug, email_domain) VALUES ($1, $2, $3) RETURNING uni_id',
      [`Test Uni ${suffix}`, `test-uni-${suffix}`, `test${suffix}.edu`]
    );
    testData.uniId = uniRes.rows[0].uni_id;

    // 2. Users (including required display_name)
    const user1Res = await pool.query(
      'INSERT INTO "User" (discord_id, username, display_name, uni_id) VALUES ($1, $2, $3, $4) RETURNING user_id',
      [`discord1_${suffix}`, `user1_${suffix}`, `Display 1 ${suffix}`, testData.uniId]
    );
    testData.userId1 = user1Res.rows[0].user_id;

    const user2Res = await pool.query(
      'INSERT INTO "User" (discord_id, username, display_name, uni_id) VALUES ($1, $2, $3, $4) RETURNING user_id',
      [`discord2_${suffix}`, `user2_${suffix}`, `Display 2 ${suffix}`, testData.uniId]
    );
    testData.userId2 = user2Res.rows[0].user_id;

    // 3. Event
    const eventRes = await pool.query(
      'INSERT INTO universityevent (uni_id, title, event_date, location) VALUES ($1, $2, NOW() + interval \'1 day\', $3) RETURNING event_id',
      [testData.uniId, `Test Event ${suffix}`, `Test Location ${suffix}`]
    );
    testData.eventId = eventRes.rows[0].event_id;

    // 4. RSVP
    await pool.query('INSERT INTO event_rsvp (event_id, user_id) VALUES ($1, $2)', [testData.eventId, testData.userId1]);
    await pool.query('INSERT INTO event_rsvp (event_id, user_id) VALUES ($1, $2)', [testData.eventId, testData.userId2]);

    // 5. Reminder
    const remindAt = remindInPast ? 'NOW() - interval \'1 hour\'' : 'NOW() + interval \'1 hour\'';
    const reminderRes = await pool.query(
      `INSERT INTO event_reminder (event_id, uni_id, offset_label, remind_at, sent) VALUES ($1, $2, $3, ${remindAt}, $4) RETURNING reminder_id`,
      [testData.eventId, testData.uniId, '1 hour before', sent]
    );
    testData.reminderId = reminderRes.rows[0].reminder_id;
    
    return testData;
  };

  const cleanupData = async () => {
    if (testData.reminderId) await pool.query('DELETE FROM event_reminder WHERE reminder_id = $1', [testData.reminderId]);
    await pool.query('DELETE FROM event_rsvp WHERE event_id = $1', [testData.eventId]);
    if (testData.eventId) await pool.query('DELETE FROM universityevent WHERE event_id = $1', [testData.eventId]);
    if (testData.userId1) await pool.query('DELETE FROM "User" WHERE user_id = $1', [testData.userId1]);
    if (testData.userId2) await pool.query('DELETE FROM "User" WHERE user_id = $1', [testData.userId2]);
    if (testData.uniId) await pool.query('DELETE FROM university WHERE uni_id = $1', [testData.uniId]);
    testData = { uniId: null, userId1: null, userId2: null, eventId: null, reminderId: null };
  };

  const CTE_QUERY = `
    WITH due AS (
      SELECT er.reminder_id, er.event_id, er.uni_id, er.offset_label,
             ue.title AS event_title, ue.event_date, ue.location
      FROM event_reminder er
      JOIN universityevent ue ON ue.event_id = er.event_id
      WHERE er.sent = FALSE AND er.remind_at <= NOW()
      LIMIT 100
    )
    SELECT d.*, ev.user_id
    FROM due d
    JOIN event_rsvp ev ON ev.event_id = d.event_id
  `;

  it('should return two RSVP rows for a due unsent reminder', async () => {
    await seedData(false, true);
    const res = await pool.query(CTE_QUERY);
    
    expect(res.rows.length).toBe(2);
    const userIds = res.rows.map(r => r.user_id);
    expect(userIds).toContain(testData.userId1);
    expect(userIds).toContain(testData.userId2);
    expect(res.rows[0]).toHaveProperty('reminder_id');
    expect(res.rows[0]).toHaveProperty('event_title');
    
    await cleanupData();
  });

  it('should exclude reminders that have already been sent', async () => {
    await seedData(true, true);
    const res = await pool.query(CTE_QUERY);
    expect(res.rows.length).toBe(0);
    await cleanupData();
  });

  it('should exclude reminders with a future remind_at', async () => {
    await seedData(false, false);
    const res = await pool.query(CTE_QUERY);
    expect(res.rows.length).toBe(0);
    await cleanupData();
  });
});
