/**
 * scrimRoles feature
 *
 * Manages the "scrim ping roles" message in the support server's scrim roles channel.
 * The message contains one button per active game; clicking a button toggles the user's
 * game-specific ping role (add if they don't have it, remove if they do).
 *
 * Config keys (platform_config):
 *   support_server_id                  - guild ID of the support server
 *   support_server_scrim_roles_channel_id - the channel to post/manage the message in
 *   support_server_scrim_roles_message_id - stored after first post so we can update/delete
 *
 * Per-game config (game.discord_role_id) - the role to toggle.
 *
 * The message is posted or re-posted via postOrRefreshRolesMessage(), which is called
 * from the admin route POST /api/admin/support-server/post-scrim-roles.
 */

import logger from '../../../utils/logger.js';

const BUTTON_ID_PREFIX = 'scrim_role_toggle_';

export function createScrimRolesFeature() {
  return {
    name: 'scrimRoles',

    async init({ client, pool, discord }) {
      const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = discord;

      // ── Config helpers ─────────────────────────────────────────────────────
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
               'support_server_scrim_roles_channel_id',
               'support_server_scrim_roles_message_id'
             )`
          );
          const map = {};
          for (const row of res.rows) map[row.key] = row.value;
          configCache = map;
          configFetchedAt = Date.now();
          return map;
        } catch (err) {
          logger.warn('scrimRoles.config.load_failed', { error: err.message });
          return {};
        }
      };

      const setConfigKey = async (key, value) => {
        if (value === null) {
          await pool.query('DELETE FROM platform_config WHERE key = $1', [key]);
        } else {
          await pool.query(
            `INSERT INTO platform_config (key, value) VALUES ($1, $2)
             ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
            [key, value]
          );
        }
        configFetchedAt = 0; // invalidate cache
      };

      // ── Fetch active games that have a discord_role_id set ────────────────
      const getGamesWithRoles = async () => {
        try {
          const res = await pool.query(
            `SELECT game_id, game_name, discord_role_id
             FROM game
             WHERE discord_role_id IS NOT NULL
             ORDER BY game_name ASC`
          );
          return res.rows;
        } catch (err) {
          logger.warn('scrimRoles.games.fetch_failed', { error: err.message });
          return [];
        }
      };

      // ── Build the embed + button rows ─────────────────────────────────────
      const buildMessage = (games) => {
        const embed = new EmbedBuilder()
          .setTitle('Scrim Ping Roles')
          .setDescription(
            'Click a button below to subscribe or unsubscribe from ping notifications ' +
            'when scrim requests are posted for that game.\n\n' +
            'Clicking again will **remove** the role.'
          )
          .setColor(0x5865f2);

        if (games.length === 0) {
          embed.setFooter({ text: 'No games with ping roles configured yet.' });
          return { embeds: [embed], components: [] };
        }

        // Discord allows max 5 buttons per row and max 5 rows per message (25 buttons total)
        const rows = [];
        for (let i = 0; i < games.length; i += 5) {
          const row = new ActionRowBuilder();
          const chunk = games.slice(i, i + 5);
          for (const game of chunk) {
            row.addComponents(
              new ButtonBuilder()
                .setCustomId(`${BUTTON_ID_PREFIX}${game.game_id}`)
                .setLabel(game.game_name)
                .setStyle(ButtonStyle.Secondary)
            );
          }
          rows.push(row);
          if (rows.length === 5) break; // hard Discord limit
        }

        return { embeds: [embed], components: rows };
      };

      // ── Post or refresh the roles message ────────────────────────────────
      // Returns the message ID on success, null on failure.
      // Pass a db pool-compatible object for external calls (from admin route).
      const postOrRefreshRolesMessage = async (externalDb) => {
        const dbToUse = externalDb || pool;
        const cfg = await getConfig();
        const supportServerId   = cfg['support_server_id'];
        const channelId         = cfg['support_server_scrim_roles_channel_id'];
        const existingMessageId = cfg['support_server_scrim_roles_message_id'];

        if (!supportServerId || !channelId) {
          logger.warn('scrimRoles.post.missing_config', { hasSupportServerId: !!supportServerId, hasChannelId: !!channelId });
          return null;
        }

        const guild = await client.guilds.fetch(supportServerId).catch(() => null);
        if (!guild) {
          logger.warn('scrimRoles.post.guild_not_found', { supportServerId });
          return null;
        }

        const channel = await guild.channels.fetch(channelId).catch(() => null);
        if (!channel) {
          logger.warn('scrimRoles.post.channel_not_found', { channelId });
          return null;
        }

        const games = await getGamesWithRoles();
        const messagePayload = buildMessage(games);

        try {
          // Try to edit the existing message first; if it's gone, post a new one
          if (existingMessageId) {
            const existing = await channel.messages.fetch(existingMessageId).catch(() => null);
            if (existing) {
              await existing.edit(messagePayload);
              logger.info('scrimRoles.message.updated', { messageId: existingMessageId });
              return existingMessageId;
            }
          }

          // Post a fresh message
          const msg = await channel.send(messagePayload);
          await setConfigKey('support_server_scrim_roles_message_id', msg.id);
          logger.info('scrimRoles.message.posted', { messageId: msg.id, channelId });
          return msg.id;
        } catch (err) {
          logger.warn('scrimRoles.message.post_failed', { error: err.message });
          return null;
        }
      };

      // ── Handle button interactions ────────────────────────────────────────
      client.on('interactionCreate', async (interaction) => {
        if (!interaction.isButton()) return;
        if (!interaction.customId.startsWith(BUTTON_ID_PREFIX)) return;

        const gameIdStr = interaction.customId.slice(BUTTON_ID_PREFIX.length);
        const gameId = parseInt(gameIdStr, 10);
        if (isNaN(gameId)) return;

        // Defer ephemerally so we have time to do the DB/role ops
        await interaction.deferReply({ ephemeral: true }).catch(() => null);

        try {
          // Look up the game's role
          const gameRes = await pool.query(
            `SELECT game_name, discord_role_id FROM game WHERE game_id = $1`,
            [gameId]
          );
          if (!gameRes.rows.length || !gameRes.rows[0].discord_role_id) {
            await interaction.editReply({ content: 'This game ping role is not currently configured.' }).catch(() => null);
            return;
          }

          const { game_name, discord_role_id } = gameRes.rows[0];
          const member = interaction.member;

          if (member.roles.cache.has(discord_role_id)) {
            await member.roles.remove(discord_role_id, 'Scrim roles channel opt-out');
            await interaction.editReply({
              content: `Removed the **${game_name}** scrim ping role. You will no longer be pinged for ${game_name} scrim requests.`,
            }).catch(() => null);
          } else {
            await member.roles.add(discord_role_id, 'Scrim roles channel opt-in');
            await interaction.editReply({
              content: `Added the **${game_name}** scrim ping role. You will now be pinged when ${game_name} scrim requests are posted.`,
            }).catch(() => null);
          }
        } catch (err) {
          logger.warn('scrimRoles.interaction.error', { gameId, error: err.message });
          await interaction.editReply({ content: 'Something went wrong. Please try again.' }).catch(() => null);
        }
      });

      logger.info('scrimRoles.init', { event: 'scrimRoles.listening' });

      return { postOrRefreshRolesMessage };
    },
  };
}
