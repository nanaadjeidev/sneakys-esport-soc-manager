import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../../helpers/app.js';
import { createTestUser } from '../../helpers/factories.js';

let ctx;
let userId;
let uniId;
let presidentRoleId;
let gameId;
let teamId;
let otherUserId;

beforeAll(async () => {
  ctx = await createTestApp();
  
  // Get uni and sneaky
  const uni = await ctx.pool.query('SELECT uni_id FROM university LIMIT 1');
  uniId = uni.rows[0].uni_id;

  const user = await ctx.pool.query('SELECT user_id FROM \"User\" WHERE username = $1', ['sneaky']);
  userId = user.rows[0].user_id;

  const game = await ctx.pool.query('SELECT game_id FROM game LIMIT 1');
  gameId = game.rows[0].game_id;

  const role = await ctx.pool.query('SELECT role_id FROM CommitteeRole WHERE is_president = TRUE LIMIT 1');
  presidentRoleId = role.rows[0]?.role_id;

  if (userId && presidentRoleId) {
    await ctx.pool.query('DELETE FROM usercommitteerole WHERE user_id = $1 AND role_id = $2', [userId, presidentRoleId]);
    await ctx.pool.query('INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE)', [userId, presidentRoleId]);
  }

  // Create a test team
  const teamRes = await ctx.pool.query(
    `INSERT INTO team (uni_id, game_id, team_name, team_type, is_active) VALUES ($1, $2, $3, 'student', TRUE) RETURNING team_id`,
    [uniId, gameId, 'Test Team']
  );
  teamId = teamRes.rows[0].team_id;

  // Create another user for team management tests
  otherUserId = await createTestUser(ctx.pool, uniId);
});

afterAll(async () => {
  if (teamId) {
    await ctx.pool.query('DELETE FROM teamuser WHERE team_id = $1', [teamId]);
    await ctx.pool.query('DELETE FROM team_pending_invite WHERE team_id = $1', [teamId]);
    await ctx.pool.query('DELETE FROM team WHERE team_id = $1', [teamId]);
  }
  if (otherUserId) {
    await ctx.pool.query('DELETE FROM "User" WHERE user_id = $1', [otherUserId]);
  }
  await ctx.pool.end();
});

