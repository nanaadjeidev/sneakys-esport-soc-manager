/**
 * Test factory helpers for database fixture creation.
 * These helpers reduce boilerplate in committee and trial test files.
 */

/**
 * Creates a trial session in the database.
 * @param {import('pg').Pool} pool 
 * @param {string} uniId 
 * @param {string} userId 
 * @param {string} gameId 
 * @param {object} overrides 
 * @returns {Promise<number>}
 */
export async function createTrial(pool, uniId, userId, gameId, overrides = {}) {
  const title = overrides.title ?? 'Factory Trial';
  const status = overrides.status ?? 'open';
  
  const res = await pool.query(
    'INSERT INTO trialsession (uni_id, game_id, title, status, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING trial_session_id',
    [uniId, gameId, title, status, userId]
  );
  return res.rows[0].trial_session_id;
}

/**
 * Cleans up a trial session and its signups.
 * @param {import('pg').Pool} pool 
 * @param {number} trialSessionId 
 */
export async function cleanupTrial(pool, trialSessionId) {
  await pool.query('DELETE FROM trialsignup WHERE trial_session_id = $1', [trialSessionId]);
  await pool.query('DELETE FROM trialsession WHERE trial_session_id = $1', [trialSessionId]);
}

/**
 * Creates a trial signup in the database.
 * @param {import('pg').Pool} pool 
 * @param {number} trialSessionId 
 * @param {string} userId 
 * @param {object} overrides 
 * @returns {Promise<number>}
 */
export async function createSignup(pool, trialSessionId, userId, overrides = {}) {
  const status = overrides.status ?? 'pending';
  const customResponses = overrides.custom_responses ?? '{}';
  const playerName = overrides.player_name ?? 'Test Player';
  const playerEmail = overrides.player_email ?? 'testplayer@example.com';

  const res = await pool.query(
    'INSERT INTO trialsignup (trial_session_id, user_id, status, custom_responses, player_name, player_email) VALUES ($1, $2, $3, $4, $5, $6) RETURNING signup_id',
    [trialSessionId, userId, status, JSON.stringify(customResponses), playerName, playerEmail]
  );
  return res.rows[0].signup_id;
}

/**
 * Creates a welfare ticket in the database.
 * @param {import('pg').Pool} pool 
 * @param {string} uniId 
 * @param {string} reporterId 
 * @param {object} overrides 
 * @returns {Promise<number>}
 */
export async function createWelfareTicket(pool, uniId, reporterId, overrides = {}) {
  const subject = overrides.subject ?? 'Test Welfare Subject';
  const description = overrides.description ?? 'Test welfare description content';
  const status = overrides.status ?? 'open';
  const urgency = overrides.urgency ?? 'low';
  const category = overrides.category ?? 'other';
  const ticketRef = overrides.ticket_ref ?? `REF-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

  const res = await pool.query(
    'INSERT INTO welfare_ticket (uni_id, reporter_id, subject, description, status, urgency, category, ticket_ref) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ticket_id',
    [uniId, reporterId, subject, description, status, urgency, category, ticketRef]
  );
  return res.rows[0].ticket_id;
}

/**
 * Creates a committee role in the database.
 * @param {import('pg').Pool} pool 
 * @param {string} uniId 
 * @param {object} overrides 
 * @returns {Promise<number>}
 */
export async function createCommitteeRole(pool, uniId, overrides = {}) {
  const name = overrides.name ?? `Test Role ${Date.now()}`;
  const isPresident = overrides.is_president ?? false;
  const roleOrder = overrides.role_order ?? 99;
  const res = await pool.query(
    `INSERT INTO committeerole (uni_id, role_name, is_president, role_order)
     VALUES ($1, $2, $3, $4) RETURNING role_id`,
    [uniId, name, isPresident, roleOrder]
  );
  return res.rows[0].role_id;
}

/**
 * Assigns a committee role to a user.
 * @param {import('pg').Pool} pool 
 * @param {string} userId 
 * @param {number} roleId 
 */
export async function assignCommitteeRole(pool, userId, roleId) {
  await pool.query(
    `INSERT INTO usercommitteerole (user_id, role_id, is_active)
     VALUES ($1, $2, TRUE)
     ON CONFLICT DO NOTHING`,
    [userId, roleId]
  );
}

/**
 * Creates a test user in the database.
 * @param {import('pg').Pool} pool 
 * @param {string} uniId 
 * @param {object} overrides 
 * @returns {Promise<string>}
 */
export async function createTestUser(pool, uniId, overrides = {}) {
  const username = overrides.username ?? `testuser_${Date.now()}`;
  const email = overrides.email ?? `${username}@test.example.com`;
  const res = await pool.query(
    `INSERT INTO "User" (username, display_name, university_email, personal_email, uni_id)
     VALUES ($1, $1, $2, $2, $3) RETURNING user_id`,
    [username, email, uniId]
  );
  return res.rows[0].user_id;
}
