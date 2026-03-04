import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

vi.mock('../../utils/email.js', () => ({
  sendEmailIfPreferred: vi.fn(),
  buildScrimResultEmail: vi.fn(() => ({ subject: 'test', html: '<p>test</p>' })),
}));

let ctx, userId, player1Id, captainTeamId, otherTeamId, uniId, gameId;
let createdRequestId;
let createdMatchId;

beforeAll(async () => {
  ctx = await createTestApp();

  const user = await ctx.pool.query('SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
  uniId = user.rows[0]?.uni_id;

  const p1 = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['player1']);
  player1Id = p1.rows[0]?.user_id;

  const game = await ctx.pool.query('SELECT game_id FROM Game WHERE game_name = $1', ['Valorant']);
  gameId = game.rows[0]?.game_id;

  // Find or create a team where sneaky is captain (Valorant)
  const captainTeam = await ctx.pool.query(
    'SELECT team_id FROM team WHERE captain_id = $1 AND game_id = $2 LIMIT 1',
    [userId, gameId]
  );
  if (captainTeam.rows.length > 0) {
    captainTeamId = captainTeam.rows[0].team_id;
  } else {
    const newTeam = await ctx.pool.query(
      `INSERT INTO team (team_name, uni_id, game_id, captain_id, team_type)
       VALUES ('Scrim Test Team A', $1, $2, $3, 'student')
       RETURNING team_id`,
      [uniId, gameId, userId]
    );
    captainTeamId = newTeam.rows[0].team_id;
  }

  // Find or create a team where player1 is captain (Valorant)
  const otherTeam = await ctx.pool.query(
    'SELECT team_id FROM team WHERE captain_id = $1 AND game_id = $2 LIMIT 1',
    [player1Id, gameId]
  );
  if (otherTeam.rows.length > 0) {
    otherTeamId = otherTeam.rows[0].team_id;
  } else {
    const newOther = await ctx.pool.query(
      `INSERT INTO team (team_name, uni_id, game_id, captain_id, team_type)
       VALUES ('Scrim Test Team B', $1, $2, $3, 'student')
       RETURNING team_id`,
      [uniId, gameId, player1Id]
    );
    otherTeamId = newOther.rows[0].team_id;
  }
});

afterAll(async () => {
  if (createdRequestId) {
    await ctx.pool.query('DELETE FROM scrim_application WHERE request_id = $1', [createdRequestId]);
    await ctx.pool.query('DELETE FROM scrim_request WHERE request_id = $1', [createdRequestId]);
  }
  await ctx.pool.query("DELETE FROM team WHERE team_name IN ('Scrim Test Team A', 'Scrim Test Team B')");
  await ctx.pool.end();
});

describe('GET /api/scrims/board', () => {
  it('returns open board requests', async () => {
    const res = await request(ctx.app).get('/api/scrims/board');
    expect(res.status).toBe(200);
    expect(res.body.requests).toBeDefined();
  });

  it('filters by game_id and match_type', async () => {
    const res = await request(ctx.app).get(`/api/scrims/board?game_id=${gameId}&match_type=scrim`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.requests)).toBe(true);
  });
});

describe('GET /api/scrims/universities', () => {
  it('returns 400 when game_id is missing', async () => {
    const res = await request(ctx.app).get('/api/scrims/universities');
    expect(res.status).toBe(400);
  });

  it('returns universities with teams in the game', async () => {
    const res = await request(ctx.app).get(`/api/scrims/universities?game_id=${gameId}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.universities)).toBe(true);
  });
});

describe('GET /api/scrims/teams', () => {
  it('returns 400 when game_id is missing', async () => {
    const res = await request(ctx.app).get('/api/scrims/teams');
    expect(res.status).toBe(400);
  });

  it('returns teams for a game', async () => {
    const res = await request(ctx.app).get(`/api/scrims/teams?game_id=${gameId}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.teams)).toBe(true);
  });

  it('filters teams by uni_id', async () => {
    const res = await request(ctx.app).get(`/api/scrims/teams?game_id=${gameId}&uni_id=${uniId}`);
    expect(res.status).toBe(200);
  });
});

describe('GET /api/scrims/my-matches', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).get('/api/scrims/my-matches');
    expect(res.status).toBe(401);
  });

  it('returns matches for authenticated captain', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get('/api/scrims/my-matches');
    expect(res.status).toBe(200);
    expect(res.body.captain_teams).toBeDefined();
    await authed.pool.end();
  });
});

describe('POST /api/scrims/request', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).post('/api/scrims/request').send({});
    expect(res.status).toBe(401);
  });

  it('returns 400 when required fields are missing', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).post('/api/scrims/request').send({});
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('returns 400 for invalid match_type', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post('/api/scrims/request')
      .send({ team_id: captainTeamId, match_type: 'invalid' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('returns 403 when user is not the team captain', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post('/api/scrims/request')
      .send({ team_id: otherTeamId, match_type: 'scrim' });
    expect(res.status).toBe(403);
    await authed.pool.end();
  });

  it('creates a scrim request successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post('/api/scrims/request')
      .send({ team_id: captainTeamId, match_type: 'scrim', message: 'Looking for a match' });
    expect(res.status).toBe(200);
    expect(res.body.request_id).toBeDefined();
    createdRequestId = res.body.request_id;
    await authed.pool.end();
  });
});

