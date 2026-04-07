/**
 * supportServerSync feature
 *
 * Manages role assignment in the platform's support Discord server.
 * When a user joins the support server the bot:
 *   1. Looks up their discord_id in the platform database
 *   2. Assigns their university role (one per uni, defined in platform_config)
 *   3. Assigns the committee role if they hold any active committee role
 *   4. Assigns the admin role if they are a platform admin
 *   5. Records their membership in support_server_member
 *
 * On leave: removes the membership record.
 *
 * The support server ID is stored in platform_config under key
 * 'support_server_id'. All role IDs are also stored in platform_config:
 *   - support_server_committee_role_id
 *   - support_server_admin_role_id
 * Per-university roles are stored on university.support_server_role_id.
 */

import logger from '../../../utils/logger.js';

export function createSupportServerSyncFeature() {
  return {
    name: 'supportServerSync',

    async init({ client, pool }) {
      // ── Config cache ────────────────────────────────────────────────────────
      let configCache = null;
      let configFetchedAt = 0;
      const CONFIG_TTL = 60_000;

      const getConfig = async () => {
        if (configCache && Date.now() - configFetchedAt < CONFIG_TTL) return configCache;
        try {
          const res = await pool.query(
            `SELECT key, value FROM platform_config
             WHERE key IN (
               'support_server_id',
               'support_server_committee_role_id',
               'support_server_admin_role_id',
               'support_server_president_role_id'
             )`
          );
          const map = {};
          for (const row of res.rows) map[row.key] = row.value;
          configCache = map;
          configFetchedAt = Date.now();
          return map;
        } catch (err) {
          logger.warn('supportServerSync.config.load_failed', { error: err.message });
          return {};
        }
      };

      const invalidateConfig = () => { configFetchedAt = 0; };

      // ── Helpers ─────────────────────────────────────────────────────────────
      const safeAddRole = async (member, roleId) => {
        if (!roleId) return;
        if (member.roles.cache.has(roleId)) return;
        try {
          await member.roles.add(roleId, 'Support server sync');
        } catch (err) {
          logger.warn('supportServerSync.role.add_failed', { memberId: member.id, roleId, error: err.message });
        }
      };

      const safeRemoveRole = async (member, roleId) => {
        if (!roleId) return;
        if (!member.roles.cache.has(roleId)) return;
        try {
          await member.roles.remove(roleId, 'Support server sync');
        } catch (err) {
          logger.warn('supportServerSync.role.remove_failed', { memberId: member.id, roleId, error: err.message });
        }
      };

      // ── Core sync logic: full reconcile for one member ──────────────────────
      const syncMember = async (member) => {
        const cfg = await getConfig();
        const supportServerId = cfg['support_server_id'];
        if (!supportServerId || member.guild.id !== supportServerId) return;

        const discordId = member.id;

        let userRow;
        let allUniRoles;
        try {
          const [userRes, uniRolesRes] = await Promise.all([
            pool.query(
              `SELECT u.user_id, u.uni_id, u.is_platform_admin,
                      uni.support_server_role_id AS correct_uni_role_id
               FROM "User" u
               LEFT JOIN university uni ON uni.uni_id = u.uni_id
               WHERE u.discord_id = $1
               LIMIT 1`,
              [discordId]
            ),
            pool.query(
              `SELECT support_server_role_id FROM university
               WHERE support_server_role_id IS NOT NULL`
            ),
          ]);
          if (userRes.rows.length === 0) return;
          userRow = userRes.rows[0];
          allUniRoles = new Set(uniRolesRes.rows.map(r => r.support_server_role_id));
        } catch (err) {
          logger.warn('supportServerSync.db_lookup.failed', { discordId, error: err.message });
          return;
        }

        const { user_id, uni_id, is_platform_admin, correct_uni_role_id } = userRow;
        const committeeRoleId = cfg['support_server_committee_role_id'];
        const adminRoleId     = cfg['support_server_admin_role_id'];
        const presidentRoleId = cfg['support_server_president_role_id'];

        const shouldHaveUniRole      = uni_id && correct_uni_role_id ? correct_uni_role_id : null;
        let shouldHaveCommitteeRole  = false;
        let shouldHaveAdminRole      = !!is_platform_admin;
        let shouldHavePresidentRole  = false;

        if (user_id) {
          try {
            const commiteeRes = await pool.query(
              `SELECT ucr.is_active, cr.is_president
               FROM usercommitteerole ucr
               JOIN committeerole cr ON cr.role_id = ucr.role_id
               WHERE ucr.user_id = $1 AND ucr.is_active = TRUE`,
              [user_id]
            );
            if (commiteeRes.rows.length > 0) {
              shouldHaveCommitteeRole = true;
              shouldHavePresidentRole = commiteeRes.rows.some(r => r.is_president);
            }
          } catch (err) {
            logger.warn('supportServerSync.committee_check.failed', { user_id, error: err.message });
          }
        }

        if (presidentRoleId && !shouldHavePresidentRole) {
          try {
            const presRes = await pool.query(
              `SELECT 1 FROM university WHERE president_discord_id = $1 LIMIT 1`,
              [discordId]
            );
            shouldHavePresidentRole = presRes.rows.length > 0;
          } catch (err) {
            logger.warn('supportServerSync.president_check.failed', { discordId, error: err.message });
          }
        }

        for (const roleId of allUniRoles) {
          if (roleId === shouldHaveUniRole) {
            await safeAddRole(member, roleId);
          } else {
            await safeRemoveRole(member, roleId);
          }
        }

        if (committeeRoleId) {
          if (shouldHaveCommitteeRole) {
            await safeAddRole(member, committeeRoleId);
          } else {
            await safeRemoveRole(member, committeeRoleId);
          }
        }

        if (presidentRoleId) {
          if (shouldHavePresidentRole) {
            await safeAddRole(member, presidentRoleId);
          } else {
            await safeRemoveRole(member, presidentRoleId);
          }
        }

        if (adminRoleId) {
          if (shouldHaveAdminRole) {
            await safeAddRole(member, adminRoleId);
          } else {
            await safeRemoveRole(member, adminRoleId);
          }
        }

        try {
          await pool.query(
            `INSERT INTO support_server_member (discord_id, joined_at)
             VALUES ($1, NOW())
             ON CONFLICT (discord_id) DO NOTHING`,
            [discordId]
          );
        } catch (err) {
          logger.warn('supportServerSync.membership.record_failed', { discordId, error: err.message });
        }
      };

      // ── Sync every current member of the support server (manual trigger) ───
      const syncAllSupportServerMembers = async () => {
        const cfg = await getConfig();
        const supportServerId = cfg['support_server_id'];
        if (!supportServerId) return 0;

        const guild = client.guilds.cache.get(supportServerId);
        if (!guild) return 0;

        const members = await guild.members.fetch();
        let count = 0;
        for (const member of members.values()) {
          if (member.user.bot) continue;
          try {
            await syncMember(member);
            count++;
          } catch (err) {
            logger.warn('supportServerSync.sync_all.member_error', { memberId: member.id, error: err.message });
          }
        }
        logger.info('supportServerSync.sync_all.complete', { count });
        return count;
      };

      const syncUserInSupportServer = async (discordId) => {
        if (!discordId) return;
        const cfg = await getConfig();
        const supportServerId = cfg['support_server_id'];
        if (!supportServerId) return;

        const guild = client.guilds.cache.get(supportServerId);
        if (!guild) return;

        const member = await guild.members.fetch(discordId).catch(() => null);
        if (!member) return;

        await syncMember(member);
      };

      const syncUserByPlatformId = async (userId) => {
        try {
          const res = await pool.query(
            `SELECT discord_id FROM "User" WHERE user_id = $1`,
            [userId]
          );
          const discordId = res.rows[0]?.discord_id;
          if (discordId) await syncUserInSupportServer(discordId);
        } catch (err) {
          logger.warn('supportServerSync.sync_by_platform_id.failed', { userId, error: err.message });
        }
      };

      // ── Event listeners ─────────────────────────────────────────────────────
      client.on('guildMemberAdd', async (member) => {
        try {
          await syncMember(member);
        } catch (err) {
          logger.warn('supportServerSync.guildMemberAdd.error', { memberId: member.id, error: err.message });
        }
      });

      client.on('guildMemberRemove', async (member) => {
        try {
          const cfg = await getConfig();
          if (member.guild.id !== cfg['support_server_id']) return;
          await pool.query(
            'DELETE FROM support_server_member WHERE discord_id = $1',
            [member.id]
          );
        } catch (err) {
          logger.warn('supportServerSync.guildMemberRemove.error', { memberId: member.id, error: err.message });
        }
      });

      // ── Startup backfill ────────────────────────────────────────────────────
      client.once('ready', async () => {
        try {
          const cfg = await getConfig();
          const supportServerId = cfg['support_server_id'];
          if (!supportServerId) return;

          const guild = client.guilds.cache.get(supportServerId);
          if (!guild) return;

          const members = await guild.members.fetch();
          logger.info('supportServerSync.backfill.start', { memberCount: members.size });

          for (const member of members.values()) {
            if (member.user.bot) continue;
            try {
              await syncMember(member);
            } catch (err) {
              logger.warn('supportServerSync.backfill.member_error', { memberId: member.id, error: err.message });
            }
          }

          logger.info('supportServerSync.backfill.complete');
        } catch (err) {
          logger.warn('supportServerSync.backfill.failed', { error: err.message });
        }
      });

      logger.info('supportServerSync.init', { event: 'supportServerSync.listening' });

      // ── Create a Discord role in the support server for a new university ───
      const createUniversityRole = async (uniId, uniName, colour) => {
        const cfg = await getConfig();
        const supportServerId = cfg['support_server_id'];
        if (!supportServerId) return null;

        const guild = client.guilds.cache.get(supportServerId);
        if (!guild) return null;

        try {
          const roleOptions = {
            name: uniName,
            reason: `Auto-created for university: ${uniName}`,
          };
          if (colour && /^#[0-9a-fA-F]{6}$/.test(colour)) {
            roleOptions.color = parseInt(colour.replace('#', ''), 16);
          }
          const role = await guild.roles.create(roleOptions);
          await pool.query(
            `UPDATE university SET support_server_role_id = $1 WHERE uni_id = $2`,
            [role.id, uniId]
          );
          logger.info('supportServerSync.role.created', { roleId: role.id, uniId });
          return role.id;
        } catch (err) {
          logger.warn('supportServerSync.role.create_failed', { uniId, error: err.message });
          return null;
        }
      };

      const deleteUniversityRole = async (uniId) => {
        const cfg = await getConfig();
        const supportServerId = cfg['support_server_id'];
        if (!supportServerId) return;

        try {
          const uniRes = await pool.query(
            `SELECT support_server_role_id FROM university WHERE uni_id = $1`,
            [uniId]
          );
          const roleId = uniRes.rows[0]?.support_server_role_id;
          if (!roleId) return;

          const guild = client.guilds.cache.get(supportServerId);
          if (!guild) return;

          const role = guild.roles.cache.get(roleId);
          if (role) {
            await role.delete(`University deleted: uni_id=${uniId}`);
            logger.info('supportServerSync.role.deleted', { roleId, uniId });
          }
        } catch (err) {
          logger.warn('supportServerSync.role.delete_failed', { uniId, error: err.message });
        }
      };

      return {
        syncUserInSupportServer,
        syncUserByPlatformId,
        syncAllSupportServerMembers,
        invalidateConfig,
        createUniversityRole,
        deleteUniversityRole,
      };
    },
  };
}
