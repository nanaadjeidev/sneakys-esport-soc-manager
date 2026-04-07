import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createMemberSyncFeature } from '../../services/discordBot/features/memberSync.js';

// Helper that builds a minimal fake Discord client where guild member roles
// are controlled per-test. The real Discord.js client uses the same Map/cache
// shape so this covers the code path accurately.
function makeMockClient({ guildId, discordUserId, memberRoleIds = [] }) {
  const rolesCache = new Map(memberRoleIds.map(id => [id, { id }]));
  const member = {
    roles: { cache: rolesCache },
    id: discordUserId,
  };
  const guild = {
    id: guildId,
    members: {
      fetch: async (id) => (id === discordUserId ? member : null),
    },
  };
  const guildsCache = new Map([[guildId, guild]]);
  return {
    guilds: { cache: guildsCache },
    on: () => {},  // suppress event registration in tests
  };
}

let ctx;
let uniId;
let userId;
let committeeRoleId;
const FAKE_GUILD_ID = 'test-guild-99999';
const FAKE_DISCORD_ROLE_ID = 'discord-role-abc123';
const FAKE_DISCORD_USER_ID = 'discord-user-xyz789';

beforeAll(async () => {
  const { createTestApp } = await import('../helpers/app.js');
  ctx = await createTestApp();

  const uniRes = await ctx.pool.query(
    `INSERT INTO university (uni_name, email_domain, url_slug, discord_guild_id)
     VALUES ('Sync Test Uni', 'synctest.ac.uk', 'sync-test-uni', $1)
     ON CONFLICT (url_slug) DO UPDATE SET discord_guild_id = $1
     RETURNING uni_id`,
    [FAKE_GUILD_ID]
  );
  uniId = uniRes.rows[0].uni_id;

  // Create a test user with a Discord ID linked to the test uni
  const userRes = await ctx.pool.query(
    `INSERT INTO "User" (username, display_name, discord_id, uni_id, verified)
     VALUES ('synctestuser', 'Sync Test User', $1, $2, TRUE)
     ON CONFLICT (username) DO UPDATE SET discord_id = $1, uni_id = $2
     RETURNING user_id`,
    [FAKE_DISCORD_USER_ID, uniId]
  );
  userId = userRes.rows[0].user_id;

  // Create a committee role that maps to our fake Discord role ID
  const roleRes = await ctx.pool.query(
    `INSERT INTO committeerole (uni_id, role_name, discord_role_id, is_president)
     VALUES ($1, 'Events Officer', $2, FALSE)
     RETURNING role_id`,
    [uniId, FAKE_DISCORD_ROLE_ID]
  );
  committeeRoleId = roleRes.rows[0].role_id;
});

afterAll(async () => {
  await ctx.pool.query('DELETE FROM usercommitteerole WHERE user_id = $1', [userId]);
  await ctx.pool.query('DELETE FROM notification WHERE user_id = $1', [userId]);
  await ctx.pool.query('DELETE FROM committeerole WHERE role_id = $1', [committeeRoleId]);
  await ctx.pool.query('DELETE FROM "User" WHERE user_id = $1', [userId]);
  await ctx.pool.query('DELETE FROM university WHERE uni_id = $1', [uniId]);
  await ctx.pool.end();
});

beforeEach(async () => {
  // Reset committee role assignments and notifications before each test
  await ctx.pool.query('DELETE FROM usercommitteerole WHERE user_id = $1', [userId]);
  await ctx.pool.query('DELETE FROM notification WHERE user_id = $1', [userId]);
});

// Helper to initialise the feature with a mock client
async function makeFeature(memberRoleIds = []) {
  const client = makeMockClient({
    guildId: FAKE_GUILD_ID,
    discordUserId: FAKE_DISCORD_USER_ID,
    memberRoleIds,
  });
  const feature = createMemberSyncFeature();
  return feature.init({ client, pool: ctx.pool });
}

