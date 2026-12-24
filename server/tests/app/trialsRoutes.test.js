import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';
import { sendEmailIfPreferred, buildTrialSignupConfirmationEmail } from '../../utils/email.js';

vi.mock('../../utils/email.js', () => ({
  sendEmailIfPreferred: vi.fn(),
  buildTrialSignupConfirmationEmail: vi.fn(() => ({ subject: 'test', html: '<p>test</p>' })),
}));

vi.mock('express-rate-limit', () => {
  const createLimiter = (options) => {
    const hits = new Map();
    return (req, res, next) => {
      const key = options.keyGenerator ? options.keyGenerator(req, res) : req.ip;
      const currentHits = (hits.get(key) || 0) + 1;
      hits.set(key, currentHits);
      if (currentHits > options.max) {
        return res.status(429).json(options.message);
      }
      next();
    };
  };
  return {
    default: vi.fn().mockImplementation(createLimiter),
    rateLimit: vi.fn().mockImplementation(createLimiter),
  };
});

let ctx, userId, uniId, gameId, trialSessionId;
const urlSlug = 'university-of-portsmouth';
const gameName = 'valorant';
let userCounter = 0;
const createdUserIds = [];

async function createUser(prefix, overrides = {}) {
  userCounter += 1;
  const username = overrides.username || `${prefix}_${userCounter}`;
  const universityEmail = Object.prototype.hasOwnProperty.call(overrides, 'universityEmail')
    ? overrides.universityEmail
    : `${username}@myport.ac.uk`;
  const personalEmail = Object.prototype.hasOwnProperty.call(overrides, 'personalEmail')
    ? overrides.personalEmail
    : null;
  const displayName = overrides.displayName || `${prefix} ${userCounter}`;
  const targetUniId = overrides.uniId || uniId;

  const res = await ctx.pool.query(
    `INSERT INTO "User" (username, university_email, personal_email, display_name, uni_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING user_id`,
    [username, universityEmail, personalEmail, displayName, targetUniId]
  );

  const createdUserId = res.rows[0].user_id;
  createdUserIds.push(createdUserId);
  return createdUserId;
}

beforeAll(async () => {
  ctx = await createTestApp();

  const user = await ctx.pool.query('SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
  uniId = user.rows[0]?.uni_id;

  const game = await ctx.pool.query('SELECT game_id FROM Game WHERE LOWER(game_name) = $1', [gameName]);
  gameId = game.rows[0]?.game_id;

  // Create an open trial session for the tests
  const trial = await ctx.pool.query(
    `INSERT INTO TrialSession (uni_id, game_id, title, status, created_by)
     VALUES ($1, $2, 'Test Trial Session', 'open', $3)
     RETURNING trial_session_id`,
    [uniId, gameId, userId]
  );
  trialSessionId = trial.rows[0].trial_session_id;
});

afterAll(async () => {
  if (trialSessionId) {
    await ctx.pool.query('DELETE FROM TrialSignup WHERE trial_session_id = $1', [trialSessionId]);
    await ctx.pool.query('DELETE FROM TrialSession WHERE trial_session_id = $1', [trialSessionId]);
  }
  if (createdUserIds.length > 0) {
    await ctx.pool.query('DELETE FROM TrialSignup WHERE user_id = ANY($1)', [createdUserIds]);
    await ctx.pool.query('DELETE FROM TrialSession WHERE created_by = ANY($1)', [createdUserIds]);
    await ctx.pool.query('DELETE FROM TrialTemplate WHERE created_by = ANY($1)', [createdUserIds]);
    await ctx.pool.query('DELETE FROM "User" WHERE user_id = ANY($1)', [createdUserIds]);
  }
  await ctx.pool.end();
});

describe('GET /api/trials/games/:game_id/characters', () => {
  it('returns characters for a game', async () => {
    const res = await request(ctx.app).get(`/api/trials/games/${gameId}/characters`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.characters)).toBe(true);
  });

  it('returns empty array for unknown game_id', async () => {
    const res = await request(ctx.app).get('/api/trials/games/99999/characters');
    expect(res.status).toBe(200);
    expect(res.body.characters).toHaveLength(0);
  });
});

describe('GET /api/trials/games/:game_id/ranks', () => {
  it('returns ranks for a game', async () => {
    const res = await request(ctx.app).get(`/api/trials/games/${gameId}/ranks`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.ranks)).toBe(true);
  });

  it('returns empty array for unknown game_id', async () => {
    const res = await request(ctx.app).get('/api/trials/games/99999/ranks');
    expect(res.status).toBe(200);
    expect(res.body.ranks).toHaveLength(0);
  });
});

