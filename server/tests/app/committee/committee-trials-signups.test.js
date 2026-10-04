import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';
import { createTrial, cleanupTrial, createSignup, createTestUser } from '../../helpers/factories.js';

let ctx;
let userId;
let uniId;
let gameId;
let trialId;
let signupId;
let presidentRoleId;

beforeAll(async () => {
  ctx = await createTestApp();
  
  // Query userId, uniId from seed 'sneaky'
  const user = await ctx.pool.query('SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
  uniId = user.rows[0]?.uni_id;

  // Query presidentRoleId
  const role = await ctx.pool.query('SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = TRUE LIMIT 1', [uniId]);
  presidentRoleId = role.rows[0]?.role_id;

  if (userId && presidentRoleId) {
    // Assign sneaky to president role
    await ctx.pool.query('DELETE FROM usercommitteerole WHERE user_id = $1 AND role_id = $2', [userId, presidentRoleId]);
    await ctx.pool.query('INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE)', [userId, presidentRoleId]);
  }

  // Query gameId for Valorant
  const game = await ctx.pool.query("SELECT game_id FROM game WHERE game_name = $1", ['Valorant']);
  gameId = game.rows[0]?.game_id;

  // Create a trial
  trialId = await createTrial(ctx.pool, uniId, userId, gameId);
  
  // Create a signup
  signupId = await createSignup(ctx.pool, trialId, userId, { player_name: 'Test Player' });
});

afterAll(async () => {
  if (trialId) {
    await cleanupTrial(ctx.pool, trialId);
  }
  await ctx.pool.end();
});

describe('committee-trials-signups', () => {
  const routes = [
    { method: 'get', path: (tid, sid) => `/api/committee/${uniId}/trials/${tid}/signups` },
    { method: 'patch', path: (tid, sid) => `/api/committee/${uniId}/trials/${tid}/signups/${sid}/accept` },
    { method: 'patch', path: (tid, sid) => `/api/committee/${uniId}/trials/${tid}/signups/${sid}/reject` },
    { method: 'patch', path: (tid, sid) => `/api/committee/${uniId}/trials/${tid}/signups/${sid}/no-show` },
    { method: 'get', path: (tid, sid) => `/api/committee/${uniId}/trials/signups/${sid}` },
    { method: 'post', path: (tid, sid) => `/api/committee/${uniId}/trials/signups/${sid}/comments`, expected: [400, 401] },
    { method: 'put', path: (tid, sid) => `/api/committee/${uniId}/trials/signups/${sid}`, expected: [400, 401] },
    { method: 'post', path: (tid, sid) => `/api/committee/${uniId}/trials/${tid}/signups/manual`, expected: [400, 401] },
    { method: 'get', path: (tid) => `/api/committee/${uniId}/trials/${tid}/discord-roles` },
    { method: 'get', path: (tid) => `/api/committee/${uniId}/trials/${tid}/discord-members` },
    { method: 'post', path: (tid) => `/api/committee/${uniId}/trials/${tid}/signups/discord`, expected: [400, 401] },
  ];

  describe('auth boundaries', () => {
    it.each(routes)('$method $path → 401 unauthenticated', async ({ method, path, expected = 401 }) => {
      const res = await request(ctx.app)[method](path(trialId, signupId));
      expect([expected].flat()).toContain(res.status);
    });
  });

  describe('authenticated signup routes', () => {
    let authed;

    beforeAll(async () => {
      authed = await createTestApp({ testSessionUserId: userId });
    });

    afterAll(async () => {
      await authed.pool.end();
    });

    it('GET /:trial_session_id/signups → 200', async () => {
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${trialId}/signups`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('signups');
      expect(res.body).toHaveProperty('stats');
    });

    it('PATCH /:trial_session_id/signups/:signup_id/accept → 200', async () => {
      const res = await request(authed.app).patch(`/api/committee/${uniId}/trials/${trialId}/signups/${signupId}/accept`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('PATCH /:trial_session_id/signups/:signup_id/reject → 200', async () => {
      const res = await request(authed.app).patch(`/api/committee/${uniId}/trials/${trialId}/signups/${signupId}/reject`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('PATCH /:trial_session_id/signups/:signup_id/no-show → 200', async () => {
      const res = await request(authed.app)
        .patch(`/api/committee/${uniId}/trials/${trialId}/signups/${signupId}/no-show`)
        .send({ no_show: true });
      expect(res.status).toBe(200);
      expect(res.body.no_show).toBe(true);
    });

    it('GET /signups/:signup_id → 200', async () => {
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/signups/${signupId}`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('signup');
      expect(res.body).toHaveProperty('comments');
    });

    it('POST /signups/:signup_id/comments → 200', async () => {
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/signups/${signupId}/comments`)
        .send({ comment: 'Test comment' });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('PUT /signups/:signup_id → 200 (rating update)', async () => {
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/trials/signups/${signupId}`)
        .send({ rating: 7 });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('PUT /signups/:signup_id → 200 (status update)', async () => {
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/trials/signups/${signupId}`)
        .send({ status: 'waitlist' });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('POST /:trial_session_id/signups/manual → 201', async () => {
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/${trialId}/signups/manual`)
        .send({
          player_name: 'Manual Player',
          player_email: 'manual@example.com',
          status: 'accepted'
        });
      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body).toHaveProperty('signup_id');
    });
  });

  describe('error conditions', () => {
    let authed;

    beforeAll(async () => {
      authed = await createTestApp({ testSessionUserId: userId });
    });

    afterAll(async () => {
      await authed.pool.end();
    });

    it('returns 404 for non-existent signup', async () => {
      const res = await request(authed.app).get(`/api/committee/${uniId}/trials/signups/999999`);
      expect(res.status).toBe(404);
    });

    it('returns 400 for empty comment', async () => {
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/signups/${signupId}/comments`)
        .send({ comment: '' });
      expect(res.status).toBe(400);
    });

    it('returns 400 for invalid manual signup body', async () => {
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/trials/${trialId}/signups/manual`)
        .send({
          // missing player_name
          player_email: 'invalid'
        });
      expect(res.status).toBe(400);
    });

    it('returns 403 for insufficient permissions (non-committee)', async () => {
      const otherUserId = await createTestUser(authed.pool, uniId);
      const otherAuthed = await createTestApp({ testSessionUserId: otherUserId });
      const res = await request(otherAuthed.app).get(`/api/committee/${uniId}/trials/${trialId}/signups`);
      expect(res.status).toBe(403);

      await otherAuthed.pool.end();
      await authed.pool.query('DELETE FROM "User" WHERE user_id = $1', [otherUserId]);
    });
  });
});

