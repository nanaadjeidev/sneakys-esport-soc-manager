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

      // ── Core sync logic: full reconcile for one member ──────────────────────
      //
      // Fetches the user's ground truth from the DB (university, committee
      // status, admin status) then diffs against their current Discord roles,
      // adding what they should have and removing what they shouldn't.
      const syncMember = async (member) => {
        const cfg = await getConfig();
        const supportServerId = cfg['support_server_id'];
        if (!supportServerId || member.guild.id !== supportServerId) return;

        const discordId = member.id;

        // Look up user, their university, and all known university role IDs
        let userRow;
        let allUniRoles; // Map<discord_role_id, uni_id> - all roles across all unis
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
          if (userRes.rows.length === 0) return; // Not a registered user
          userRow = userRes.rows[0];
          allUniRoles = new Set(uniRolesRes.rows.map(r => r.support_server_role_id));
        } catch (err) {
          console.warn('[supportServerSync] DB lookup error:', err.message);
          return;
        }

        const { user_id, uni_id, is_platform_admin, correct_uni_role_id } = userRow;
        const committeeRoleId = cfg['support_server_committee_role_id'];
        const adminRoleId     = cfg['support_server_admin_role_id'];
        const presidentRoleId = cfg['support_server_president_role_id'];

        // ── Determine what the user SHOULD have ────────────────────────────
        const shouldHaveUniRole      = uni_id && correct_uni_role_id ? correct_uni_role_id : null;
        let shouldHaveCommitteeRole  = false;
        let shouldHaveAdminRole      = !!is_platform_admin;
        let shouldHavePresidentRole  = false;

        if (user_id) {
          try {
            const commiteeRes = await pool.query(
              `SELECT ucr.is_active,
                      cr.is_president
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
            console.warn('[supportServerSync] Committee check error:', err.message);
          }
        }

        // Also grant president role if this discord_id is pre-assigned as president
        // on any university (covers the case before the user exists in the platform DB)
        if (presidentRoleId && !shouldHavePresidentRole) {
          try {
            const presRes = await pool.query(
              `SELECT 1 FROM university WHERE president_discord_id = $1 LIMIT 1`,
              [discordId]
            );
            shouldHavePresidentRole = presRes.rows.length > 0;
          } catch (err) {
            console.warn('[supportServerSync] President check error:', err.message);
          }
        }

        // ── University roles: add correct, remove stale ─────────────────────
        for (const roleId of allUniRoles) {
          if (roleId === shouldHaveUniRole) {
            await safeAddRole(member, roleId);
          } else {
            await safeRemoveRole(member, roleId);
          }
        }

        // ── Committee role ──────────────────────────────────────────────────
        if (committeeRoleId) {
          if (shouldHaveCommitteeRole) {
            await safeAddRole(member, committeeRoleId);
          } else {
            await safeRemoveRole(member, committeeRoleId);
          }
        }

        // ── President role ──────────────────────────────────────────────────
        if (presidentRoleId) {
          if (shouldHavePresidentRole) {
            await safeAddRole(member, presidentRoleId);
          } else {
            await safeRemoveRole(member, presidentRoleId);
          }
        }

        // ── Admin role ──────────────────────────────────────────────────────
        if (adminRoleId) {
          if (shouldHaveAdminRole) {
            await safeAddRole(member, adminRoleId);
          } else {
            await safeRemoveRole(member, adminRoleId);
          }
        }

        // Record membership (idempotent)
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
            console.warn(`[supportServerSync] syncAll error for ${member.id}:`, err.message);
          }
        }
        console.log(`[supportServerSync] Manual sync-all complete: ${count} members processed`);
        return count;
      };

      // ── Re-sync by discord_id (called externally when platform state changes)
      const syncUserInSupportServer = async (discordId) => {
        if (!discordId) return;
        const cfg = await getConfig();
        const supportServerId = cfg['support_server_id'];
        if (!supportServerId) return;

        const guild = client.guilds.cache.get(supportServerId);
        if (!guild) return;

        const member = await guild.members.fetch(discordId).catch(() => null);
        if (!member) return; // User is not in the support server - nothing to do

        await syncMember(member);
      };

      // ── Re-sync by platform user_id (convenience for routes that have user_id)
      const syncUserByPlatformId = async (userId) => {
        try {
          const res = await pool.query(
            `SELECT discord_id FROM "User" WHERE user_id = $1`,
            [userId]
          );
          const discordId = res.rows[0]?.discord_id;
          if (discordId) await syncUserInSupportServer(discordId);
        } catch (err) {
          console.warn('[supportServerSync] syncUserByPlatformId error:', err.message);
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

      // ── Startup backfill: sync all current support server members ───────────
      // Handles members who joined before the bot started listening for events.
      client.once('ready', async () => {
        try {
          const cfg = await getConfig();
          const supportServerId = cfg['support_server_id'];
          if (!supportServerId) return;

          const guild = client.guilds.cache.get(supportServerId);
          if (!guild) return;

          const members = await guild.members.fetch();
          console.log(`[supportServerSync] Backfilling ${members.size} existing support server members`);

          for (const member of members.values()) {
            if (member.user.bot) continue;
            try {
              await syncMember(member);
            } catch (err) {
              console.warn(`[supportServerSync] Backfill error for ${member.id}:`, err.message);
            }
          }

          console.log('[supportServerSync] Startup backfill complete');
        } catch (err) {
          console.warn('[supportServerSync] Startup backfill failed:', err.message);
        }
      });

      console.log('[supportServerSync] Listening for support server member events');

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
          console.log(`[supportServerSync] Created support server role ${role.id} for uni ${uniId}`);
          return role.id;
        } catch (err) {
          console.warn(`[supportServerSync] Failed to create role for uni ${uniId}:`, err.message);
          return null;
        }
      };

      // ── Delete the Discord role when a university is removed ────────────────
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
            console.log(`[supportServerSync] Deleted support server role ${roleId} for uni ${uniId}`);
          }
        } catch (err) {
          console.warn(`[supportServerSync] Failed to delete role for uni ${uniId}:`, err.message);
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
