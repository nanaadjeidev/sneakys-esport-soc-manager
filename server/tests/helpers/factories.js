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
    'INSERT INTO TrialSession (uni_id, game_id, title, status, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING trial_session_id',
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
  await pool.query('DELETE FROM TrialSignup WHERE trial_session_id = $1', [trialSessionId]);
  await pool.query('DELETE FROM TrialSession WHERE trial_session_id = $1', [trialSessionId]);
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

  const res = await pool.query(
    'INSERT INTO TrialSignup (trial_session_id, user_id, status, custom_responses) VALUES ($1, $2, $3, $4) RETURNING signup_id',
    [trialSessionId, userId, status, customResponses]
  );
  return res.rows[0].signup_id;
}

/**
 * Creates a welfare ticket in the database.
 * @param {import('pg').Pool} pool 
 * @param {string} uniId 
 * @param {string} submittedBy 
 * @param {object} overrides 
 * @returns {Promise<number>}
 */
export async function createWelfareTicket(pool, uniId, submittedBy, overrides = {}) {
  const content = overrides.content ?? 'Test welfare content';
  const status = overrides.status ?? 'open';
  const urgency = overrides.urgency ?? 'low';

  const res = await pool.query(
    'INSERT INTO welfare_ticket (uni_id, submitted_by, content, status, urgency) VALUES ($1, $2, $3, $4, $5) RETURNING ticket_id',
    [uniId, submittedBy, content, status, urgency]
  );
  return res.rows[0].ticket_id;
}
