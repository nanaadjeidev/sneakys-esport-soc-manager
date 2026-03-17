import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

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

  it('rate limits trial signups to 5 per window', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    
    // Clean up any existing trial for this game/uni first to avoid constraint violation
    await authed.pool.query('DELETE FROM TrialSignup WHERE trial_session_id IN (SELECT trial_session_id FROM TrialSession WHERE uni_id = $1 AND game_id = $2)', [uniId, gameId]);
    await authed.pool.query('DELETE FROM TrialSession WHERE uni_id = $1 AND game_id = $2', [uniId, gameId]);

    // Create new trial
    const trial = await authed.pool.query(
      `INSERT INTO TrialSession (uni_id, game_id, title, status, created_by)
       VALUES ($1, $2, 'Rate Limit Trial', 'open', $3)
       RETURNING trial_session_id`,
      [uniId, gameId, userId]
    );
    const newTrialId = trial.rows[0].trial_session_id;

    for (let i = 0; i < 5; i++) {
      const iterAuth = await createTestApp({ testSessionUserId: userId });
      // Change user to avoid 409
      await iterAuth.pool.query('INSERT INTO "User" (username, university_email, display_name, uni_id) VALUES ($1, $2, $3, $4)', [`rl_user_${i}`, `rl_${i}@myport.ac.uk`, `RL User ${i}`, uniId]);
      const iterUser = await iterAuth.pool.query('SELECT user_id FROM "User" WHERE username = $1', [`rl_user_${i}`]);
      const iterApp = await createTestApp({ testSessionUserId: iterUser.rows[0].user_id });
      
      const res = await request(iterApp.app)
        .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
        .set('x-forwarded-for', '1.2.3.4')
        .send({ custom_responses: {} });
        
      // For this test we don't care if it returns 201 or 409 as long as it's not 429
      expect(res.status).not.toBe(429);
      await iterAuth.pool.end();
      await iterApp.pool.end();
    }

    const iterAuth = await createTestApp({ testSessionUserId: userId });
    const res = await request(iterAuth.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '1.2.3.4')
      .send({ custom_responses: {} });

    expect(res.status).toBe(429);
    expect(res.body.error).toBe('Too many signup attempts');
    
    await authed.pool.query('DELETE FROM TrialSignup WHERE trial_session_id = $1', [newTrialId]);
    await authed.pool.query('DELETE FROM TrialSession WHERE trial_session_id = $1', [newTrialId]);
    await authed.pool.query('DELETE FROM "User" WHERE username LIKE $1', ['rl_user_%']);

    // Restore the shared trial session so subsequent tests can use trialSessionId
    const restored = await authed.pool.query(
      `INSERT INTO TrialSession (uni_id, game_id, title, status, created_by)
       VALUES ($1, $2, 'Test Trial', 'open', $3)
       RETURNING trial_session_id`,
      [uniId, gameId, userId]
    );
    trialSessionId = restored.rows[0].trial_session_id;

    await iterAuth.pool.end();
    await authed.pool.end();
  });

  it('signs up with custom_responses data', async () => {
    const customUser = await ctx.pool.query(
      'INSERT INTO "User" (username, university_email, display_name, uni_id) VALUES ($1, $2, $3, $4) RETURNING user_id',
      ['custom_user', 'custom@myport.ac.uk', 'Custom User', uniId]
    );
    const customUserId = customUser.rows[0].user_id;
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
    
    await authed.pool.query('DELETE FROM TrialSignup WHERE user_id = $1', [customUserId]);
    await authed.pool.query('DELETE FROM "User" WHERE user_id = $1', [customUserId]);
    await authed.pool.end();
  });

  it('returns 404 when no open trial session is found (effectively closed session)', async () => {
    // Close the current trial
    await ctx.pool.query("UPDATE TrialSession SET status = 'closed' WHERE trial_session_id = $1", [trialSessionId]);

    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '10.0.0.2')
      .send({ custom_responses: {} });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('No active trial');

    // Restore the trial
    await ctx.pool.query("UPDATE TrialSession SET status = 'open' WHERE trial_session_id = $1", [trialSessionId]);
    await authed.pool.end();
  });

  it('returns 400 when signup deadline has passed', async () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 1);

    await ctx.pool.query('UPDATE TrialSession SET signup_deadline = $1 WHERE trial_session_id = $2', [pastDate, trialSessionId]);

    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/trials/public/${urlSlug}/${gameName}/signup`)
      .set('x-forwarded-for', '10.0.0.3')
      .send({ custom_responses: {} });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Signup deadline passed');

    await ctx.pool.query('UPDATE TrialSession SET signup_deadline = NULL WHERE trial_session_id = $1', [trialSessionId]);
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
});

describe('GET /api/trials/games/:game_id/characters - invalid ID', () => {
  it('returns 500 for non-numeric game_id', async () => {
    const res = await request(ctx.app).get('/api/trials/games/not-a-number/characters');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Failed to fetch characters');
  });
});
