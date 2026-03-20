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
               'support_server_admin_role_id'
             )`
          );
          const map = {};
          for (const row of res.rows) map[row.key] = row.value;
          configCache = map;
          configFetchedAt = Date.now();
          return map;
        } catch (err) {
          console.warn('[supportServerSync] Failed to load config:', err.message);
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
          console.warn(`[supportServerSync] Failed to add role ${roleId} to ${member.id}:`, err.message);
        }
      };

      const safeRemoveRole = async (member, roleId) => {
        if (!roleId) return;
        if (!member.roles.cache.has(roleId)) return;
        try {
          await member.roles.remove(roleId, 'Support server sync');
        } catch (err) {
          console.warn(`[supportServerSync] Failed to remove role ${roleId} from ${member.id}:`, err.message);
        }
      };

      // ── Core sync logic ─────────────────────────────────────────────────────
      const syncMember = async (member) => {
        const cfg = await getConfig();
        const supportServerId = cfg['support_server_id'];
        if (!supportServerId || member.guild.id !== supportServerId) return;

        const discordId = member.id;

        // Look up user and their university
        let userRow;
        try {
          const res = await pool.query(
            `SELECT u.user_id, u.uni_id, u.is_platform_admin,
                    uni.support_server_role_id
             FROM "User" u
             LEFT JOIN university uni ON uni.uni_id = u.uni_id
             WHERE u.discord_id = $1
             LIMIT 1`,
            [discordId]
          );
          if (res.rows.length === 0) return; // Not a registered user
          userRow = res.rows[0];
        } catch (err) {
          console.warn('[supportServerSync] DB lookup error:', err.message);
          return;
        }

        const { user_id, uni_id, is_platform_admin, support_server_role_id } = userRow;

        // University role
        if (uni_id && support_server_role_id) {
          await safeAddRole(member, support_server_role_id);
        }

        // Committee role — check for any active committee assignment
        const committeeRoleId = cfg['support_server_committee_role_id'];
        if (committeeRoleId && uni_id) {
          try {
            const res = await pool.query(
              `SELECT 1 FROM usercommitteerole WHERE user_id = $1 AND is_active = TRUE LIMIT 1`,
              [user_id]
            );
            if (res.rows.length > 0) {
              await safeAddRole(member, committeeRoleId);
            }
          } catch (err) {
            console.warn('[supportServerSync] Committee check error:', err.message);
          }
        }

        // Platform admin role
        const adminRoleId = cfg['support_server_admin_role_id'];
        if (adminRoleId && is_platform_admin) {
          await safeAddRole(member, adminRoleId);
        }

        // Record membership
        try {
          await pool.query(
            `INSERT INTO support_server_member (discord_id, joined_at)
             VALUES ($1, NOW())
             ON CONFLICT (discord_id) DO NOTHING`,
            [discordId]
          );
        } catch (err) {
          console.warn('[supportServerSync] Failed to record membership:', err.message);
        }
      };

      // ── Re-sync a specific user (called externally when roles change) ────────
      const syncUserInSupportServer = async (discordId) => {
        const cfg = await getConfig();
        const supportServerId = cfg['support_server_id'];
        if (!supportServerId) return;

        const guild = client.guilds.cache.get(supportServerId);
        if (!guild) return;

        const member = await guild.members.fetch(discordId).catch(() => null);
        if (!member) return;

        await syncMember(member);
      };

      // Remove / add committee role in support server when platform roles change
      const syncCommitteeRoleInSupportServer = async (discordId, hasCommitteeRole) => {
        const cfg = await getConfig();
        const supportServerId = cfg['support_server_id'];
        const committeeRoleId = cfg['support_server_committee_role_id'];
        if (!supportServerId || !committeeRoleId) return;

        const guild = client.guilds.cache.get(supportServerId);
        if (!guild) return;

        const member = await guild.members.fetch(discordId).catch(() => null);
        if (!member) return;

        if (hasCommitteeRole) {
          await safeAddRole(member, committeeRoleId);
        } else {
          // Only remove if they have no other active committee roles
          try {
            const userRes = await pool.query(
              `SELECT u.user_id FROM "User" u WHERE u.discord_id = $1 LIMIT 1`,
              [discordId]
            );
            if (userRes.rows.length === 0) return;
            const userId = userRes.rows[0].user_id;
            const remaining = await pool.query(
              `SELECT 1 FROM usercommitteerole WHERE user_id = $1 AND is_active = TRUE LIMIT 1`,
              [userId]
            );
            if (remaining.rows.length === 0) {
              await safeRemoveRole(member, committeeRoleId);
            }
          } catch (err) {
            console.warn('[supportServerSync] Committee role removal check error:', err.message);
          }
        }
      };

      // ── Event listeners ─────────────────────────────────────────────────────
      client.on('guildMemberAdd', async (member) => {
        try {
          await syncMember(member);
        } catch (err) {
          console.warn('[supportServerSync] guildMemberAdd error:', err.message);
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
          console.warn('[supportServerSync] guildMemberRemove error:', err.message);
        }
      });

      console.log('[supportServerSync] Listening for support server member events');

      return {
        syncUserInSupportServer,
        syncCommitteeRoleInSupportServer,
        invalidateConfig,
      };
    },
  };
}