describe('manual signups without a platform account', () => {
  let authed;

  beforeAll(async () => {
    authed = await createTestApp({ testSessionUserId: userId });
  });

  afterAll(async () => {
    await authed.pool.end();
  });

  const manual = (body) => request(authed.app).post(`/api/committee/${uniId}/trials/${trialId}/signups/manual`).send(body);

  it('accepts a Discord-only player with no email', async () => {
    const res = await manual({ player_name: 'Discord Only', discord_username: 'discordonly' });
    expect(res.status).toBe(201);
    const row = await authed.pool.query('SELECT player_email, preferred_contact FROM TrialSignup WHERE signup_id = $1', [res.body.signup_id]);
    expect(row.rows[0]).toEqual({ player_email: null, preferred_contact: 'discord' });
  });

  it('rejects a player with neither email nor Discord username', async () => {
    const res = await manual({ player_name: 'No Contact' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/email or a Discord username/);
  });

  it('returns 409 when the email is already on the trial', async () => {
    expect((await manual({ player_name: 'Dup A', player_email: 'dup-manual@example.com' })).status).toBe(201);
    const res = await manual({ player_name: 'Dup B', player_email: 'dup-manual@example.com' });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already signed up/);
  });
});

describe('adding Discord server members to a trial', () => {
  const GUILD_ID = '900000000000000001';
  const MEMBER_A = '800000000000000001';
  const MEMBER_B = '800000000000000002';
  const BOT_ID = '800000000000000003';
  const UNKNOWN = '800000000000000099';
  const ROLE_VAL = '700000000000000001';

  let authed;
  let originalGuildId;

  function fakeMember(id, username, displayName, roleIds = [], bot = false) {
    return {
      id,
      displayName,
      user: { id, username, globalName: null, bot },
      roles: { cache: new Set(roleIds) },
      displayAvatarURL: () => `https://cdn.example/${id}.png`,
    };
  }

  function fakeBot() {
    const cache = new Map([
      [MEMBER_A, fakeMember(MEMBER_A, 'alpha', 'Alpha', [ROLE_VAL])],
      [MEMBER_B, fakeMember(MEMBER_B, 'bravo', 'Bravo')],
      [BOT_ID, fakeMember(BOT_ID, 'robot', 'Robot', [ROLE_VAL], true)],
    ]);
    const guild = {
      id: GUILD_ID,
      members: {
        cache,
        fetch: async (id) => {
          if (id === undefined) return cache;
          const m = cache.get(id);
          if (!m) throw new Error('Unknown Member');
          return m;
        },
      },
      roles: {
        cache: new Map([[ROLE_VAL, { id: ROLE_VAL, name: 'Valorant', managed: false, hexColor: '#ff0000', position: 2 }]]),
        fetch: async () => undefined,
      },
    };
    return { client: { guilds: { cache: new Map([[GUILD_ID, guild]]) } } };
  }

  beforeAll(async () => {
    authed = await createTestApp({ testSessionUserId: userId });
    const uni = await authed.pool.query('SELECT discord_guild_id FROM University WHERE uni_id = $1', [uniId]);
    originalGuildId = uni.rows[0].discord_guild_id;
    await authed.pool.query('UPDATE University SET discord_guild_id = $1 WHERE uni_id = $2', [GUILD_ID, uniId]);
    await authed.pool.query('UPDATE TrialSession SET discord_guild_id = NULL WHERE trial_session_id = $1', [trialId]);
  });

  afterAll(async () => {
    await authed.pool.query('UPDATE University SET discord_guild_id = $1 WHERE uni_id = $2', [originalGuildId, uniId]);
    await authed.pool.end();
  });

  beforeEach(() => {
    authed.app.locals.discordBot = fakeBot();
  });

  const base = () => `/api/committee/${uniId}/trials/${trialId}`;

  it('returns 503 with an explanation when the bot is offline', async () => {
    authed.app.locals.discordBot = null;
    const res = await request(authed.app).get(`${base()}/discord-members`);
    expect(res.status).toBe(503);
    expect(res.body.error).toMatch(/bot is currently offline/);
  });

  it('lists server roles for the filter', async () => {
    const res = await request(authed.app).get(`${base()}/discord-roles`);
    expect(res.status).toBe(200);
    expect(res.body.roles).toEqual([{ id: ROLE_VAL, name: 'Valorant', color: '#ff0000', position: 2 }]);
  });

  it('lists human members and filters by role', async () => {
    const all = await request(authed.app).get(`${base()}/discord-members`);
    expect(all.status).toBe(200);
    expect(all.body.members.map(m => m.id)).toEqual([MEMBER_A, MEMBER_B]);

    const filtered = await request(authed.app).get(`${base()}/discord-members`).query({ role_id: ROLE_VAL });
    expect(filtered.body.members.map(m => m.id)).toEqual([MEMBER_A]);
  });

  it('rejects a malformed role filter', async () => {
    const res = await request(authed.app).get(`${base()}/discord-members`).query({ role_id: 'not-a-snowflake' });
    expect(res.status).toBe(400);
  });

  it('adds verified members, skips unknown users, and flags them as already added afterwards', async () => {
    const res = await request(authed.app)
      .post(`${base()}/signups/discord`)
      .send({ discord_user_ids: [MEMBER_A, UNKNOWN, BOT_ID], status: 'accepted' });
    expect(res.status).toBe(201);
    expect(res.body.added.map(a => a.discord_user_id)).toEqual([MEMBER_A]);
    expect(res.body.skipped).toEqual([
      { discord_user_id: UNKNOWN, reason: 'not_in_server' },
      { discord_user_id: BOT_ID, reason: 'not_in_server' },
    ]);

    const row = await authed.pool.query(
      'SELECT player_name, player_email, discord_user_id, discord_username, status FROM TrialSignup WHERE signup_id = $1',
      [res.body.added[0].signup_id]
    );
    expect(row.rows[0]).toEqual({ player_name: 'Alpha', player_email: null, discord_user_id: MEMBER_A, discord_username: 'alpha', status: 'accepted' });

    const again = await request(authed.app).post(`${base()}/signups/discord`).send({ discord_user_ids: [MEMBER_A] });
    expect(again.body.added).toEqual([]);
    expect(again.body.skipped).toEqual([{ discord_user_id: MEMBER_A, reason: 'already_added' }]);

    const list = await request(authed.app).get(`${base()}/discord-members`);
    expect(list.body.members.find(m => m.id === MEMBER_A).already_added).toBe(true);
  });

  it('exposes the stored Discord ID on the signups list so trial automation can move the player', async () => {
    const res = await request(authed.app).get(`${base()}/signups`);
    const alpha = res.body.signups.find(s => s.discord_user_id === MEMBER_A);
    expect(alpha.discord_id).toBe(MEMBER_A);
  });

  it('rejects duplicate IDs in one request', async () => {
    const res = await request(authed.app).post(`${base()}/signups/discord`).send({ discord_user_ids: [MEMBER_B, MEMBER_B] });
    expect(res.status).toBe(400);
  });
});
