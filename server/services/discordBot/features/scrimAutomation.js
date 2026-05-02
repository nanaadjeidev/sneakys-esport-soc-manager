import logger from '../../../utils/logger.js';

/**
 * scrimAutomation feature
 *
 * Creates a Discord category containing 3 voice channels in the support server
 * when a scrim match is accepted:
 *
 *   📁 scrim-{game}-{team1}-vs-{team2}  (category)
 *     🔊 lobby              - visible to members of both universities
 *     🔊 {team1Name}        - restricted to team1's active members only
 *     🔊 {team2Name}        - restricted to team2's active members only
 *
 * Team channels have:
 *   - @everyone: ViewChannel + Connect denied
 *   - Each active team member with a linked Discord: ViewChannel + Connect + Speak allowed
 *   - userLimit set to the number of active members on that team
 *
 * Lobby channel has:
 *   - @everyone: denied
 *   - Both universities' support server roles: ViewChannel + Connect + Speak allowed
 *   - Fallback: any individually-linked team member also gets access
 *
 * The category ID is persisted in scrim_match.discord_category_id so it can
 * be deleted on match completion or cancellation, even after a bot restart.
 */

function sanitizeChannelName(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 25);
}

export function createScrimAutomationFeature() {
  return {
    name: 'scrimAutomation',

    async init({ client, pool, discord }) {
      const { ChannelType, PermissionFlagsBits } = discord;

      // ── Config cache ───────────────────────────────────────────────────────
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
          logger.warn('scrimAutomation.config.load_failed', { error: err.message });
          return {};
        }
      };

      // ── Fetch active team members that have linked Discord accounts ─────────
      const getTeamMemberDiscordIds = async (teamId) => {
        try {
          const res = await pool.query(
            `SELECT u.discord_id
             FROM teamuser tu
             JOIN "User" u ON u.user_id = tu.user_id
             WHERE tu.team_id = $1
               AND tu.is_active = TRUE
               AND u.discord_id IS NOT NULL`,
            [teamId]
          );
          return res.rows.map(r => r.discord_id);
        } catch (err) {
          logger.warn('scrimAutomation.team_discord_ids.failed', { teamId, error: err.message });
          return [];
        }
      };

      // ── Fetch university support server role IDs ────────────────────────────
      const getUniRoles = async (uniIds) => {
        try {
          const res = await pool.query(
            `SELECT uni_id, support_server_role_id
             FROM university
             WHERE uni_id = ANY($1) AND support_server_role_id IS NOT NULL`,
            [uniIds]
          );
          const map = {};
          for (const row of res.rows) map[row.uni_id] = row.support_server_role_id;
          return map;
        } catch (err) {
          logger.warn('scrimAutomation.uni_roles.failed', { uniIds, error: err.message });
          return {};
        }
      };

      // ── Build permission overwrite array ────────────────────────────────────
      const memberPerms = [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.Connect,
        PermissionFlagsBits.Speak,
      ];

      const buildTeamOverwrites = (guild, memberDiscordIds) => {
        const overwrites = [
          { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect] },
        ];
        for (const discordId of memberDiscordIds) {
          overwrites.push({ id: discordId, allow: memberPerms });
        }
        return overwrites;
      };

      const buildLobbyOverwrites = (guild, uniRoleIds, allMemberDiscordIds, cfg) => {
        const overwrites = [
          { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect] },
        ];
        // University roles grant lobby access (catches members without individually linked Discord)
        for (const roleId of uniRoleIds) {
          if (roleId) overwrites.push({ id: roleId, allow: memberPerms });
        }
        // Committee + admin roles can also observe
        const committeeRoleId = cfg['support_server_committee_role_id'];
        const adminRoleId     = cfg['support_server_admin_role_id'];
        if (committeeRoleId) overwrites.push({ id: committeeRoleId, allow: memberPerms });
        if (adminRoleId)     overwrites.push({ id: adminRoleId,     allow: memberPerms });
        // Fallback: individually-linked members in case no uni role exists yet
        for (const discordId of allMemberDiscordIds) {
          // Avoid duplicating overwrites (roles vs users are different types, so no real clash,
          // but keep the array clean by only adding if no uni role covered this guild)
          overwrites.push({ id: discordId, allow: memberPerms });
        }
        return overwrites;
      };

      // ── Create scrim category + 3 voice channels ───────────────────────────
      const createScrimChannels = async ({
        matchId,
        team1Id, team2Id,
        team1Name, team2Name,
        team1UniId, team2UniId,
        gameName,
      }) => {
        const cfg = await getConfig();
        const supportServerId = cfg['support_server_id'];
        if (!supportServerId) {
          logger.warn('scrimAutomation.channels.no_support_server', { matchId });
          return null;
        }

        const guild = await client.guilds.fetch(supportServerId).catch(() => null);
        if (!guild) {
          logger.warn('scrimAutomation.channels.guild_not_found', { matchId, supportServerId });
          return null;
        }

        try {
          // Gather team member Discord IDs
          const [team1Ids, team2Ids] = await Promise.all([
            getTeamMemberDiscordIds(team1Id),
            getTeamMemberDiscordIds(team2Id),
          ]);

          // Pre-fetch all team members into the guild cache so their IDs are
          // valid for permission overwrites (Discord.js requires cached members).
          const allMemberIds = [...new Set([...team1Ids, ...team2Ids])];
          if (allMemberIds.length > 0) {
            await guild.members.fetch({ user: allMemberIds }).catch(err =>
              logger.warn('scrimAutomation.member_fetch.partial_failure', { matchId, error: err.message })
            );
          }

          // Gather university support server roles
          const uniRoleMap = await getUniRoles([team1UniId, team2UniId]);
          const team1RoleId = uniRoleMap[team1UniId] || null;
          const team2RoleId = uniRoleMap[team2UniId] || null;

          // Build category name
          const gamePart  = sanitizeChannelName(gameName)  || 'scrim';
          const t1Part    = sanitizeChannelName(team1Name) || 'team-a';
          const t2Part    = sanitizeChannelName(team2Name) || 'team-b';
          const categoryName = `scrim-${gamePart}-${t1Part}-vs-${t2Part}`.slice(0, 100);

          // Create category - deny @everyone so all 3 channels inherit it
          const category = await guild.channels.create({
            name: categoryName,
            type: ChannelType.GuildCategory,
            permissionOverwrites: [
              { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect] },
            ],
            reason: `Scrim match #${matchId}: ${team1Name} vs ${team2Name}`,
          });

          // Lobby VC - open to both universities (via roles) and all individual members
          const lobbyOverwrites = buildLobbyOverwrites(
            guild,
            [team1RoleId, team2RoleId].filter(Boolean),
            [...team1Ids, ...team2Ids],
            cfg
          );
          await guild.channels.create({
            name: 'lobby',
            type: ChannelType.GuildVoice,
            parent: category.id,
            userLimit: team1Ids.length + team2Ids.length || 0,
            permissionOverwrites: lobbyOverwrites,
            reason: `Scrim #${matchId} lobby`,
          });

          // Team 1 VC - restricted to team1 members only
          const team1ChannelName = sanitizeChannelName(team1Name) || 'team-a';
          await guild.channels.create({
            name: team1ChannelName,
            type: ChannelType.GuildVoice,
            parent: category.id,
            userLimit: team1Ids.length || 0,
            permissionOverwrites: buildTeamOverwrites(guild, team1Ids),
            reason: `Scrim #${matchId} team channel for ${team1Name}`,
          });

          // Team 2 VC - restricted to team2 members only
          const team2ChannelName = sanitizeChannelName(team2Name) || 'team-b';
          await guild.channels.create({
            name: team2ChannelName,
            type: ChannelType.GuildVoice,
            parent: category.id,
            userLimit: team2Ids.length || 0,
            permissionOverwrites: buildTeamOverwrites(guild, team2Ids),
            reason: `Scrim #${matchId} team channel for ${team2Name}`,
          });

          // Persist category ID for cleanup
          await pool.query(
            `UPDATE scrim_match SET discord_category_id = $1 WHERE match_id = $2`,
            [category.id, matchId]
          );

          logger.info('scrimAutomation.channels.created', { matchId, categoryId: category.id, categoryName });
          return category.id;
        } catch (err) {
          logger.warn('scrimAutomation.channels.create_failed', { matchId, error: err.message });
          return null;
        }
      };

      // ── Delete the scrim category + all its channels ───────────────────────
      const deleteScrimChannels = async (matchId) => {
        const cfg = await getConfig();
        const supportServerId = cfg['support_server_id'];
        if (!supportServerId) return;

        try {
          const res = await pool.query(
            `SELECT discord_category_id FROM scrim_match WHERE match_id = $1`,
            [matchId]
          );
          const categoryId = res.rows[0]?.discord_category_id;
          if (!categoryId) return;

          const guild = await client.guilds.fetch(supportServerId).catch(() => null);
          if (!guild) return;

          await guild.channels.fetch().catch(() => null);

          // Delete all channels inside the category first
          const childChannels = guild.channels.cache.filter(ch => ch.parentId === categoryId);
          for (const [, ch] of childChannels) {
            await ch.delete(`Scrim match #${matchId} finished`).catch(e =>
              logger.warn('scrimAutomation.channel.delete_failed', { matchId, channelId: ch.id, error: e.message })
            );
          }

          // Then delete the category itself
          const category = guild.channels.cache.get(categoryId);
          if (category) {
            await category.delete(`Scrim match #${matchId} finished`).catch(e =>
              logger.warn('scrimAutomation.category.delete_failed', { matchId, categoryId, error: e.message })
            );
          }

          await pool.query(
            `UPDATE scrim_match SET discord_category_id = NULL WHERE match_id = $1`,
            [matchId]
          );

          logger.info('scrimAutomation.channels.deleted', { matchId, categoryId });
        } catch (err) {
          logger.warn('scrimAutomation.channels.delete_failed', { matchId, error: err.message });
        }
      };

      // ── Post a scrim request announcement to the support server ───────────
      //
      // Sends an embed to the configured scrims channel, pinging the game's
      // Discord role so subscribed members are notified. Stores the message ID
      // in scrim_request.discord_announcement_message_id for later deletion.
      const postScrimRequestAnnouncement = async ({
        requestId, teamId, uniId, gameId, matchType, message, scheduledAt, db,
      }) => {
        const cfg = await getConfig();
        const supportServerId = cfg['support_server_id'];
        if (!supportServerId) {
          logger.warn('scrimAutomation.announcement.no_support_server', { requestId });
          return;
        }

        // Fetch the scrims channel ID from platform_config
        let scrimsChannelId;
        try {
          const chRes = await (db || pool).query(
            `SELECT value FROM platform_config WHERE key = 'support_server_scrims_channel_id'`
          );
          scrimsChannelId = chRes.rows[0]?.value;
        } catch (err) {
          logger.warn('scrimAutomation.announcement.channel_config_failed', { requestId, error: err.message });
          return;
        }
        if (!scrimsChannelId) {
          logger.warn('scrimAutomation.announcement.no_scrims_channel', { requestId });
          return;
        }

        // Fetch team, uni, game details (discord_role_id added in migration 134 - degrade gracefully)
        let details;
        try {
          const detailRes = await (db || pool).query(
            `SELECT t.team_name,
                    u.uni_name, u.url_slug AS uni_slug,
                    g.game_name, g.image_url AS game_image_url, g.discord_role_id AS game_role_id
             FROM team t
             JOIN university u ON u.uni_id = t.uni_id
             JOIN game g ON g.game_id = t.game_id
             WHERE t.team_id = $1`,
            [teamId]
          ).catch(() =>
            // Fallback: query without discord_role_id in case migration 134 not yet applied
            (db || pool).query(
              `SELECT t.team_name,
                      u.uni_name, u.url_slug AS uni_slug,
                      g.game_name, g.image_url AS game_image_url, NULL::text AS game_role_id
               FROM team t
               JOIN university u ON u.uni_id = t.uni_id
               JOIN game g ON g.game_id = t.game_id
               WHERE t.team_id = $1`,
              [teamId]
            )
          );
          if (!detailRes.rows.length) {
            logger.warn('scrimAutomation.announcement.team_not_found', { requestId, teamId });
            return;
          }
          details = detailRes.rows[0];
        } catch (err) {
          logger.warn('scrimAutomation.announcement.details_failed', { requestId, teamId, error: err.message });
          return;
        }

        const { team_name, uni_name, uni_slug, game_name, game_image_url, game_role_id } = details;

        const guild = await client.guilds.fetch(supportServerId).catch(() => null);
        if (!guild) {
          logger.warn('scrimAutomation.announcement.guild_not_found', { requestId, supportServerId });
          return;
        }

        const channel = await guild.channels.fetch(scrimsChannelId).catch(() => null);
        if (!channel) {
          logger.warn('scrimAutomation.announcement.channel_not_found', { requestId, scrimsChannelId });
          return;
        }

        // Build embed
        const { EmbedBuilder } = discord;
        const matchTypeLabel = matchType === 'exhibition' ? 'Exhibition' : 'Scrim';
        const embed = new EmbedBuilder()
          .setTitle(`${matchTypeLabel} Request - ${game_name}`)
          .setDescription(
            `**${team_name}** (${uni_name}) is looking for a ${matchTypeLabel.toLowerCase()} opponent!` +
            (message ? `\n\n${message}` : '')
          )
          .addFields(
            { name: 'Game', value: game_name, inline: true },
            { name: 'University', value: uni_name, inline: true },
            { name: 'Type', value: matchTypeLabel, inline: true },
          )
          .setColor(matchType === 'exhibition' ? 0xf59e0b : 0x6366f1)
          .setTimestamp()
          .setFooter({ text: `Request #${requestId}` });

        if (scheduledAt) {
          const d = new Date(scheduledAt);
          embed.addFields({ name: 'Scheduled', value: `<t:${Math.floor(d.getTime() / 1000)}:F>`, inline: true });
        }

        if (game_image_url) {
          embed.setThumbnail(game_image_url);
        }

        // Mention the game ping role if configured
        const pingContent = game_role_id ? `<@&${game_role_id}>` : '';

        try {
          const msg = await channel.send({
            content: pingContent || undefined,
            embeds: [embed],
          });

          // Persist message ID for deletion later
          await (db || pool).query(
            `UPDATE scrim_request SET discord_announcement_message_id = $1 WHERE request_id = $2`,
            [msg.id, requestId]
          );

          logger.info('scrimAutomation.announcement.posted', { requestId, messageId: msg.id });
        } catch (err) {
          logger.warn('scrimAutomation.announcement.send_failed', { requestId, error: err.message });
        }
      };

      // ── Delete a scrim request announcement ────────────────────────────────
      const deleteScrimRequestAnnouncement = async (requestId, db) => {
        const cfg = await getConfig();
        const supportServerId = cfg['support_server_id'];
        if (!supportServerId) return;

        let messageId, channelId;
        try {
          const [msgRes, chRes] = await Promise.all([
            (db || pool).query(
              `SELECT discord_announcement_message_id FROM scrim_request WHERE request_id = $1`,
              [requestId]
            ).catch(() => ({ rows: [] })), // degrade if migration 134 not yet applied
            (db || pool).query(
              `SELECT value FROM platform_config WHERE key = 'support_server_scrims_channel_id'`
            ),
          ]);
          messageId = msgRes.rows[0]?.discord_announcement_message_id;
          channelId = chRes.rows[0]?.value;
        } catch (err) {
          logger.warn('scrimAutomation.announcement.delete_info_failed', { requestId, error: err.message });
          return;
        }

        if (!messageId || !channelId) return;

        const guild = await client.guilds.fetch(supportServerId).catch(() => null);
        if (!guild) return;

        const channel = await guild.channels.fetch(channelId).catch(() => null);
        if (!channel) return;

        const msg = await channel.messages.fetch(messageId).catch(() => null);
        if (msg) {
          await msg.delete(`Scrim request #${requestId} cancelled`).catch(err =>
            logger.warn('scrimAutomation.announcement.message_delete_failed', { requestId, messageId, error: err.message })
          );
        }

        await (db || pool).query(
          `UPDATE scrim_request SET discord_announcement_message_id = NULL WHERE request_id = $1`,
          [requestId]
        ).catch(() => null);
      };

      return {
        createScrimChannels,
        deleteScrimChannels,
        postScrimRequestAnnouncement,
        deleteScrimRequestAnnouncement,
      };
    },
  };
}