describe('GET /api/trials/public/:url_slug/:game_name', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).get(`/api/trials/public/${urlSlug}/${gameName}`);
    expect(res.status).toBe(401);
  });

  it('returns 404 for unknown university slug', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/trials/public/not-a-real-uni/valorant');
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('returns 404 for unknown game name', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/trials/public/${urlSlug}/not-a-real-game`);
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('returns active trial info when authenticated', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/trials/public/${urlSlug}/${gameName}`);
    expect(res.status).toBe(200);
    expect(res.body.trial).toBeDefined();
    expect(res.body.trial.trial_session_id).toBe(trialSessionId);
    await authed.pool.end();
  });

  it('returns 400 when the active trial signup deadline has passed', async () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 1);
    await ctx.pool.query('UPDATE TrialSession SET signup_deadline = $1 WHERE trial_session_id = $2', [pastDate, trialSessionId]);

    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/trials/public/${urlSlug}/${gameName}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Trial signup closed');

    await ctx.pool.query('UPDATE TrialSession SET signup_deadline = NULL WHERE trial_session_id = $1', [trialSessionId]);
    await authed.pool.end();
  });

  it('returns 400 when the active trial is full', async () => {
    await ctx.pool.query('UPDATE TrialSession SET max_signups = 1 WHERE trial_session_id = $1', [trialSessionId]);

    const fillerUserId = await createUser('full_trial_get');
    await ctx.pool.query(
      `INSERT INTO TrialSignup (trial_session_id, player_name, player_email, user_id, preferred_contact, discord_username, custom_responses, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [trialSessionId, 'Full Trial User', 'full_trial_get@myport.ac.uk', fillerUserId, 'discord', 'full_trial_get', '{}', 'pending']
    );

    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/trials/public/${urlSlug}/${gameName}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Trial is full');

    await ctx.pool.query('DELETE FROM TrialSignup WHERE trial_session_id = $1', [trialSessionId]);
    await ctx.pool.query('UPDATE TrialSession SET max_signups = NULL WHERE trial_session_id = $1', [trialSessionId]);
    await authed.pool.end();
  });
});

describe('POST /api/trials/public/:url_slug/:game_name/signup', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .send({});
    expect(res.status).toBe(401);
  });

  it('returns 404 for unknown university slug', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post('/api/trials/public/not-a-real-uni/valorant/signup')
      .send({});
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('returns 404 for unknown game name', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/not-a-real-game/signup`)
      .send({});
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('returns 404 when the session user does not exist', async () => {
    const authed = await createTestApp({ testSessionUserId: 999999 });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .send({});

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('User not found');
    await authed.pool.end();
  });

  it('returns 403 when the user has no email address', async () => {
    const noEmailUserId = await createUser('no_email', { universityEmail: null, personalEmail: null });
    const authed = await createTestApp({ testSessionUserId: noEmailUserId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Email required');
    expect(res.body.code).toBe('email_required');
    await authed.pool.end();
  });

  it('signs up for a trial successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .send({ custom_responses: {} });
    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('returns 409 when already signed up', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .send({ custom_responses: {} });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already signed up/i);
    await authed.pool.end();
  });

  it('rate limits trial signups to 15 per window per authenticated user', async () => {
    const rateUser = await ctx.pool.query(
      'INSERT INTO "User" (username, university_email, display_name, uni_id) VALUES ($1, $2, $3, $4) RETURNING user_id',
      ['rate_limit_user', 'ratelimit@myport.ac.uk', 'Rate Limit User', uniId]
    );
    const rateUserId = rateUser.rows[0].user_id;
    const authed = await createTestApp({ testSessionUserId: rateUserId });
    
    // Clean up any existing trial for this game/uni first to avoid constraint violation
    await authed.pool.query('DELETE FROM TrialSignup WHERE trial_session_id IN (SELECT trial_session_id FROM TrialSession WHERE uni_id = $1 AND game_id = $2)', [uniId, gameId]);
    await authed.pool.query('DELETE FROM TrialSession WHERE uni_id = $1 AND game_id = $2', [uniId, gameId]);

    // Create new trial
    const trial = await authed.pool.query(
      `INSERT INTO TrialSession (uni_id, game_id, title, status, created_by)
       VALUES ($1, $2, 'Rate Limit Trial', 'open', $3)
       RETURNING trial_session_id`,
      [uniId, gameId, rateUserId]
    );
    const newTrialId = trial.rows[0].trial_session_id;

    for (let i = 0; i < 15; i++) {
      const res = await request(authed.app)
        .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
        .set('x-forwarded-for', `1.2.3.${i + 1}`)
        .send({ custom_responses: {} });
        
      // The first request may create the signup; later ones may hit duplicate protection.
      expect(res.status).not.toBe(429);
    }

    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '9.9.9.9')
      .send({ custom_responses: {} });

    expect(res.status).toBe(429);
    expect(res.body.error).toBe('Too many signup attempts');
    
    await authed.pool.query('DELETE FROM TrialSignup WHERE trial_session_id = $1', [newTrialId]);
    await authed.pool.query('DELETE FROM TrialSession WHERE trial_session_id = $1', [newTrialId]);
    await authed.pool.query('DELETE FROM "User" WHERE user_id = $1', [rateUserId]);

    // Restore the shared trial session so subsequent tests can use trialSessionId
    const restored = await authed.pool.query(
      `INSERT INTO TrialSession (uni_id, game_id, title, status, created_by)
       VALUES ($1, $2, 'Test Trial', 'open', $3)
       RETURNING trial_session_id`,
      [uniId, gameId, userId]
    );
    trialSessionId = restored.rows[0].trial_session_id;

    await authed.pool.end();
  });

  it('signs up with custom_responses data', async () => {
    const customUserId = await createUser('custom_user', { username: 'custom_user', displayName: 'Custom User' });
    const authed = await createTestApp({ testSessionUserId: customUserId });
    
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '10.0.0.1')
      .send({
        custom_responses: {
          'How did you hear about us': 'Discord',
          'Experience level': 'Intermediate'
        }
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('stores rank_id and custom responses and triggers the confirmation email flow', async () => {
    vi.mocked(sendEmailIfPreferred).mockClear();
    vi.mocked(buildTrialSignupConfirmationEmail).mockClear();

    const rankedUserId = await createUser('ranked_signup');
    const authed = await createTestApp({ testSessionUserId: rankedUserId });
    const rankRes = await ctx.pool.query('SELECT rank_id FROM GameRank WHERE game_id = $1 ORDER BY rank_order ASC LIMIT 1', [gameId]);
    const rankId = rankRes.rows[0].rank_id;

    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '10.0.0.11')
      .send({
        rank_id: rankId,
        custom_responses: {
          availability: 'Evenings',
        }
      });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('pending');

    const signup = await ctx.pool.query(
      'SELECT rank_id, custom_responses FROM TrialSignup WHERE user_id = $1 ORDER BY signup_id DESC LIMIT 1',
      [rankedUserId]
    );
    expect(signup.rows[0].rank_id).toBe(rankId);
    expect(signup.rows[0].custom_responses).toEqual({ availability: 'Evenings' });
    expect(sendEmailIfPreferred).toHaveBeenCalledTimes(1);
    const emailFactory = vi.mocked(sendEmailIfPreferred).mock.calls[0][3];
    expect(typeof emailFactory).toBe('function');
    const emailPayload = emailFactory();
    expect(buildTrialSignupConfirmationEmail).toHaveBeenCalledTimes(1);
    expect(emailPayload).toEqual({ subject: 'test', html: '<p>test</p>' });

    await authed.pool.end();
  });

  it('auto-accepts a signup when auto_accept is enabled', async () => {
    await ctx.pool.query('UPDATE TrialSession SET auto_accept = TRUE WHERE trial_session_id = $1', [trialSessionId]);
    const autoAcceptUserId = await createUser('auto_accept');
    const authed = await createTestApp({ testSessionUserId: autoAcceptUserId });

    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '10.0.0.12')
      .send({ custom_responses: {} });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('accepted');
    expect(res.body.on_waitlist).toBe(false);

    await ctx.pool.query('UPDATE TrialSession SET auto_accept = FALSE WHERE trial_session_id = $1', [trialSessionId]);
    await authed.pool.end();
  });

  it('returns 400 when a non-premium university trial is full', async () => {
    await ctx.pool.query('UPDATE University SET is_premium = FALSE WHERE uni_id = $1', [uniId]);
    await ctx.pool.query('UPDATE TrialSession SET max_signups = 1 WHERE trial_session_id = $1', [trialSessionId]);

    const fillerUserId = await createUser('free_full_filler');
    await ctx.pool.query(
      `INSERT INTO TrialSignup (trial_session_id, player_name, player_email, user_id, preferred_contact, discord_username, custom_responses, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [trialSessionId, 'Free Full Filler', 'free_full_filler@myport.ac.uk', fillerUserId, 'discord', 'free_full_filler', '{}', 'pending']
    );

    const fullUserId = await createUser('free_full_attempt');
    const authed = await createTestApp({ testSessionUserId: fullUserId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '10.0.0.13')
      .send({ custom_responses: {} });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Trial is full');

    await ctx.pool.query('DELETE FROM TrialSignup WHERE trial_session_id = $1', [trialSessionId]);
    await ctx.pool.query('UPDATE TrialSession SET max_signups = NULL WHERE trial_session_id = $1', [trialSessionId]);
    await authed.pool.end();
  });

  it('adds a signup to the waitlist when a premium university trial is full', async () => {
    await ctx.pool.query('UPDATE University SET is_premium = TRUE WHERE uni_id = $1', [uniId]);
    await ctx.pool.query('UPDATE TrialSession SET max_signups = 1 WHERE trial_session_id = $1', [trialSessionId]);

    const fillerUserId = await createUser('premium_waitlist_filler');
    await ctx.pool.query(
      `INSERT INTO TrialSignup (trial_session_id, player_name, player_email, user_id, preferred_contact, discord_username, custom_responses, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [trialSessionId, 'Premium Full Filler', 'premium_waitlist_filler@myport.ac.uk', fillerUserId, 'discord', 'premium_waitlist_filler', '{}', 'pending']
    );

    const waitlistUserId = await createUser('premium_waitlist');
    const authed = await createTestApp({ testSessionUserId: waitlistUserId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '10.0.0.14')
      .send({ custom_responses: {} });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('waitlist');
    expect(res.body.on_waitlist).toBe(true);

    await ctx.pool.query('DELETE FROM TrialSignup WHERE trial_session_id = $1', [trialSessionId]);
    await ctx.pool.query('UPDATE TrialSession SET max_signups = NULL WHERE trial_session_id = $1', [trialSessionId]);
    await ctx.pool.query('UPDATE University SET is_premium = FALSE WHERE uni_id = $1', [uniId]);
    await authed.pool.end();
  });

  it('returns 404 when no open trial session is found (effectively closed session)', async () => {
    // Close the current trial
    await ctx.pool.query("UPDATE TrialSession SET status = 'closed' WHERE trial_session_id = $1", [trialSessionId]);

    const closedUser = await ctx.pool.query(
      'INSERT INTO "User" (username, university_email, display_name, uni_id) VALUES ($1, $2, $3, $4) RETURNING user_id',
      ['closed_trial_user', 'closed@myport.ac.uk', 'Closed Trial User', uniId]
    );
    const closedUserId = closedUser.rows[0].user_id;
    const authed = await createTestApp({ testSessionUserId: closedUserId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '10.0.0.2')
      .send({ custom_responses: {} });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('No active trial');

    // Restore the trial
    await ctx.pool.query("UPDATE TrialSession SET status = 'open' WHERE trial_session_id = $1", [trialSessionId]);
    await authed.pool.query('DELETE FROM "User" WHERE user_id = $1', [closedUserId]);
    await authed.pool.end();
  });

  it('returns 400 when signup deadline has passed', async () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 1);

    await ctx.pool.query('UPDATE TrialSession SET signup_deadline = $1 WHERE trial_session_id = $2', [pastDate, trialSessionId]);

    const deadlineUser = await ctx.pool.query(
      'INSERT INTO "User" (username, university_email, display_name, uni_id) VALUES ($1, $2, $3, $4) RETURNING user_id',
      ['deadline_user', 'deadline@myport.ac.uk', 'Deadline User', uniId]
    );
    const deadlineUserId = deadlineUser.rows[0].user_id;
    const authed = await createTestApp({ testSessionUserId: deadlineUserId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '10.0.0.3')
      .send({ custom_responses: {} });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Signup deadline passed');

    await ctx.pool.query('UPDATE TrialSession SET signup_deadline = NULL WHERE trial_session_id = $1', [trialSessionId]);
    await authed.pool.query('DELETE FROM "User" WHERE user_id = $1', [deadlineUserId]);
    await authed.pool.end();
  });

  it('validates main_characters in custom_responses (new format)', async () => {
    const chars = await ctx.pool.query('SELECT character_id FROM GameCharacter WHERE game_id = $1 AND is_active = TRUE LIMIT 2', [gameId]);
    if (chars.rows.length >= 2) {
      const charIds = chars.rows.map(r => r.character_id);
      
      // Use a new user to avoid 409 from previous tests
      const charUser = await ctx.pool.query(
        'INSERT INTO "User" (username, university_email, display_name, uni_id) VALUES ($1, $2, $3, $4) RETURNING user_id',
        ['char_user', 'char@myport.ac.uk', 'Char User', uniId]
      );
      const charUserId = charUser.rows[0].user_id;
      const authed = await createTestApp({ testSessionUserId: charUserId });
      
      // Invalid main_character_id (not in list)
      const res = await request(authed.app)
        .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
        .set('x-forwarded-for', '10.0.0.4')
        .send({
          custom_responses: {
            main_characters: {
              character_ids: [charIds[0]],
              main_character_id: charIds[1]
            }
          }
        });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Invalid main character');

      await authed.pool.query('DELETE FROM "User" WHERE user_id = $1', [charUserId]);
      await authed.pool.end();
    }
  });

  it('rejects malformed main_characters payloads', async () => {
    const invalidUserId = await createUser('invalid_chars_shape');
    const authed = await createTestApp({ testSessionUserId: invalidUserId });

    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '10.0.0.5')
      .send({
        custom_responses: {
          main_characters: { foo: 'bar' }
        }
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid character selection');
    await authed.pool.end();
  });

  it('rejects empty main_characters selections', async () => {
    const emptyCharsUserId = await createUser('empty_chars');
    const authed = await createTestApp({ testSessionUserId: emptyCharsUserId });

    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '10.0.0.6')
      .send({
        custom_responses: {
          main_characters: []
        }
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/select at least one character/i);
    await authed.pool.end();
  });

  it('rejects character selections from the wrong game', async () => {
    const wrongGameChar = await ctx.pool.query(
      'SELECT character_id FROM GameCharacter WHERE game_id != $1 AND is_active = TRUE LIMIT 1',
      [gameId]
    );
    const wrongCharId = wrongGameChar.rows[0]?.character_id;
    expect(wrongCharId).toBeDefined();

    const wrongGameUserId = await createUser('wrong_game_chars');
    const authed = await createTestApp({ testSessionUserId: wrongGameUserId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '10.0.0.7')
      .send({
        custom_responses: {
          main_characters: [wrongCharId]
        }
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid character selection');
    expect(res.body.message).toMatch(/belong to/i);
    await authed.pool.end();
  });

  it('rejects unknown or inactive characters', async () => {
    const invalidCharUserId = await createUser('invalid_char_id');
    const authed = await createTestApp({ testSessionUserId: invalidCharUserId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '10.0.0.8')
      .send({
        custom_responses: {
          main_characters: [99999999]
        }
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/invalid or inactive/i);
    await authed.pool.end();
  });
});

describe('GET /api/trials/public/:url_slug/:game_name - character_role_mappings', () => {
  it('returns character_role_mappings if present', async () => {
    const mappings = { 'Duelist': ['Jett', 'Phoenix'] };
    await ctx.pool.query('UPDATE TrialSession SET character_role_mappings = $1 WHERE trial_session_id = $2', [JSON.stringify(mappings), trialSessionId]);

    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/trials/public/${urlSlug}/${gameName}`);
    
    expect(res.status).toBe(200);
    expect(res.body.trial.character_role_mappings).toEqual(mappings);

    await ctx.pool.query('UPDATE TrialSession SET character_role_mappings = NULL WHERE trial_session_id = $1', [trialSessionId]);
    await authed.pool.end();
  });

  it('falls back to template character_role_mappings when the session has none', async () => {
    const templateUserId = await createUser('template_owner');
    const templateMappings = { Controller: ['Brimstone', 'Omen'] };
    const template = await ctx.pool.query(
      `INSERT INTO TrialTemplate (template_name, game_id, created_by, character_role_mappings)
       VALUES ($1, $2, $3, $4)
       RETURNING template_id`,
      ['Trials Template Mapping', gameId, templateUserId, JSON.stringify(templateMappings)]
    );

    await ctx.pool.query(
      'UPDATE TrialSession SET template_id = $1, character_role_mappings = NULL WHERE trial_session_id = $2',
      [template.rows[0].template_id, trialSessionId]
    );

    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/trials/public/${urlSlug}/${gameName}`);

    expect(res.status).toBe(200);
    expect(res.body.trial.character_role_mappings).toEqual(templateMappings);

    await ctx.pool.query('UPDATE TrialSession SET template_id = NULL WHERE trial_session_id = $1', [trialSessionId]);
    await ctx.pool.query('DELETE FROM TrialTemplate WHERE template_id = $1', [template.rows[0].template_id]);
    await authed.pool.end();
  });
});

describe('GET /api/trials/games/:game_id/characters - invalid ID', () => {
  it('returns 500 for non-numeric game_id', async () => {
    const res = await request(ctx.app).get('/api/trials/games/not-a-number/characters');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Failed to fetch characters');
  });
});

describe('GET /api/trials/games/:game_id/ranks - invalid ID', () => {
  it('returns 500 for non-numeric game_id', async () => {
    const res = await request(ctx.app).get('/api/trials/games/not-a-number/ranks');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Failed to fetch ranks');
  });
});
