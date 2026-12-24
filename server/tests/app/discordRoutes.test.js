import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.js';
import { createTrial, cleanupTrial } from '../helpers/factories.js';

vi.mock('../../utils/discord.js', () => ({
  getValidDiscordToken: vi.fn().mockResolvedValue('mock-token'),
  getUserGuilds: vi.fn().mockResolvedValue([
    { id: 'guild-123', permissions: '0x20', name: 'Test Guild' },
    { id: 'cguild-123', permissions: '0x20', name: 'Committee Guild' },
  ]),
}));

let ctx;
let authedApp;
let otherAuthedApp;
let userId;
let otherUserId;
let uniId;
let presidentRoleId;
let gameId;

beforeAll(async () => {
  ctx = await createTestApp();
  
  // Seed 'sneaky' user
  const user = await ctx.pool.query('SELECT user_id, uni_id FROM "User" WHERE username = $1', ['sneaky']);
  userId = user.rows[0]?.user_id;
  uniId = user.rows[0]?.uni_id;

  // Get president role
  const role = await ctx.pool.query(
    'SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = TRUE LIMIT 1',
    [uniId]
  );
  presidentRoleId = role.rows[0]?.role_id;

  if (presidentRoleId) {
    await ctx.pool.query(
      'INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE) ON CONFLICT DO NOTHING',
      [userId, presidentRoleId]
    );
  }

  authedApp = await createTestApp({ testSessionUserId: userId });

  // Other user (non-president committee member)
  const otherRole = await ctx.pool.query(
    'SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = FALSE LIMIT 1',
    [uniId]
  );
  const otherRoleId = otherRole.rows[0]?.role_id;
  
  const otherUserRes = await ctx.pool.query(
    "INSERT INTO \"User\" (username, display_name, university_email, personal_email, uni_id) VALUES ($1, $2, $3, $3, $4) RETURNING user_id",
    ['other_comm', 'Other Committee', 'other@myport.ac.uk', uniId]
  );
  otherUserId = otherUserRes.rows[0].user_id;
  
  if (otherRoleId) {
    await ctx.pool.query(
      'INSERT INTO usercommitteerole (user_id, role_id, is_active) VALUES ($1, $2, TRUE)',
      [otherUserId, otherRoleId]
    );
  }
  otherAuthedApp = await createTestApp({ testSessionUserId: otherUserId });

  const game = await ctx.pool.query('SELECT game_id FROM Game LIMIT 1');
  gameId = game.rows[0]?.game_id;

  // Set up mock bot structure
  authedApp.app.locals.discordBot = {
    client: {
      guilds: {
        cache: {
          get: vi.fn(),
          has: vi.fn(),
        }
      },
      channels: {
        fetch: vi.fn()
      }
    },
    getFeature: vi.fn()
  };
  
  // Share bot mock across apps
  otherAuthedApp.app.locals.discordBot = authedApp.app.locals.discordBot;
});

afterAll(async () => {
  // Reset University link
  await ctx.pool.query('UPDATE University SET discord_guild_id = NULL WHERE uni_id = $1', [uniId]);
  
  // Cleanup other user
  await ctx.pool.query('DELETE FROM usercommitteerole WHERE user_id = $1', [otherUserId]);
  await ctx.pool.query('DELETE FROM "User" WHERE user_id = $1', [otherUserId]);
  
  await ctx.pool.end();
  await authedApp.pool.end();
  await otherAuthedApp.pool.end();
});

