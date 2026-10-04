import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';
import { cleanupTrial } from '../../helpers/factories.js';

let authed;
let userId;
let uniId;
let splatoonId;
let demoId;

beforeAll(async () => {
  authed = await createTestApp();
  const user = await authed.pool.query('SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']);
  userId = user.rows[0].user_id;
  uniId = user.rows[0].uni_id;

  const role = await authed.pool.query('SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = TRUE LIMIT 1', [uniId]);
  await authed.pool.query('DELETE FROM usercommitteerole WHERE user_id = $1 AND role_id = $2', [userId, role.rows[0].role_id]);
  await authed.pool.query('INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE)', [userId, role.rows[0].role_id]);

  const game = await authed.pool.query("SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'");
  splatoonId = game.rows[0].game_id;

  await authed.pool.end();
  authed = await createTestApp({ testSessionUserId: userId });
});

afterAll(async () => {
  if (demoId) await cleanupTrial(authed.pool, demoId);
  await authed.pool.end();
});

describe('server-side demo trials', () => {
  it('creates a demo for the chosen game with synthetic players', async () => {
    const res = await request(authed.app)
      .post(`/api/committee/${uniId}/trials/demo`)
      .send({ game_id: splatoonId, player_count: 8 });
    expect(res.status).toBe(201);
    demoId = res.body.trial_session_id;

    const row = await authed.pool.query('SELECT is_demo, game_id, jsonb_array_length(demo_players) AS n FROM TrialSession WHERE trial_session_id = $1', [demoId]);
    expect(row.rows[0]).toEqual({ is_demo: true, game_id: splatoonId, n: 8 });
  });

  it('serves the chosen game, not Overwatch 2, on the pre-trial page', async () => {
    const res = await request(authed.app).get(`/api/committee/${uniId}/trials/${demoId}/pre-trial`);
    expect(res.status).toBe(200);
    expect(res.body.trial).toMatchObject({ game_name: 'Splatoon 3', is_demo: true });
    expect(res.body.signups).toHaveLength(8);
  });

  it('never stores Discord channel config when a demo is started', async () => {
    const res = await request(authed.app)
      .post(`/api/committee/${uniId}/trials/${demoId}/start`)
      .send({
        lobby_count: 1,
        max_rounds: 3,
        discord_guild_id: '900000000000000001',
        discord_category_id: '900000000000000002',
        discord_staging_voice_id: '900000000000000003',
        discord_announcements_channel_id: '900000000000000004',
      });
    expect(res.status).toBe(200);

    const row = await authed.pool.query(
      `SELECT status, discord_guild_id, discord_category_id, discord_staging_voice_id, discord_announcements_channel_id
       FROM TrialSession WHERE trial_session_id = $1`,
      [demoId]
    );
    expect(row.rows[0]).toEqual({
      status: 'in_progress',
      discord_guild_id: null,
      discord_category_id: null,
      discord_staging_voice_id: null,
      discord_announcements_channel_id: null,
    });
  });

  it('flags the live session as a demo and serves its synthetic players', async () => {
    const res = await request(authed.app).get(`/api/committee/${uniId}/trials/session/${demoId}/active`);
    expect(res.status).toBe(200);
    expect(res.body.trial).toMatchObject({ game: 'Splatoon 3', is_demo: true });
    expect(res.body.availablePlayers).toHaveLength(8);
  });
});
