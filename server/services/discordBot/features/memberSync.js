import logger from '../../../utils/logger.js';

export function createMemberSyncFeature() {
  return {
    name: 'memberSync',
    async init({ client, pool }) {

      // Resolve guild → uni row (cached briefly to avoid hammering DB on mass joins)
      const guildUniCache = new Map(); // guildId → { uni, fetchedAt }
      const GUILD_CACHE_TTL = 60_000;

      const getUniForGuild = async (guildId) => {
        const cached = guildUniCache.get(guildId);
        if (cached && Date.now() - cached.fetchedAt < GUILD_CACHE_TTL) return cached.uni;
        try {
          const res = await pool.query(
            `SELECT uni_id, discord_verified_role_id, discord_announcement_channel_ids
             FROM university WHERE discord_guild_id = $1 LIMIT 1`,
            [guildId]
          );
          const uni = res.rows[0] || null;
          guildUniCache.set(guildId, { uni, fetchedAt: Date.now() });
          return uni;
        } catch (err) {
          logger.warn('memberSync.guild_lookup.failed', { guildId, error: err.message });
          return null;
        }
      };

      // Assign a single Discord role to a member, silently ignore if already held
      const safeAddRole = async (member, roleId) => {
        if (!roleId) return;
        if (member.roles.cache.has(roleId)) return;
        try {
          await member.roles.add(roleId, 'Assigned by esports manager');
        } catch (err) {
          logger.warn('memberSync.role.add_failed', { memberId: member.id, roleId, error: err.message });
        }
      };

      const safeRemoveRole = async (member, roleId) => {
        if (!roleId) return;
        if (!member.roles.cache.has(roleId)) return;
        try {
          await member.roles.remove(roleId, 'Removed by esports manager');
        } catch (err) {
          logger.warn('memberSync.role.remove_failed', { memberId: member.id, roleId, error: err.message });
        }
      };

      // Full sync: verified role + all committee roles for one user in one guild
      const syncUserRoles = async (guildId, discordUserId) => {
        const uni = await getUniForGuild(guildId);
        if (!uni) return;

        const guild = client.guilds.cache.get(guildId);
        if (!guild) return;

        const member = await guild.members.fetch(discordUserId).catch(() => null);
        if (!member) return;

        // Only assign roles to users who have signed up and verified their email
        let userId;
        try {
          const userRes = await pool.query(
            `SELECT u.user_id FROM "User" u WHERE u.discord_id = $1 AND u.uni_id = $2 AND u.verified = TRUE LIMIT 1`,
            [discordUserId, uni.uni_id]
          );
          if (userRes.rows.length === 0) return;
          userId = userRes.rows[0].user_id;
        } catch (err) {
          logger.warn('memberSync.user_lookup.failed', { discordUserId, error: err.message });
          return;
        }

        // Verified role - only reached if user is registered and email-verified
        await safeAddRole(member, uni.discord_verified_role_id);

        // Committee roles
        try {
          const rolesRes = await pool.query(
            `SELECT cr.discord_role_id
             FROM usercommitteerole ucr
             JOIN committeerole cr ON ucr.role_id = cr.role_id
             WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
               AND cr.discord_role_id IS NOT NULL`,
            [userId, uni.uni_id]
          );
          for (const row of rolesRes.rows) {
            await safeAddRole(member, row.discord_role_id);
          }
        } catch (err) {
          logger.warn('memberSync.committee_roles.sync_failed', { userId, error: err.message });
        }

        // Team roles (premium unis only)
        try {
          const teamRolesRes = await pool.query(
            `SELECT t.discord_role_id
             FROM teamuser tu
             JOIN team t ON tu.team_id = t.team_id
             JOIN university u2 ON u2.uni_id = t.uni_id
             WHERE tu.user_id = $1 AND t.uni_id = $2 AND tu.is_active = TRUE
               AND t.discord_role_id IS NOT NULL AND u2.is_premium = TRUE`,
            [userId, uni.uni_id]
          );
          for (const row of teamRolesRes.rows) {
            await safeAddRole(member, row.discord_role_id);
          }
        } catch (err) {
          logger.warn('memberSync.team_roles.sync_failed', { userId, error: err.message });
        }
      };

      // Assign just the verified role for one user
      const assignVerifiedRole = async (guildId, discordUserId) => {
        const uni = await getUniForGuild(guildId);
        if (!uni?.discord_verified_role_id) return;

        const guild = client.guilds.cache.get(guildId);
        if (!guild) return;

        const member = await guild.members.fetch(discordUserId).catch(() => null);
        if (!member) return;

        await safeAddRole(member, uni.discord_verified_role_id);
      };

      // Propagate app role change → Discord role change for one user
      const syncCommitteeRoleToDiscord = async (uniId, userId, roleId, action) => {
        try {
          // Get discord_role_id for this committee role
          const crRes = await pool.query(
            `SELECT discord_role_id FROM committeerole WHERE role_id = $1 AND uni_id = $2`,
            [roleId, uniId]
          );
          const discordRoleId = crRes.rows[0]?.discord_role_id;
          if (!discordRoleId) return;

          // Get user's discord_id
          const userRes = await pool.query(
            `SELECT discord_id FROM "User" WHERE user_id = $1`,
            [userId]
          );
          const discordId = userRes.rows[0]?.discord_id;
          if (!discordId) return;

          // Get guild for this uni
          const uniRes = await pool.query(
            `SELECT discord_guild_id FROM university WHERE uni_id = $1`,
            [uniId]
          );
          const guildId = uniRes.rows[0]?.discord_guild_id;
          if (!guildId) return;

          const guild = client.guilds.cache.get(guildId);
          if (!guild) return;

          const member = await guild.members.fetch(discordId).catch(() => null);
          if (!member) return;

          if (action === 'add') {
            await safeAddRole(member, discordRoleId);
          } else if (action === 'remove') {
            await safeRemoveRole(member, discordRoleId);
          }
        } catch (err) {
          logger.warn('memberSync.committee_role_to_discord.failed', { uniId, userId, roleId, action, error: err.message });
        }
      };

      // ---- guildMemberAdd: assign verified role + existing committee roles ----
      client.on('guildMemberAdd', async (member) => {
        try {
          await syncUserRoles(member.guild.id, member.id);
        } catch (err) {
          logger.warn('memberSync.guildMemberAdd.error', { memberId: member.id, error: err.message });
        }
      });

      // ---- guildMemberUpdate: Discord role → app committee + team role sync ----
      client.on('guildMemberUpdate', async (oldMember, newMember) => {
        try {
          const uni = await getUniForGuild(newMember.guild.id);
          if (!uni) return;

          const oldRoles = oldMember.roles.cache;
          const newRoles = newMember.roles.cache;

          const added = [...newRoles.values()].filter(r => !oldRoles.has(r.id));
          const removed = [...oldRoles.values()].filter(r => !newRoles.has(r.id));

          if (added.length === 0 && removed.length === 0) return;

          // ── Committee role sync ──────────────────────────────────────────
          // President role is never synced via Discord — only via Transfer Presidency.
          const mappedRolesRes = await pool.query(
            `SELECT role_id, discord_role_id, discord_sync_add, discord_sync_remove FROM committeerole
             WHERE uni_id = $1 AND discord_role_id IS NOT NULL AND is_president = FALSE`,
            [uni.uni_id]
          );

          const committeeRoleMap = new Map(mappedRolesRes.rows.map(r => [r.discord_role_id, r]));

          // Find user by discord_id in this uni
          const userRes = await pool.query(
            `SELECT user_id FROM "User" WHERE discord_id = $1 AND uni_id = $2 LIMIT 1`,
            [newMember.id, uni.uni_id]
          );
          if (userRes.rows.length === 0) return;
          const userId = userRes.rows[0].user_id;

          for (const role of added) {
            const cr = committeeRoleMap.get(role.id);
            if (!cr) continue;
            if (!cr.discord_sync_add) continue;
            const existing = await pool.query(
              `SELECT 1 FROM usercommitteerole WHERE user_id = $1 AND role_id = $2 AND is_active = TRUE`,
              [userId, cr.role_id]
            );
            if (existing.rows.length === 0) {
              await pool.query(
                `INSERT INTO usercommitteerole (user_id, role_id, assigned_at, is_active)
                 VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE)
                 ON CONFLICT DO NOTHING`,
                [userId, cr.role_id]
              );
              logger.info('memberSync.committee_role.added_via_discord', { userId, committeeRoleId: cr.role_id });
            }
          }

          for (const role of removed) {
            const cr = committeeRoleMap.get(role.id);
            if (!cr) continue;
            if (!cr.discord_sync_remove) continue;
            await pool.query(
              `UPDATE usercommitteerole SET is_active = FALSE, ended_at = CURRENT_TIMESTAMP
               WHERE user_id = $1 AND role_id = $2 AND is_active = TRUE`,
              [userId, cr.role_id]
            );
            logger.info('memberSync.committee_role.removed_via_discord', { userId, committeeRoleId: cr.role_id });
          }

          // ── Team role sync ────────────────────────────────────────────────
          const teamRolesRes = await pool.query(
            `SELECT team_id, discord_role_id FROM team
             WHERE uni_id = $1 AND discord_role_id IS NOT NULL`,
            [uni.uni_id]
          );
          if (teamRolesRes.rows.length === 0) return;

          const teamRoleMap = new Map(teamRolesRes.rows.map(r => [r.discord_role_id, r.team_id]));

          for (const role of added) {
            const teamId = teamRoleMap.get(role.id);
            if (!teamId) continue;
            await pool.query(
              `INSERT INTO teamuser (user_id, team_id, joined_at, is_active)
               VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE)
               ON CONFLICT DO NOTHING`,
              [userId, teamId]
            );
            // Re-activate if previously left
            await pool.query(
              `UPDATE teamuser SET is_active = TRUE, left_at = NULL
               WHERE user_id = $1 AND team_id = $2 AND is_active = FALSE`,
              [userId, teamId]
            );
            logger.info('memberSync.team.added_via_discord_role', { userId, teamId, discordRoleId: role.id });
          }

          for (const role of removed) {
            const teamId = teamRoleMap.get(role.id);
            if (!teamId) continue;
            // Don't remove the captain
            const captainCheck = await pool.query(
              'SELECT captain_id FROM team WHERE team_id = $1',
              [teamId]
            );
            if (captainCheck.rows[0]?.captain_id === userId) {
              logger.info('memberSync.team.skip_remove_captain', { userId, teamId });
              continue;
            }
            await pool.query(
              `UPDATE teamuser SET is_active = FALSE, left_at = CURRENT_TIMESTAMP
               WHERE user_id = $1 AND team_id = $2 AND is_active = TRUE`,
              [userId, teamId]
            );
            logger.info('memberSync.team.removed_via_discord_role', { userId, teamId, discordRoleId: role.id });
          }
        } catch (err) {
          logger.warn('memberSync.guildMemberUpdate.error', { memberId: newMember.id, error: err.message });
        }
      });

      logger.info('memberSync.init', { event: 'memberSync.listening' });

      // Sync Discord team role for all active members of a team
      const syncTeamRoles = async (uniId, teamId) => {
        try {
          const uniRes = await pool.query(
            `SELECT discord_guild_id FROM university WHERE uni_id = $1 AND is_premium = TRUE`,
            [uniId]
          );
          const guildId = uniRes.rows[0]?.discord_guild_id;
          if (!guildId) return;

          const teamRes = await pool.query(
            'SELECT discord_role_id FROM team WHERE team_id = $1',
            [teamId]
          );
          const discordRoleId = teamRes.rows[0]?.discord_role_id;
          if (!discordRoleId) return;

          const membersRes = await pool.query(
            `SELECT u.discord_id FROM teamuser tu
             JOIN "User" u ON u.user_id = tu.user_id
             WHERE tu.team_id = $1 AND tu.is_active = TRUE AND u.discord_id IS NOT NULL`,
            [teamId]
          );

          const guild = client.guilds.cache.get(guildId);
          if (!guild) return;

          for (const row of membersRes.rows) {
            const member = await guild.members.fetch(row.discord_id).catch(() => null);
            if (member) await safeAddRole(member, discordRoleId);
          }
        } catch (err) {
          logger.warn('memberSync.team_roles.sync_error', { uniId, teamId, error: err.message });
        }
      };

      // Auto-assign committee roles on the platform when a user signs in or
      // verifies their email, based on Discord roles they already hold in the
      // university guild. Only inserts roles not already held - idempotent.
      const syncCommitteeRolesFromDiscord = async (uniId, userId, discordId) => {
        try {
          const uniRes = await pool.query(
            'SELECT discord_guild_id, uni_name FROM university WHERE uni_id = $1',
            [uniId]
          );
          const guildId = uniRes.rows[0]?.discord_guild_id;
          const uniName = uniRes.rows[0]?.uni_name;
          if (!guildId) return;

          const guild = client.guilds.cache.get(guildId);
          if (!guild) return;

          const member = await guild.members.fetch(discordId).catch(() => null);
          if (!member) return;

          // President role is never auto-assigned via Discord sync
          const mappedRolesRes = await pool.query(
            `SELECT role_id, role_name, discord_role_id, discord_sync_add
             FROM committeerole
             WHERE uni_id = $1 AND discord_role_id IS NOT NULL AND discord_role_id != ''
               AND is_president = FALSE`,
            [uniId]
          );
          if (mappedRolesRes.rows.length === 0) return;

          const yearRes = await pool.query(
            'SELECT year_id FROM committee_year WHERE uni_id = $1 AND is_current = TRUE',
            [uniId]
          );
          const yearId = yearRes.rows[0]?.year_id ?? null;

          const memberRoleIds = new Set(member.roles.cache.keys());

          for (const row of mappedRolesRes.rows) {
            if (!memberRoleIds.has(row.discord_role_id)) continue;
            if (!row.discord_sync_add) continue;

            const existing = await pool.query(
              'SELECT 1 FROM usercommitteerole WHERE user_id = $1 AND role_id = $2 AND is_active = TRUE',
              [userId, row.role_id]
            );
            if (existing.rows.length > 0) continue;

            await pool.query(
              `INSERT INTO usercommitteerole (user_id, role_id, assigned_at, is_active, year_id)
               VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE, $3)
               ON CONFLICT DO NOTHING`,
              [userId, row.role_id, yearId]
            );

            await pool.query(
              `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
               VALUES ($1, $2, 'committee_position', $3, $4, '/committee')`,
              [userId, uniId,
               'Committee role assigned',
               `You've been automatically assigned as ${row.role_name} at ${uniName} based on your Discord role.`]
            );

            logger.info('memberSync.committee_role.auto_assigned', { userId, roleName: row.role_name, uniId });
          }
        } catch (err) {
          logger.warn('memberSync.committee_roles_from_discord.failed', { uniId, userId, error: err.message });
        }
      };

      return {
        assignVerifiedRole,
        syncUserRoles,
        syncCommitteeRoleToDiscord,
        syncTeamRoles,
        syncCommitteeRolesFromDiscord,
      };
    },
  };
}