describe('memberSync.syncCommitteeRolesFromDiscord', () => {
  it('assigns a committee role when the user holds the mapped Discord role', async () => {
    const sync = await makeFeature([FAKE_DISCORD_ROLE_ID]);
    await sync.syncCommitteeRolesFromDiscord(uniId, userId, FAKE_DISCORD_USER_ID);

    const res = await ctx.pool.query(
      'SELECT * FROM usercommitteerole WHERE user_id = $1 AND role_id = $2 AND is_active = TRUE',
      [userId, committeeRoleId]
    );
    expect(res.rows.length).toBe(1);
  });

  it('creates a notification for the newly assigned role', async () => {
    const sync = await makeFeature([FAKE_DISCORD_ROLE_ID]);
    await sync.syncCommitteeRolesFromDiscord(uniId, userId, FAKE_DISCORD_USER_ID);

    const res = await ctx.pool.query(
      `SELECT * FROM notification WHERE user_id = $1 AND notification_type = 'committee_position'`,
      [userId]
    );
    expect(res.rows.length).toBe(1);
    expect(res.rows[0].body).toMatch(/Events Officer/);
  });

  it('does not assign a role the user does not hold in Discord', async () => {
    const sync = await makeFeature([]); // user has no Discord roles
    await sync.syncCommitteeRolesFromDiscord(uniId, userId, FAKE_DISCORD_USER_ID);

    const res = await ctx.pool.query(
      'SELECT * FROM usercommitteerole WHERE user_id = $1 AND is_active = TRUE',
      [userId]
    );
    expect(res.rows.length).toBe(0);
  });

  it('is idempotent — does not duplicate a role already held on the platform', async () => {
    // Pre-assign the role
    await ctx.pool.query(
      `INSERT INTO usercommitteerole (user_id, role_id, assigned_at, is_active)
       VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE)`,
      [userId, committeeRoleId]
    );

    const sync = await makeFeature([FAKE_DISCORD_ROLE_ID]);
    await sync.syncCommitteeRolesFromDiscord(uniId, userId, FAKE_DISCORD_USER_ID);

    const res = await ctx.pool.query(
      'SELECT * FROM usercommitteerole WHERE user_id = $1 AND role_id = $2 AND is_active = TRUE',
      [userId, committeeRoleId]
    );
    expect(res.rows.length).toBe(1); // still exactly one, not duplicated

    // No notification should have been sent for an already-held role
    const notifs = await ctx.pool.query(
      `SELECT * FROM notification WHERE user_id = $1 AND notification_type = 'committee_position'`,
      [userId]
    );
    expect(notifs.rows.length).toBe(0);
  });

  it('does nothing when the guild is not in the bot cache', async () => {
    // Use a different guild ID so the cache miss fires
    const client = makeMockClient({
      guildId: 'different-guild-id',
      discordUserId: FAKE_DISCORD_USER_ID,
      memberRoleIds: [FAKE_DISCORD_ROLE_ID],
    });
    const feature = createMemberSyncFeature();
    const sync = await feature.init({ client, pool: ctx.pool });

    await sync.syncCommitteeRolesFromDiscord(uniId, userId, FAKE_DISCORD_USER_ID);

    const res = await ctx.pool.query(
      'SELECT * FROM usercommitteerole WHERE user_id = $1 AND is_active = TRUE',
      [userId]
    );
    expect(res.rows.length).toBe(0);
  });

  it('does nothing when the user is not in the guild', async () => {
    // Member fetch returns null for this Discord ID
    const client = makeMockClient({
      guildId: FAKE_GUILD_ID,
      discordUserId: 'some-other-user',  // our user won't be found
      memberRoleIds: [FAKE_DISCORD_ROLE_ID],
    });
    const feature = createMemberSyncFeature();
    const sync = await feature.init({ client, pool: ctx.pool });

    await sync.syncCommitteeRolesFromDiscord(uniId, userId, FAKE_DISCORD_USER_ID);

    const res = await ctx.pool.query(
      'SELECT * FROM usercommitteerole WHERE user_id = $1 AND is_active = TRUE',
      [userId]
    );
    expect(res.rows.length).toBe(0);
  });
});