describe('Committee Teams Domain', () => {
  describe('auth boundaries', () => {
    const protectedRoutes = [
      ['GET', `/api/committee/UNI_ID/teams`],
      ['POST', `/api/committee/UNI_ID/teams`, [400, 401]],
      ['PUT', `/api/committee/UNI_ID/teams/TEAM_ID`, [400, 401]],
      ['GET', `/api/committee/UNI_ID/teams/TEAM_ID/players`],
      ['POST', `/api/committee/UNI_ID/teams/TEAM_ID/players`, [400, 401]],
      ['DELETE', `/api/committee/UNI_ID/teams/TEAM_ID/players/USER_ID`],
      ['PUT', `/api/committee/UNI_ID/teams/TEAM_ID/captain`],
      ['PUT', `/api/committee/UNI_ID/teams/TEAM_ID/discord-role`, [400, 401]],
      ['PUT', `/api/committee/UNI_ID/teams/TEAM_ID/scrim-channel`, [400, 401]],
      ['PUT', `/api/committee/UNI_ID/teams/TEAM_ID/scrim-notifications`, [400, 401]],
      ['GET', `/api/committee/UNI_ID/teams/TEAM_ID/pending-invites`],
      ['POST', `/api/committee/UNI_ID/teams/TEAM_ID/pending-invites`, [400, 401]],
      ['DELETE', `/api/committee/UNI_ID/teams/TEAM_ID/pending-invites/1`],
      ['GET', `/api/committee/UNI_ID/team-categories`],
      ['POST', `/api/committee/UNI_ID/team-categories`, [400, 401]],
    ];

    it.each(protectedRoutes)('%s %s → 401 unauthenticated', async (method, route, expected = 401) => {
      const actualRoute = route
        .replace('UNI_ID', uniId)
        .replace('TEAM_ID', teamId)
        .replace('USER_ID', userId);
      const res = await request(ctx.app)[method.toLowerCase()](actualRoute);
      expect([expected].flat()).toContain(res.status);
    });
  });

  describe('GET /:uni_id/teams', () => {
    it('returns teams array (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/teams`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.teams)).toBe(true);
      await authed.pool.end();
    });
  });

  describe('POST /:uni_id/teams', () => {
    it('creates a team (201)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/teams`)
        .send({
          team_name: 'New Squad',
          game_id: gameId,
          team_type: 'student',
          is_casual: false
        });
      expect(res.status).toBe(201);
      expect(res.body.team.team_name).toBe('New Squad');
      // Cleanup
      await ctx.pool.query('DELETE FROM team WHERE team_id = $1', [res.body.team.team_id]);
      await authed.pool.end();
    });

    it('returns 400 on invalid body', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/teams`)
        .send({ team_name: '' });
      expect(res.status).toBe(400);
      await authed.pool.end();
    });
  });

  describe('PUT /:uni_id/teams/:team_id', () => {
    it('updates team details (200)', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/teams/${teamId}`)
        .send({
          team_name: 'Updated Name',
          nse_link: 'https://nse.gg/teams/test',
          nuel_link: null
        });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });

  describe('Team Players management', () => {
    it('POST /teams/:id/players adds a player', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/teams/${teamId}/players`)
        .send({ user_id: otherUserId, player_role: 'Sub' });
      expect(res.status).toBe(201);
      await authed.pool.end();
    });

    it('GET /teams/:id/players returns players', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/teams/${teamId}/players`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.players)).toBe(true);
      expect(res.body.players.some(p => p.user_id === otherUserId)).toBe(true);
      await authed.pool.end();
    });

    it('DELETE /teams/:id/players/:user_id removes a player', async () => {
      // POST auto-sets first player as captain; clear it so DELETE can proceed
      await ctx.pool.query('UPDATE team SET captain_id = NULL WHERE team_id = $1', [teamId]);
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).delete(`/api/committee/${uniId}/teams/${teamId}/players/${otherUserId}`);
      expect(res.status).toBe(200);
      await authed.pool.end();
    });

    it('DELETE /teams/:id/players/:user_id fails for captain', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      // Make sneaky the captain
      await ctx.pool.query('UPDATE team SET captain_id = $1 WHERE team_id = $2', [userId, teamId]);
      const res = await request(authed.app).delete(`/api/committee/${uniId}/teams/${teamId}/players/${userId}`);
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('captain');
      await authed.pool.end();
    });
  });

  describe('Captain management', () => {
    it('PUT /teams/:id/captain updates captain', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/teams/${teamId}/captain`)
        .send({ user_id: otherUserId });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });

  describe('Discord and Scrim config', () => {
    it('PUT /teams/:id/discord-role updates role', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/teams/${teamId}/discord-role`)
        .send({ discord_role_id: '123456789', discord_role_guild_id: '987654321' });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });

    it('PUT /teams/:id/scrim-channel updates channel', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/teams/${teamId}/scrim-channel`)
        .send({ scrim_channel_id: '1122334455' });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });

    it('PUT /teams/:id/scrim-notifications updates config', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .put(`/api/committee/${uniId}/teams/${teamId}/scrim-notifications`)
        .send({
          scrim_notifications: {
            open_requests: true,
            incoming_challenges: false
          }
        });
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });

  describe('Pending Invites', () => {
    let inviteId;
    it('POST /teams/:id/pending-invites creates invite', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/teams/${teamId}/pending-invites`)
        .send({ discord_username: 'new_pro_player#1234' });
      expect(res.status).toBe(201);
      await authed.pool.end();
    });

    it('GET /teams/:id/pending-invites returns invites', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/teams/${teamId}/pending-invites`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.invites)).toBe(true);
      inviteId = res.body.invites[0]?.id;
      await authed.pool.end();
    });

    it('DELETE /teams/:id/pending-invites/:invite_id removes invite', async () => {
      if (!inviteId) return;
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).delete(`/api/committee/${uniId}/teams/${teamId}/pending-invites/${inviteId}`);
      expect(res.status).toBe(200);
      await authed.pool.end();
    });
  });

  describe('Team Categories (Legacy/Cross-file coverage)', () => {
    it('GET /team-categories returns array', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app).get(`/api/committee/${uniId}/team-categories`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.categories)).toBe(true);
      await authed.pool.end();
    });

    it('POST /team-categories creates a category', async () => {
      const authed = await createTestApp({ testSessionUserId: userId });
      const res = await request(authed.app)
        .post(`/api/committee/${uniId}/team-categories`)
        .send({ name: 'Test Category', game_id: gameId });
      expect(res.status).toBe(200);
      expect(res.body.category).toBeDefined();
      await authed.pool.end();
    });
  });
});