describe('discord routes', () => {
  describe('GET /api/committee/:uni_id/discord/status', () => {
    it('rejects unauthenticated', async () => {
      const res = await request(ctx.app).get(`/api/committee/${uniId}/discord/status`);
      expect(res.status).toBe(401);
    });

    it('returns status for committee member, linked: false when no guild_id set', async () => {
      await ctx.pool.query('UPDATE University SET discord_guild_id = NULL WHERE uni_id = $1', [uniId]);
      const res = await request(authedApp.app).get(`/api/committee/${uniId}/discord/status`);
      expect(res.status).toBe(200);
      expect(res.body.linked).toBe(false);
    });

    it('returns guild info when bot present and linked', async () => {
      await ctx.pool.query("UPDATE University SET discord_guild_id = 'guild-123' WHERE uni_id = $1", [uniId]);
      
      authedApp.app.locals.discordBot.client.guilds.cache.get.mockReturnValue({
        id: 'guild-123',
        name: 'Mock Guild',
        iconURL: () => 'mock-icon'
      });

      const res = await request(authedApp.app).get(`/api/committee/${uniId}/discord/status`);
      expect(res.status).toBe(200);
      expect(res.body.linked).toBe(true);
      expect(res.body.guild.name).toBe('Mock Guild');
    });
  });

  describe('GET /api/committee/:uni_id/discord/bot-invite-url', () => {
    it('returns invite URL', async () => {
      const originalClientId = process.env.DISCORD_CLIENT_ID;
      process.env.DISCORD_CLIENT_ID = '12345';
      const res = await request(authedApp.app).get(`/api/committee/${uniId}/discord/bot-invite-url`);
      expect(res.status).toBe(200);
      expect(res.body.inviteUrl).toContain('12345');
      process.env.DISCORD_CLIENT_ID = originalClientId;
    });
  });

  describe('GET /api/committee/:uni_id/discord/roles', () => {
    it('returns roles array', async () => {
      authedApp.app.locals.discordBot.client.guilds.cache.get.mockReturnValue({
        roles: {
          fetch: vi.fn().mockResolvedValue(true),
          cache: new Map([
            ['role-1', { id: 'role-1', name: 'Role 1', hexColor: '#000000', position: 2, managed: false }],
            ['everyone', { id: 'everyone', name: '@everyone', managed: false, position: 1 }]
          ])
        }
      });

      const res = await request(authedApp.app).get(`/api/committee/${uniId}/discord/roles`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.roles)).toBe(true);
      expect(res.body.roles.some(r => r.name === 'Role 1')).toBe(true);
      expect(res.body.roles.some(r => r.name === '@everyone')).toBe(false);
    });
  });

  describe('GET /api/committee/:uni_id/discord/events', () => {
    it('returns events array', async () => {
      authedApp.app.locals.discordBot.client.guilds.cache.get.mockReturnValue({
        scheduledEvents: {
          fetch: vi.fn().mockResolvedValue(new Map([
            ['event-1', { id: 'event-1', name: 'Test Event', scheduledStartAt: new Date(), status: 1 }]
          ]))
        }
      });

      const res = await request(authedApp.app).get(`/api/committee/${uniId}/discord/events`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.events)).toBe(true);
      expect(res.body.events[0].name).toBe('Test Event');
    });
  });

  describe('PUT /api/committee/:uni_id/discord/defaults', () => {
    it('updates defaults', async () => {
      const res = await request(authedApp.app)
        .put(`/api/committee/${uniId}/discord/defaults`)
        .send({
          categoryId: 'cat-1',
          stagingVoiceId: 'voice-1',
          announcementsId: 'ann-1',
          announcement_channel_ids: ['ch-1']
        });
      expect(res.status).toBe(200);
      
      const uni = await ctx.pool.query('SELECT discord_default_category_id FROM University WHERE uni_id = $1', [uniId]);
      expect(uni.rows[0].discord_default_category_id).toBe('cat-1');
    });
  });

  describe('DELETE /api/committee/:uni_id/discord/link', () => {
    it('unlinks guild', async () => {
      await ctx.pool.query("UPDATE University SET discord_guild_id = 'guild-123' WHERE uni_id = $1", [uniId]);
      const res = await request(authedApp.app).delete(`/api/committee/${uniId}/discord/link`);
      expect(res.status).toBe(200);
      
      const uni = await ctx.pool.query('SELECT discord_guild_id FROM University WHERE uni_id = $1', [uniId]);
      expect(uni.rows[0].discord_guild_id).toBeNull();
    });
  });

  describe('POST /api/committee/:uni_id/discord/notify-unsigned', () => {
    it('rejects non-president', async () => {
      const res = await request(otherAuthedApp.app).post(`/api/committee/${uniId}/discord/notify-unsigned`);
      expect(res.status).toBe(403);
    });

    it('notifies unsigned members', async () => {
      // Setup mapped role
      await ctx.pool.query(
        "UPDATE CommitteeRole SET discord_role_id = 'role-123' WHERE role_id = $1",
        [presidentRoleId]
      );
      await ctx.pool.query("UPDATE University SET discord_guild_id = 'guild-123' WHERE uni_id = $1", [uniId]);

      const mockMember = {
        user: { bot: false },
        roles: { cache: new Map([['role-123', { id: 'role-123' }]]) },
        send: vi.fn().mockResolvedValue(true)
      };

      authedApp.app.locals.discordBot.client.guilds.cache.get.mockReturnValue({
        members: {
          fetch: vi.fn().mockResolvedValue(new Map([['user-missing', mockMember]]))
        }
      });

      const res = await request(authedApp.app).post(`/api/committee/${uniId}/discord/notify-unsigned`);
      expect(res.status).toBe(200);
      expect(res.body.notified).toBe(1);
      expect(mockMember.send).toHaveBeenCalled();
      expect(mockMember.send).toHaveBeenCalledWith(
        expect.stringContaining(process.env.PLATFORM_URL || 'sneakyunihub.com')
      );
    });
  });

  describe('POST /api/committee/:uni_id/discord/link', () => {
    it('links a guild', async () => {
      authedApp.app.locals.discordBot.client.guilds.cache.has.mockReturnValue(true);
      authedApp.app.locals.discordBot.client.guilds.cache.get.mockReturnValue({
        id: 'guild-123',
        name: 'New Guild',
        iconURL: () => null
      });

      const res = await request(authedApp.app)
        .post(`/api/committee/${uniId}/discord/link`)
        .send({ guild_id: 'guild-123' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const uni = await ctx.pool.query('SELECT discord_guild_id FROM University WHERE uni_id = $1', [uniId]);
      expect(uni.rows[0].discord_guild_id).toBe('guild-123');
    });

    it('returns bot_not_in_guild with invite URL pre-scoped to the selected guild', async () => {
      const originalClientId = process.env.DISCORD_CLIENT_ID;
      process.env.DISCORD_CLIENT_ID = 'test-client-id';

      authedApp.app.locals.discordBot.client.guilds.cache.has.mockReturnValue(false);

      const res = await request(authedApp.app)
        .post(`/api/committee/${uniId}/discord/link`)
        .send({ guild_id: 'guild-123' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('bot_not_in_guild');
      expect(res.body.inviteUrl).toContain('guild_id=guild-123');
      expect(res.body.inviteUrl).toContain('test-client-id');

      process.env.DISCORD_CLIENT_ID = originalClientId;
    });
  });

  describe('GET /api/committee/:uni_id/discord/channels', () => {
    it('returns channels', async () => {
      authedApp.app.locals.discordBot.client.guilds.cache.get.mockReturnValue({
        channels: {
          fetch: vi.fn().mockResolvedValue(true),
          cache: new Map([
            ['cat-1', { id: 'cat-1', name: 'Category 1', type: 4 }],
            ['voice-1', { id: 'voice-1', name: 'Voice 1', type: 2, parentId: 'cat-1' }],
            ['text-1', { id: 'text-1', name: 'Text 1', type: 0, parentId: 'cat-1' }]
          ])
        }
      });

      const res = await request(authedApp.app).get(`/api/committee/${uniId}/discord/channels`);
      expect(res.status).toBe(200);
      expect(res.body.categories).toHaveLength(1);
      expect(res.body.voiceChannels).toHaveLength(1);
    });
  });

  describe('Trial specific routes', () => {
    let trialId;
    
    beforeAll(async () => {
      trialId = await createTrial(ctx.pool, uniId, userId, gameId, { status: 'in_progress' });
    });
    
    afterAll(async () => {
      await cleanupTrial(ctx.pool, trialId);
    });

    it('sets trial category', async () => {
      const res = await request(authedApp.app)
        .put(`/api/committee/${uniId}/discord/trials/${trialId}/set-category`)
        .send({ categoryId: 'new-cat-123' });
      
      expect(res.status).toBe(200);
      const trial = await ctx.pool.query('SELECT discord_category_id FROM TrialSession WHERE trial_session_id = $1', [trialId]);
      expect(trial.rows[0].discord_category_id).toBe('new-cat-123');
    });

    it('sets trial staging', async () => {
      const res = await request(authedApp.app)
        .put(`/api/committee/${uniId}/discord/trials/${trialId}/set-staging`)
        .send({ stagingVoiceId: 'new-staging-123' });
      
      expect(res.status).toBe(200);
      const trial = await ctx.pool.query('SELECT discord_staging_voice_id FROM TrialSession WHERE trial_session_id = $1', [trialId]);
      expect(trial.rows[0].discord_staging_voice_id).toBe('new-staging-123');
    });
  });
  
  describe('Message hiding', () => {
    it('hides and unhides messages', async () => {
      // Hide
      const hideRes = await request(authedApp.app)
        .post(`/api/committee/${uniId}/discord/hide-message`)
        .send({ channel_id: 'ch-1', message_id: 'msg-1' });
      expect(hideRes.status).toBe(200);
      
      const hidden = await ctx.pool.query('SELECT * FROM discord_hidden_message WHERE message_id = $1', ['msg-1']);
      expect(hidden.rows).toHaveLength(1);
      
      // Unhide
      const unhideRes = await request(authedApp.app)
        .delete(`/api/committee/${uniId}/discord/hide-message/msg-1`);
      expect(unhideRes.status).toBe(200);
      
      const hiddenAfter = await ctx.pool.query('SELECT * FROM discord_hidden_message WHERE message_id = $1', ['msg-1']);
      expect(hiddenAfter.rows).toHaveLength(0);
    });
  });

  describe('Committee guild link', () => {
    it('links committee guild (premium)', async () => {
      await ctx.pool.query('UPDATE University SET is_premium = TRUE WHERE uni_id = $1', [uniId]);

      authedApp.app.locals.discordBot.client.guilds.cache.has.mockReturnValue(true);
      authedApp.app.locals.discordBot.client.guilds.cache.get.mockReturnValue({
        id: 'cguild-123',
        name: 'Committee Guild',
        iconURL: () => null
      });

      const res = await request(authedApp.app)
        .post(`/api/committee/${uniId}/discord/committee-link`)
        .send({ guild_id: 'cguild-123' });

      expect(res.status).toBe(200);
      const uni = await ctx.pool.query('SELECT committee_guild_id FROM University WHERE uni_id = $1', [uniId]);
      expect(uni.rows[0].committee_guild_id).toBe('cguild-123');
    });

    it('returns bot_not_in_guild with invite URL pre-scoped to the selected committee guild', async () => {
      const originalClientId = process.env.DISCORD_CLIENT_ID;
      process.env.DISCORD_CLIENT_ID = 'test-client-id';

      await ctx.pool.query('UPDATE University SET is_premium = TRUE WHERE uni_id = $1', [uniId]);
      authedApp.app.locals.discordBot.client.guilds.cache.has.mockReturnValue(false);

      const res = await request(authedApp.app)
        .post(`/api/committee/${uniId}/discord/committee-link`)
        .send({ guild_id: 'cguild-456' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('bot_not_in_guild');
      expect(res.body.inviteUrl).toContain('guild_id=cguild-456');
      expect(res.body.inviteUrl).toContain('test-client-id');

      process.env.DISCORD_CLIENT_ID = originalClientId;
    });
  });

  describe('game-servers routes', () => {
    it.each([
      ['GET', 'game-servers'],
      ['POST', 'game-servers'],
      ['DELETE', 'game-servers/1'],
      ['GET', 'game-servers/1/channels'],
      ['GET', 'game-servers/1/roles'],
    ])('%s /%s rejects unauthenticated', async (method, path) => {
      const res = await request(ctx.app)[method.toLowerCase()](`/api/committee/${uniId}/discord/${path}`);
      expect(res.status).toBe(401);
    });

    it('GET /game-servers returns servers array', async () => {
      const res = await request(authedApp.app).get(`/api/committee/${uniId}/discord/game-servers`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('servers');
      expect(Array.isArray(res.body.servers)).toBe(true);
    });
  });
});