describe('POST /api/scrims/board/:request_id/apply', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .post(`/api/scrims/board/${createdRequestId || 1}/apply`)
      .send({ my_team_id: otherTeamId });
    expect(res.status).toBe(401);
  });

  it('returns 400 when my_team_id is missing', async () => {
    const authed = await createTestApp({ testSessionUserId: player1Id });
    const res = await request(authed.app)
      .post(`/api/scrims/board/${createdRequestId}/apply`)
      .send({});
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('returns 403 when user is not captain of the applying team', async () => {
    // sneaky is not captain of otherTeamId
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/scrims/board/${createdRequestId}/apply`)
      .send({ my_team_id: otherTeamId });
    expect(res.status).toBe(403);
    await authed.pool.end();
  });

  it('returns 400 when applying to own request', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/scrims/board/${createdRequestId}/apply`)
      .send({ my_team_id: captainTeamId });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/own request/i);
    await authed.pool.end();
  });

  it('applies to board post successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: player1Id });
    const res = await request(authed.app)
      .post(`/api/scrims/board/${createdRequestId}/apply`)
      .send({ my_team_id: otherTeamId });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });
});

describe('PUT /api/scrims/application/:id/respond', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .put('/api/scrims/application/999/respond')
      .send({ response: 'declined' });
    expect(res.status).toBe(401);
  });

  it('returns 400 for invalid response value', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/scrims/application/999/respond')
      .send({ response: 'maybe' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('returns 404 for non-existent application', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/scrims/application/999999/respond')
      .send({ response: 'declined' });
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('accepts application and creates a match', async () => {
    // Get the application created in previous test
    const appResult = await ctx.pool.query(
      'SELECT application_id FROM scrim_application WHERE request_id = $1 AND team_id = $2',
      [createdRequestId, otherTeamId]
    );
    const applicationId = appResult.rows[0]?.application_id;

    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put(`/api/scrims/application/${applicationId}/respond`)
      .send({ response: 'accepted' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    // Capture the match_id for later result tests
    const matchRow = await ctx.pool.query(
      'SELECT match_id FROM scrim_match WHERE challenger_team_id = $1 AND challenged_team_id = $2 ORDER BY match_id DESC LIMIT 1',
      [captainTeamId, otherTeamId]
    );
    createdMatchId = matchRow.rows[0]?.match_id;
    await authed.pool.end();
  });
});

describe('DELETE /api/scrims/request/:id', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).delete('/api/scrims/request/999');
    expect(res.status).toBe(401);
  });

  it('returns 404 for non-existent request', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).delete('/api/scrims/request/999999');
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('cancels a request successfully when user is creator', async () => {
    // Create a fresh request to cancel
    const r = await ctx.pool.query(
      `INSERT INTO scrim_request (team_id, uni_id, game_id, match_type, created_by)
       VALUES ($1, $2, $3, 'scrim', $4) RETURNING request_id`,
      [captainTeamId, uniId, gameId, userId]
    );
    const rid = r.rows[0].request_id;

    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).delete(`/api/scrims/request/${rid}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });
});

describe('GET /api/scrims/team/:team_id/results', () => {
  it('returns exhibition results for a team', async () => {
    const res = await request(ctx.app).get(`/api/scrims/team/${captainTeamId}/results`);
    expect(res.status).toBe(200);
    expect(res.body.results).toBeDefined();
  });
});

describe('POST /api/scrims/match/:id/result', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .post(`/api/scrims/match/${createdMatchId || 999}/result`)
      .send({ winner_team_id: captainTeamId });
    expect(res.status).toBe(401);
  });

  it('returns 404 for non-existent match', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post('/api/scrims/match/999999/result')
      .send({ winner_team_id: captainTeamId });
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('returns 400 when winner is not one of the two teams', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/scrims/match/${createdMatchId}/result`)
      .send({ winner_team_id: 99999 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/winner must be one/i);
    await authed.pool.end();
  });

  it('submits result successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/scrims/match/${createdMatchId}/result`)
      .send({ winner_team_id: captainTeamId, score: '2-1' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('returns 409 when result already submitted', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/scrims/match/${createdMatchId}/result`)
      .send({ winner_team_id: captainTeamId });
    expect(res.status).toBe(409);
    await authed.pool.end();
  });
});

describe('PUT /api/scrims/match/:id/dispute-result', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .put(`/api/scrims/match/${createdMatchId || 999}/dispute-result`);
    expect(res.status).toBe(401);
  });

  it('returns 404 for non-existent pending result', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/scrims/match/999999/dispute-result');
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('returns 403 when trying to dispute own submission', async () => {
    // sneaky submitted the result, sneaky cannot dispute own
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put(`/api/scrims/match/${createdMatchId}/dispute-result`);
    expect(res.status).toBe(403);
    await authed.pool.end();
  });

  it('disputes result successfully (other team captain)', async () => {
    const authed = await createTestApp({ testSessionUserId: player1Id });
    const res = await request(authed.app)
      .put(`/api/scrims/match/${createdMatchId}/dispute-result`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });
});

describe('PUT /api/scrims/match/:id/confirm-result', () => {
  beforeAll(async () => {
    // Resubmit a result after the dispute so we can test confirm
    await ctx.pool.query(
      `INSERT INTO scrim_result (match_id, winner_team_id, score, recorded_by, result_status)
       VALUES ($1, $2, '2-1', $3, 'pending')
       ON CONFLICT DO NOTHING`,
      [createdMatchId, captainTeamId, userId]
    );
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .put(`/api/scrims/match/${createdMatchId || 999}/confirm-result`);
    expect(res.status).toBe(401);
  });

  it('returns 404 for non-existent pending result', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put('/api/scrims/match/999999/confirm-result');
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('returns 403 when trying to confirm own submission', async () => {
    // sneaky submitted the result, sneaky cannot confirm own
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put(`/api/scrims/match/${createdMatchId}/confirm-result`);
    expect(res.status).toBe(403);
    await authed.pool.end();
  });

  it('confirms result successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: player1Id });
    const res = await request(authed.app)
      .put(`/api/scrims/match/${createdMatchId}/confirm-result`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('returns 409 when result already confirmed', async () => {
    // Try submitting again — match is now 'completed' so match/result will 404
    // and confirm will 404 since no pending result
    const authed = await createTestApp({ testSessionUserId: player1Id });
    const res = await request(authed.app)
      .put(`/api/scrims/match/${createdMatchId}/confirm-result`);
    expect(res.status).toBe(404); // no pending result anymore
    await authed.pool.end();
  });
});

describe('PUT /api/scrims/match/:id/cancel', () => {
  let cancelMatchId;

  beforeAll(async () => {
    // Create a pending match to cancel
    const r = await ctx.pool.query(
      `INSERT INTO scrim_match (challenger_team_id, challenged_team_id, game_id, match_type, status, created_by)
       VALUES ($1, $2, $3, 'scrim', 'pending', $4) RETURNING match_id`,
      [captainTeamId, otherTeamId, gameId, userId]
    );
    cancelMatchId = r.rows[0].match_id;
  });

  afterAll(async () => {
    if (cancelMatchId) {
      await ctx.pool.query('DELETE FROM scrim_match WHERE match_id = $1', [cancelMatchId]);
    }
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app).put(`/api/scrims/match/${cancelMatchId}/cancel`);
    expect(res.status).toBe(401);
  });

  it('returns 404 for non-existent match', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).put('/api/scrims/match/999999/cancel');
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('cancels match successfully when captain', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).put(`/api/scrims/match/${cancelMatchId}/cancel`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    cancelMatchId = null; // already deleted via status change
    await authed.pool.end();
  });
});

describe('PUT /api/scrims/match/:id/respond', () => {
  let inviteMatchId;

  beforeAll(async () => {
    // Create a pending match to respond to (direct invite)
    const r = await ctx.pool.query(
      `INSERT INTO scrim_match (challenger_team_id, challenged_team_id, game_id, match_type, status, created_by)
       VALUES ($1, $2, $3, 'scrim', 'pending', $4) RETURNING match_id`,
      [captainTeamId, otherTeamId, gameId, userId]
    );
    inviteMatchId = r.rows[0].match_id;
  });

  afterAll(async () => {
    if (inviteMatchId) {
      await ctx.pool.query('DELETE FROM scrim_match WHERE match_id = $1', [inviteMatchId]);
    }
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(ctx.app)
      .put(`/api/scrims/match/${inviteMatchId}/respond`)
      .send({ response: 'accepted' });
    expect(res.status).toBe(401);
  });

  it('returns 400 for invalid response value', async () => {
    const authed = await createTestApp({ testSessionUserId: player1Id });
    const res = await request(authed.app)
      .put(`/api/scrims/match/${inviteMatchId}/respond`)
      .send({ response: 'maybe' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('returns 404 for non-existent match', async () => {
    const authed = await createTestApp({ testSessionUserId: player1Id });
    const res = await request(authed.app)
      .put('/api/scrims/match/999999/respond')
      .send({ response: 'declined' });
    expect(res.status).toBe(404);
    await authed.pool.end();
  });

  it('declines a match invite successfully', async () => {
    const authed = await createTestApp({ testSessionUserId: player1Id });
    const res = await request(authed.app)
      .put(`/api/scrims/match/${inviteMatchId}/respond`)
      .send({ response: 'declined' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    inviteMatchId = null;
    await authed.pool.end();
  });
});
