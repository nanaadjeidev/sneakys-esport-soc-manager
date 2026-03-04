import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';

let ctx;
let userId;
let teamId;

beforeAll(async () => {
  ctx = await createTestApp();
  const user = await ctx.pool.query('SELECT user_id FROM "User" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
  const team = await ctx.pool.query('SELECT team_id FROM team LIMIT 1');
  teamId = team.rows[0]?.team_id;
});

afterAll(async () => {
  await ctx.pool.end();
});

describe('teams routes', () => {
  it('returns team public page', async () => {
    const res = await request(ctx.app).get(`/api/teams/${teamId}`);
    expect(res.status).toBe(200);
    expect(res.body.team).toBeDefined();
    expect(res.body.team.team_id).toBe(teamId);
  });

  it('returns 404 for non-existent team', async () => {
    const res = await request(ctx.app).get('/api/teams/999999');
    expect(res.status).toBe(404);
  });

  it('rejects description update when unauthenticated', async () => {
    const res = await request(ctx.app)
      .put(`/api/teams/${teamId}/description`)
      .send({ description: 'A great team' });
    expect(res.status).toBe(401);
  });

  it('rejects description update when not captain', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .put(`/api/teams/${teamId}/description`)
      .send({ description: 'A great team' });
    // userId is not captain of this team — expect 403
    expect([403, 404]).toContain(res.status);
    await authed.pool.end();
  });

  it('rejects description over 500 characters when captain', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    // Make the user the captain of the team
    await authed.pool.query('UPDATE team SET captain_id = $1 WHERE team_id = $2', [userId, teamId]);
    const res = await request(authed.app)
      .put(`/api/teams/${teamId}/description`)
      .send({ description: 'x'.repeat(501) });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('updates description when captain', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    await authed.pool.query('UPDATE team SET captain_id = $1 WHERE team_id = $2', [userId, teamId]);
    const res = await request(authed.app)
      .put(`/api/teams/${teamId}/description`)
      .send({ description: 'Test description' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('rejects report when unauthenticated', async () => {
    const res = await request(ctx.app)
      .post(`/api/teams/${teamId}/report`)
      .send({ reason: 'spam' });
    expect(res.status).toBe(401);
  });

  it('rejects report with invalid reason', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/teams/${teamId}/report`)
      .send({ reason: 'invalid_reason' });
    expect(res.status).toBe(400);
    await authed.pool.end();
  });

  it('submits a valid report', async () => {
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/teams/${teamId}/report`)
      .send({ reason: 'spam', description: 'Spamming the board' });
    // 200 on first run, 409 if team was already reported in a previous run
    expect([200, 409]).toContain(res.status);
    await authed.pool.end();
  });

  it('returns 409 when reporting the same team twice', async () => {
    // Ensure a report exists first
    await ctx.pool.query(
      `INSERT INTO platform_report (report_type, target_id, reported_by, reason)
       VALUES ('team', $1, $2, 'spam') ON CONFLICT DO NOTHING`,
      [teamId, userId]
    );
    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app)
      .post(`/api/teams/${teamId}/report`)
      .send({ reason: 'spam' });
    expect(res.status).toBe(409);
    await authed.pool.end();
  });

  it('removes team logo when captain', async () => {
    // Make sneaky captain so requireCaptain passes
    await ctx.pool.query('UPDATE team SET captain_id = $1 WHERE team_id = $2', [userId, teamId]);

    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).delete(`/api/teams/${teamId}/logo`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    await authed.pool.end();
  });

  it('returns 401 for logo delete when unauthenticated', async () => {
    const res = await request(ctx.app).delete(`/api/teams/${teamId}/logo`);
    expect(res.status).toBe(401);
  });

  it('returns scrim_history for authenticated team member', async () => {
    // Ensure sneaky is in the team roster
    await ctx.pool.query('UPDATE team SET captain_id = $1 WHERE team_id = $2', [userId, teamId]);
    const existing = await ctx.pool.query(
      'SELECT 1 FROM teamuser WHERE team_id = $1 AND user_id = $2', [teamId, userId]
    );
    if (existing.rows.length === 0) {
      await ctx.pool.query(
        'INSERT INTO teamuser (team_id, user_id, is_active) VALUES ($1, $2, TRUE)',
        [teamId, userId]
      );
    } else {
      await ctx.pool.query(
        'UPDATE teamuser SET is_active = TRUE WHERE team_id = $1 AND user_id = $2',
        [teamId, userId]
      );
    }

    const authed = await createTestApp({ testSessionUserId: userId });
    const res = await request(authed.app).get(`/api/teams/${teamId}`);
    expect(res.status).toBe(200);
    expect(res.body.is_member).toBe(true);
    expect(Array.isArray(res.body.scrim_history)).toBe(true);
    await authed.pool.end();
  });
});
