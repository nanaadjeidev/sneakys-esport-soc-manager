/**
 * Committee Discord slash commands
 *
 * /uni info          - University summary
 * /uni teams         - List teams
 * /uni members       - List committee members
 * /uni events        - Upcoming events
 * /uni achievements  - Recent achievements
 * /uni news          - Recent published articles
 * /uni stats         - Extended statistics
 * /team info <name>  - Team roster and results
 * /team list [game]  - List teams, optionally filtered by game
 * /team add <@user> <team>     - Add member to team (manage_teams)
 * /team captain <@user> <team> - Set team captain (manage_teams)
 * /profile <@user>   - Platform profile for a Discord user (global)
 * /me profile        - Your own profile (global)
 * /me teams          - Your teams (global)
 * /me tasks          - Your assigned tasks (global)
 * /trials list       - Active trial signups
 * /trials info <game>- Trial details + signup count
 * /welfare list      - List welfare tickets (manage_welfare)
 * /welfare view <id> - View a welfare ticket (manage_welfare)
 * /welfare assign <id> <@user> - Assign welfare ticket (manage_welfare)
 * /welfare close <id>- Close a welfare ticket (manage_welfare)
 * /members search <q>- Search platform members by name
 * /members recent    - Most recently joined members
 * /scrims board      - Open scrim / exhibition requests
 * /task list         - List tasks (manage_tasks)
 * /task done <id>    - Mark task done (manage_tasks)
 * /task assign <id> <@user> - Assign task (manage_tasks)
 * /task create <title>       - Create a task (manage_tasks)
 */

import logger from '../../../utils/logger.js';

export function createCommitteeCommandsFeature() {
  return {
    name: 'committeeCommands',
    async init({ client, pool, env }) {
      const token    = env.DISCORD_BOT_TOKEN;
      const clientId = env.DISCORD_CLIENT_ID;

      if (!clientId) {
        logger.warn('discord.commands.client_id_missing', { category: 'discord' });
        return {};
      }

      let REST, Routes, SlashCommandBuilder, ContextMenuCommandBuilder, ApplicationCommandType,
          ApplicationIntegrationType, InteractionContextType,
          ModalBuilder, ActionRowBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder;
      try {
        ({
          REST, Routes, SlashCommandBuilder, ContextMenuCommandBuilder, ApplicationCommandType,
          ApplicationIntegrationType, InteractionContextType,
          ModalBuilder, ActionRowBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder,
        } = await import('discord.js'));
      } catch (err) {
        logger.error('discord.commands.import_failed', { category: 'discord', error: err.message });
        return {};
      }

      const rest = new REST({ version: '10' }).setToken(token);

      // --------------- command definitions ---------------

      const uniCommand = new SlashCommandBuilder()
        .setName('uni')
        .setDescription('University information (public)')
        .addSubcommand(sub =>
          sub.setName('info').setDescription('Show university summary')
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .addSubcommand(sub =>
          sub.setName('teams').setDescription('List all teams')
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .addSubcommand(sub =>
          sub.setName('members').setDescription('List committee members')
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .addSubcommand(sub =>
          sub.setName('events').setDescription('Upcoming university events')
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .addSubcommand(sub =>
          sub.setName('achievements').setDescription('Recent university achievements')
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .addSubcommand(sub =>
          sub.setName('news').setDescription('Recent published articles / news')
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .addSubcommand(sub =>
          sub.setName('stats').setDescription('Extended university statistics')
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .toJSON();

      const teamCommand = new SlashCommandBuilder()
        .setName('team')
        .setDescription('Team commands')
        .addSubcommand(sub =>
          sub.setName('info')
            .setDescription('Show team roster and results (public)')
            .addStringOption(opt => opt.setName('name').setDescription('Team name').setRequired(true))
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .addSubcommand(sub =>
          sub.setName('list')
            .setDescription('List all teams, optionally filtered by game (public)')
            .addStringOption(opt => opt.setName('game').setDescription('Filter by game name (partial match)').setRequired(false))
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .addSubcommand(sub =>
          sub.setName('add')
            .setDescription('Add a member to a team (requires manage_teams)')
            .addUserOption(opt => opt.setName('member').setDescription('Discord user to add').setRequired(true))
            .addStringOption(opt => opt.setName('team').setDescription('Team name').setRequired(true))
        )
        .addSubcommand(sub =>
          sub.setName('captain')
            .setDescription('Set team captain (requires manage_teams)')
            .addUserOption(opt => opt.setName('member').setDescription('Discord user to make captain').setRequired(true))
            .addStringOption(opt => opt.setName('team').setDescription('Team name').setRequired(true))
        )
        .toJSON();

      const profileCommand = new SlashCommandBuilder()
        .setName('profile')
        .setDescription('Look up a platform profile for a Discord user (public)')
        .addUserOption(opt => opt.setName('member').setDescription('Discord user').setRequired(true))
        .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        .toJSON();

      const taskCommand = new SlashCommandBuilder()
        .setName('task')
        .setDescription('Committee task management (requires manage_tasks)')
        .addSubcommand(sub =>
          sub.setName('list')
            .setDescription('List tasks')
            .addStringOption(opt =>
              opt.setName('status').setDescription('Filter by status').setRequired(false)
                .addChoices(
                  { name: 'Pending',     value: 'pending'     },
                  { name: 'In Progress', value: 'in_progress' },
                  { name: 'Completed',   value: 'completed'   },
                )
            )
        )
        .addSubcommand(sub =>
          sub.setName('done')
            .setDescription('Mark a task as done')
            .addIntegerOption(opt => opt.setName('id').setDescription('Task ID').setRequired(true))
        )
        .addSubcommand(sub =>
          sub.setName('assign')
            .setDescription('Assign a task to a team member')
            .addIntegerOption(opt => opt.setName('id').setDescription('Task ID').setRequired(true))
            .addUserOption(opt => opt.setName('member').setDescription('Discord user to assign').setRequired(true))
        )
        .addSubcommand(sub =>
          sub.setName('create')
            .setDescription('Create a new task')
            .addStringOption(opt => opt.setName('title').setDescription('Task title').setRequired(true).setMaxLength(200))
            .addStringOption(opt =>
              opt.setName('priority').setDescription('Priority level').setRequired(false)
                .addChoices(
                  { name: 'Low',    value: 'low'    },
                  { name: 'Medium', value: 'medium' },
                  { name: 'High',   value: 'high'   },
                  { name: 'Urgent', value: 'urgent' },
                )
            )
            .addUserOption(opt => opt.setName('assign').setDescription('Assign to a Discord user').setRequired(false))
        )
        .toJSON();

      const welfareCommand = new SlashCommandBuilder()
        .setName('welfare')
        .setDescription('Welfare ticket management (requires manage_welfare)')
        .addSubcommand(sub =>
          sub.setName('list')
            .setDescription('List welfare tickets')
            .addStringOption(opt =>
              opt.setName('status').setDescription('Filter by status (default: open)').setRequired(false)
                .addChoices(
                  { name: 'Open',        value: 'open'        },
                  { name: 'In Progress', value: 'in_progress' },
                  { name: 'Resolved',    value: 'resolved'    },
                  { name: 'Closed',      value: 'closed'      },
                )
            )
        )
        .addSubcommand(sub =>
          sub.setName('view')
            .setDescription('View a welfare ticket by its reference number')
            .addStringOption(opt => opt.setName('ref').setDescription('Ticket reference (e.g. WEL-001)').setRequired(true))
        )
        .addSubcommand(sub =>
          sub.setName('assign')
            .setDescription('Assign a welfare ticket to a committee member')
            .addStringOption(opt => opt.setName('ref').setDescription('Ticket reference').setRequired(true))
            .addUserOption(opt => opt.setName('member').setDescription('Discord user to assign').setRequired(true))
        )
        .addSubcommand(sub =>
          sub.setName('close')
            .setDescription('Close/resolve a welfare ticket')
            .addStringOption(opt => opt.setName('ref').setDescription('Ticket reference').setRequired(true))
        )
        .toJSON();

      const trialsCommand = new SlashCommandBuilder()
        .setName('trials')
        .setDescription('Trial session information (public)')
        .addSubcommand(sub =>
          sub.setName('list')
            .setDescription('List active open trial sessions')
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .addSubcommand(sub =>
          sub.setName('info')
            .setDescription('Details for a specific game trial')
            .addStringOption(opt => opt.setName('game').setDescription('Game name (partial match)').setRequired(true))
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .toJSON();

      const meCommand = new SlashCommandBuilder()
        .setName('me')
        .setDescription('Your platform profile and activity')
        .addSubcommand(sub =>
          sub.setName('profile').setDescription('Show your platform profile')
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .addSubcommand(sub =>
          sub.setName('teams').setDescription('Show your current teams')
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .addSubcommand(sub =>
          sub.setName('tasks').setDescription('Show your assigned tasks')
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .toJSON();

      const membersCommand = new SlashCommandBuilder()
        .setName('members')
        .setDescription('Search and browse platform members (public)')
        .addSubcommand(sub =>
          sub.setName('search')
            .setDescription('Search members by name or username')
            .addStringOption(opt => opt.setName('query').setDescription('Search query').setRequired(true).setMaxLength(50))
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .addSubcommand(sub =>
          sub.setName('recent')
            .setDescription('Most recently joined members')
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .toJSON();

      const scrimsCommand = new SlashCommandBuilder()
        .setName('scrims')
        .setDescription('Scrim and exhibition match board (public)')
        .addSubcommand(sub =>
          sub.setName('board')
            .setDescription('Show open scrim and exhibition requests')
            .addStringOption(opt => opt.setName('game').setDescription('Filter by game name (partial match)').setRequired(false))
            .addStringOption(opt =>
              opt.setName('type').setDescription('Filter by match type').setRequired(false)
                .addChoices(
                  { name: 'Scrims',      value: 'scrim'      },
                  { name: 'Exhibition',  value: 'exhibition' },
                )
            )
            .addBooleanOption(opt => opt.setName('private').setDescription('Only show response to you').setRequired(false))
        )
        .toJSON();

      const commands = [uniCommand, teamCommand, profileCommand, taskCommand,
                        welfareCommand, trialsCommand, meCommand, membersCommand, scrimsCommand];

      // --------------- context menu commands ---------------

      // "View Profile" - available everywhere including user-install context (DMs, private channels)
      const viewProfileCtx = {
        ...new ContextMenuCommandBuilder()
          .setName('View Profile')
          .setType(ApplicationCommandType.User)
          .toJSON(),
        integration_types: [
          ApplicationIntegrationType.GuildInstall,
          ApplicationIntegrationType.UserInstall,
        ],
        contexts: [
          InteractionContextType.Guild,
          InteractionContextType.BotDM,
          InteractionContextType.PrivateChannel,
        ],
      };

      // Guild-only context menus (need guild → university resolution)
      const addToTeamCtx = {
        ...new ContextMenuCommandBuilder()
          .setName('Add to Team')
          .setType(ApplicationCommandType.User)
          .toJSON(),
        integration_types: [ApplicationIntegrationType.GuildInstall],
        contexts: [InteractionContextType.Guild],
      };

      const setCaptainCtx = {
        ...new ContextMenuCommandBuilder()
          .setName('Set as Captain')
          .setType(ApplicationCommandType.User)
          .toJSON(),
        integration_types: [ApplicationIntegrationType.GuildInstall],
        contexts: [InteractionContextType.Guild],
      };

      // "Show Teams" - available everywhere like View Profile
      const showTeamsCtx = {
        ...new ContextMenuCommandBuilder()
          .setName('Show Teams')
          .setType(ApplicationCommandType.User)
          .toJSON(),
        integration_types: [
          ApplicationIntegrationType.GuildInstall,
          ApplicationIntegrationType.UserInstall,
        ],
        contexts: [
          InteractionContextType.Guild,
          InteractionContextType.BotDM,
          InteractionContextType.PrivateChannel,
        ],
      };

      // Guild-scoped context menus (added alongside slash commands per guild)
      const guildContextMenus = [addToTeamCtx, setCaptainCtx];

      // --------------- helpers ---------------

      const guildUniCache = new Map();
      const CACHE_TTL = 60_000;

      const getUniForGuild = async (guildId) => {
        const cached = guildUniCache.get(guildId);
        if (cached && Date.now() - cached.fetchedAt < CACHE_TTL) return cached.uni;
        try {
          const res = await pool.query(
            `SELECT uni_id, uni_name, society_name, is_premium, discord_guild_id, committee_guild_id
             FROM University WHERE discord_guild_id = $1 OR committee_guild_id = $1 LIMIT 1`,
            [guildId]
          );
          const uni = res.rows[0] || null;
          guildUniCache.set(guildId, { uni, fetchedAt: Date.now() });
          return uni;
        } catch {
          return null;
        }
      };

      const getUserForDiscord = async (discordId, uniId) => {
        try {
          const res = await pool.query(
            `SELECT user_id, display_name, username FROM "User"
             WHERE discord_id = $1 AND uni_id = $2 AND verified = TRUE LIMIT 1`,
            [discordId, uniId]
          );
          return res.rows[0] || null;
        } catch {
          return null;
        }
      };

      const hasPerm = async (discordId, uniId, permType) => {
        try {
          const user = await getUserForDiscord(discordId, uniId);
          if (!user) return false;
          const res = await pool.query(
            `SELECT EXISTS (
               SELECT 1 FROM usercommitteerole ucr
               JOIN committeerole cr ON ucr.role_id = cr.role_id
               LEFT JOIN rolepermission rp ON cr.role_id = rp.role_id
               WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
                 AND (cr.is_president = TRUE OR rp.permission_type = 'admin' OR rp.permission_type = $3)
             ) AS has_perm`,
            [user.user_id, uniId, permType]
          );
          return res.rows[0]?.has_perm || false;
        } catch {
          return false;
        }
      };

      // --------------- buildProfileEmbed helper ---------------

      /**
       * Build a rich embed for a platform user looked up by their Discord ID.
       * @param {object} discordUser - Discord.js User object (for fallback avatar)
       * @param {number|null} uniId  - Optional university filter (null = search globally)
       * @returns {EmbedBuilder|null}
       */
      const buildProfileEmbed = async (discordUser, uniId = null) => {
        const params = uniId ? [discordUser.id, uniId] : [discordUser.id];
        const uniFilter = uniId ? 'AND u.uni_id = $2' : '';

        const userRes = await pool.query(
          `SELECT u.user_id, u.display_name, u.username, u.bio, u.pronouns,
                  u.preferred_playstyle, u.course, u.graduation_year,
                  u.real_name, u.show_real_name, u.is_premium, u.created_at,
                  u.avatar_url, u.accent_color,
                  uni.uni_name, uni.society_name
           FROM "User" u
           JOIN University uni ON uni.uni_id = u.uni_id
           WHERE u.discord_id = $1 AND u.verified = TRUE ${uniFilter}
           LIMIT 1`,
          params
        );
        if (!userRes.rows.length) return null;
        const u = userRes.rows[0];

        const [committeeRes, teamsRes, gameProfilesRes, exhibitionRes] = await Promise.all([
          pool.query(
            `SELECT cr.role_name
             FROM usercommitteerole ucr
             JOIN committeerole cr ON cr.role_id = ucr.role_id
             WHERE ucr.user_id = $1 AND ucr.is_active = TRUE
             ORDER BY cr.role_name`,
            [u.user_id]
          ),
          pool.query(
            `SELECT t.team_id, t.team_name, g.game_name,
                    tu.player_role, (t.captain_id = $1) AS is_captain
             FROM teamuser tu
             JOIN team t ON t.team_id = tu.team_id
             JOIN game g ON g.game_id = t.game_id
             WHERE tu.user_id = $1 AND tu.is_active = TRUE AND t.is_active = TRUE
             ORDER BY g.game_name, t.team_name`,
            [u.user_id]
          ),
          pool.query(
            `SELECT g.game_name, ugp.rank_label, ugp.role_label
             FROM user_game_profile ugp
             JOIN game g ON g.game_id = ugp.game_id
             WHERE ugp.user_id = $1
             ORDER BY g.game_name`,
            [u.user_id]
          ),
          pool.query(
            `SELECT
               SUM(CASE WHEN sr.result_status = 'confirmed' AND sr.winner_team_id = tu.team_id THEN 1 ELSE 0 END) AS wins,
               SUM(CASE WHEN sr.result_status = 'confirmed' AND sr.winner_team_id IS NOT NULL
                        AND sr.winner_team_id != tu.team_id
                        AND (sm.challenger_team_id = tu.team_id OR sm.challenged_team_id = tu.team_id) THEN 1 ELSE 0 END) AS losses,
               SUM(CASE WHEN sr.result_status = 'confirmed' AND sr.winner_team_id IS NULL
                        AND (sm.challenger_team_id = tu.team_id OR sm.challenged_team_id = tu.team_id) THEN 1 ELSE 0 END) AS draws
             FROM teamuser tu
             JOIN scrim_match sm ON (sm.challenger_team_id = tu.team_id OR sm.challenged_team_id = tu.team_id)
             LEFT JOIN scrim_result sr ON sr.match_id = sm.match_id
             WHERE tu.user_id = $1 AND sm.match_type = 'exhibition'`,
            [u.user_id]
          ),
        ]);

        const displayName = u.display_name || u.username;
        let colorInt = 0x5865F2; // Discord blurple default
        if (u.accent_color) {
          const hex = u.accent_color.replace('#', '');
          const parsed = parseInt(hex, 16);
          if (!isNaN(parsed)) colorInt = parsed;
        } else if (u.is_premium) {
          colorInt = 0xF59E0B; // amber for premium
        }

        const embed = new EmbedBuilder()
          .setColor(colorInt)
          .setTitle(`${u.is_premium ? '\u2605 ' : ''}${displayName}`)
          .setTimestamp();

        // Thumbnail: platform avatar or Discord avatar
        const thumbnail = u.avatar_url || discordUser.displayAvatarURL({ size: 256 });
        embed.setThumbnail(thumbnail);

        // Description: pronouns, playstyle, bio
        const descParts = [];
        if (u.pronouns) descParts.push(`*${u.pronouns}*`);
        if (u.preferred_playstyle) {
          const label = u.preferred_playstyle.charAt(0).toUpperCase() + u.preferred_playstyle.slice(1);
          descParts.push(`Playstyle: **${label}**`);
        }
        if (u.bio) {
          const bioText = u.bio.length > 280 ? u.bio.slice(0, 280) + '…' : u.bio;
          descParts.push(`\n${bioText}`);
        }
        if (descParts.length) embed.setDescription(descParts.join(' · ').replace(' · \n', '\n'));

        // University
        const uniText = u.uni_name + (u.society_name ? ` - ${u.society_name}` : '');
        embed.addFields({ name: 'University', value: uniText, inline: true });

        // Course
        if (u.course || u.graduation_year) {
          const parts = [u.course, u.graduation_year ? `Class of ${u.graduation_year}` : null].filter(Boolean);
          embed.addFields({ name: 'Course', value: parts.join(' · '), inline: true });
        }

        // Member since
        embed.addFields({
          name: 'Member Since',
          value: new Date(u.created_at).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }),
          inline: true,
        });

        // Committee roles
        if (committeeRes.rows.length) {
          embed.addFields({
            name: 'Committee',
            value: committeeRes.rows.map(r => r.role_name).join(', '),
            inline: false,
          });
        }

        // Teams
        if (teamsRes.rows.length) {
          const teamLines = teamsRes.rows.map(t => {
            const cap = t.is_captain ? ' **(C)**' : '';
            const role = t.player_role ? ` - ${t.player_role}` : '';
            return `**${t.team_name}**${cap} · ${t.game_name}${role}`;
          });
          embed.addFields({
            name: `Teams (${teamsRes.rows.length})`,
            value: teamLines.join('\n'),
            inline: false,
          });
        }

        // Game profiles
        if (gameProfilesRes.rows.length) {
          const gpLines = gameProfilesRes.rows.map(gp => {
            const rank = gp.rank_label ? ` · ${gp.rank_label}` : '';
            const role = gp.role_label ? ` · ${gp.role_label}` : '';
            return `**${gp.game_name}**${rank}${role}`;
          });
          embed.addFields({ name: 'Game Profiles', value: gpLines.join('\n'), inline: false });
        }

        // Exhibition record
        const ex = exhibitionRes.rows[0];
        const w = parseInt(ex?.wins || 0);
        const l = parseInt(ex?.losses || 0);
        const d = parseInt(ex?.draws || 0);
        if (w + l + d > 0) {
          embed.addFields({
            name: 'Exhibition Record',
            value: `${w}W / ${l}L / ${d}D`,
            inline: true,
          });
        }

        // Footer
        const footerParts = [`@${u.username}`];
        if (u.is_premium) footerParts.push('Premium Member');
        embed.setFooter({ text: footerParts.join(' · ') });

        return embed;
      };

      // --------------- register commands ---------------

      const registerForGuild = async (guildId) => {
        try {
          await rest.put(
            Routes.applicationGuildCommands(clientId, guildId),
            { body: [...commands, ...guildContextMenus] }
          );
        } catch (err) {
          logger.warn('discord.commands.guild_registration_failed', { category: 'discord', guildId, error: err.message });
        }
      };

      // Register globally: context menus that work everywhere + /profile + /me
      const registerGlobal = async () => {
        try {
          await rest.put(Routes.applicationCommands(clientId), {
            body: [viewProfileCtx, showTeamsCtx, profileCommand, meCommand],
          });
          logger.info('discord.commands.global_registered', { category: 'discord' });
        } catch (err) {
          logger.warn('discord.commands.global_registration_failed', { category: 'discord', error: err.message });
        }
      };

      client.once('ready', async () => {
        try {
          const linkedRes = await pool.query(
            `SELECT discord_guild_id, committee_guild_id FROM University
             WHERE discord_guild_id IS NOT NULL OR committee_guild_id IS NOT NULL`
          );
          const guildIds = new Set();
          for (const row of linkedRes.rows) {
            if (row.discord_guild_id) guildIds.add(row.discord_guild_id);
            if (row.committee_guild_id) guildIds.add(row.committee_guild_id);
          }
          await Promise.all([...guildIds].map(id => registerForGuild(id)));
          await registerGlobal();
          logger.info('discord.commands.guilds_registered', { category: 'discord', guildCount: guildIds.size });
        } catch (err) {
          logger.error('discord.commands.registration_error', { category: 'discord', error: err.message });
        }
      });

      client.on('guildCreate', guild => registerForGuild(guild.id));

      // --------------- interaction handler ---------------

      client.on('interactionCreate', async (interaction) => {
        if (!interaction.isChatInputCommand()) return;
        const cmd = interaction.commandName;
        if (!['uni', 'team', 'profile', 'me', 'task', 'welfare', 'trials', 'members', 'scrims'].includes(cmd)) return;

        // /profile and /me can run globally (no guild required)
        if (cmd === 'profile') {
          const targetUser = interaction.options.getUser('member');
          const wantsPrivate = interaction.options.getBoolean('private') ?? false;
          await interaction.deferReply({ ephemeral: wantsPrivate });
          try {
            // If in a guild, scope to that university; otherwise search globally
            const uniId = interaction.guildId ? (await getUniForGuild(interaction.guildId))?.uni_id ?? null : null;
            const embed = await buildProfileEmbed(targetUser, uniId);
            if (!embed) {
              const scope = uniId ? 'linked to this university' : 'on the platform';
              return interaction.editReply(`${targetUser.username} doesn't have a platform account ${scope}.`);
            }
            return interaction.editReply({ embeds: [embed] });
          } catch (err) {
            logger.error('discord.commands.profile_error', { category: 'discord', error: err.message });
            return interaction.editReply('An error occurred. Please try again.');
          }
        }

        // /me works globally using the caller's discord ID
        if (cmd === 'me') {
          const sub = interaction.options.getSubcommand(false);
          const wantsPrivate = interaction.options.getBoolean('private') ?? false;
          await interaction.deferReply({ ephemeral: wantsPrivate });
          try {
            if (sub === 'profile') {
              const embed = await buildProfileEmbed(interaction.user, null);
              if (!embed) return interaction.editReply("You don't have a linked platform account.");
              return interaction.editReply({ embeds: [embed] });
            }

            if (sub === 'teams') {
              const userRes = await pool.query(
                `SELECT user_id, display_name, username FROM "User" WHERE discord_id = $1 AND verified = TRUE LIMIT 1`,
                [interaction.user.id]
              );
              if (!userRes.rows.length) return interaction.editReply("You don't have a linked platform account.");
              const u = userRes.rows[0];
              const teamsRes = await pool.query(
                `SELECT t.team_name, g.game_name, tu.player_role, (t.captain_id = $1) AS is_captain,
                        uni.uni_name
                 FROM teamuser tu
                 JOIN team t ON t.team_id = tu.team_id
                 JOIN game g ON g.game_id = t.game_id
                 JOIN university uni ON uni.uni_id = t.uni_id
                 WHERE tu.user_id = $1 AND tu.is_active = TRUE AND t.is_active = TRUE
                 ORDER BY g.game_name, t.team_name`,
                [u.user_id]
              );
              if (!teamsRes.rows.length) return interaction.editReply('You are not currently on any teams.');
              const lines = teamsRes.rows.map(t => {
                const cap = t.is_captain ? ' **(C)**' : '';
                const role = t.player_role ? ` - ${t.player_role}` : '';
                return `**${t.team_name}**${cap} · ${t.game_name} · ${t.uni_name}${role}`;
              });
              return interaction.editReply(`**Your Teams (${teamsRes.rows.length})**\n\n${lines.join('\n')}`);
            }

            if (sub === 'tasks') {
              const userRes = await pool.query(
                `SELECT user_id, display_name, username FROM "User" WHERE discord_id = $1 AND verified = TRUE LIMIT 1`,
                [interaction.user.id]
              );
              if (!userRes.rows.length) return interaction.editReply("You don't have a linked platform account.");
              const u = userRes.rows[0];
              const tasksRes = await pool.query(
                `SELECT ct.task_id, ct.title, ct.priority, ct.status, ct.due_date, uni.uni_name
                 FROM committeetask ct
                 JOIN university uni ON uni.uni_id = ct.uni_id
                 WHERE ct.assigned_to = $1 AND ct.status IN ('pending', 'in_progress')
                 ORDER BY CASE ct.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, ct.due_date NULLS LAST
                 LIMIT 15`,
                [u.user_id]
              );
              if (!tasksRes.rows.length) return interaction.editReply('You have no open tasks assigned to you.');
              const PRIO = { urgent: '[URGENT]', high: '[HIGH]', medium: '[MED]', low: '[LOW]' };
              const lines = tasksRes.rows.map(t => {
                const due = t.due_date ? ` · Due ${new Date(t.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : '';
                const status = t.status === 'in_progress' ? ' · In Progress' : '';
                return `${PRIO[t.priority] || ''} **#${t.task_id} ${t.title}**${due}${status}`;
              });
              return interaction.editReply(`**Your Open Tasks (${tasksRes.rows.length})**\n\n${lines.join('\n')}`);
            }
          } catch (err) {
            logger.error('discord.commands.me_error', { category: 'discord', subcommand: sub, error: err.message });
            return interaction.editReply('An error occurred. Please try again.');
          }
        }

        const uni = await getUniForGuild(interaction.guildId);
        if (!uni) {
          return interaction.reply({
            content: 'This server is not linked to a university on the platform.',
            ephemeral: true,
          });
        }

        const sub = interaction.options.getSubcommand(false);

        // Read-only commands are public by default; pass private:true to make them ephemeral
        const isReadOnly = (
          cmd === 'uni' ||
          cmd === 'trials' ||
          cmd === 'members' ||
          cmd === 'scrims' ||
          (cmd === 'team' && (sub === 'info' || sub === 'list'))
        );
        const wantsPrivate = interaction.options.getBoolean('private') ?? false;
        await interaction.deferReply({ ephemeral: !isReadOnly || wantsPrivate });

        try {
          // ==================== /uni ====================
          if (cmd === 'uni') {
            if (sub === 'info') {
              const [memberRes, teamRes] = await Promise.all([
                pool.query(`SELECT COUNT(*) FROM "User" WHERE uni_id = $1 AND verified = TRUE`, [uni.uni_id]),
                pool.query(`SELECT COUNT(*) FROM team WHERE uni_id = $1 AND is_active = TRUE`, [uni.uni_id]),
              ]);
              const lines = [
                `**${uni.uni_name}**${uni.society_name ? ` - ${uni.society_name}` : ''}`,
                `Members: ${memberRes.rows[0].count}`,
                `Teams: ${teamRes.rows[0].count}`,
                uni.is_premium ? 'Premium university' : '',
              ].filter(Boolean);
              return interaction.editReply(lines.join('\n'));
            }

            if (sub === 'teams') {
              const res = await pool.query(
                `SELECT t.team_id, t.team_name, g.game_name,
                        COUNT(tu.user_id) FILTER (WHERE tu.is_active = TRUE) AS member_count
                 FROM team t
                 JOIN game g ON g.game_id = t.game_id
                 LEFT JOIN teamuser tu ON tu.team_id = t.team_id
                 WHERE t.uni_id = $1 AND t.is_active = TRUE
                 GROUP BY t.team_id, t.team_name, g.game_name
                 ORDER BY g.game_name, t.team_name`,
                [uni.uni_id]
              );
              if (!res.rows.length) return interaction.editReply('No teams found.');
              const lines = res.rows.map(t => `**${t.team_name}** (${t.game_name}) - ${t.member_count} member(s)`);
              return interaction.editReply(`**Teams**\n\n${lines.join('\n')}`);
            }

            if (sub === 'members') {
              const res = await pool.query(
                `SELECT u.display_name, u.username, cr.role_name
                 FROM usercommitteerole ucr
                 JOIN "User" u ON u.user_id = ucr.user_id
                 JOIN committeerole cr ON cr.role_id = ucr.role_id
                 WHERE ucr.uni_id = $1 AND ucr.is_active = TRUE
                 ORDER BY cr.role_name, u.display_name`,
                [uni.uni_id]
              );
              if (!res.rows.length) return interaction.editReply('No committee members found.');
              const lines = res.rows.map(m => `**${m.display_name || m.username}** - ${m.role_name}`);
              return interaction.editReply(`**Committee Members**\n\n${lines.join('\n')}`);
            }

            if (sub === 'events') {
              const res = await pool.query(
                `SELECT e.title, e.event_date, e.end_date, e.location, e.event_type, g.game_name
                 FROM universityevent e
                 LEFT JOIN game g ON g.game_id = e.game_id
                 WHERE e.uni_id = $1 AND e.is_visible = TRUE AND e.event_date >= NOW()
                 ORDER BY e.event_date
                 LIMIT 8`,
                [uni.uni_id]
              );
              if (!res.rows.length) return interaction.editReply('No upcoming events found.');
              const TYPE_LABEL = { event: 'Event', tournament: 'Tournament', social: 'Social', tryout: 'Tryout' };
              const lines = res.rows.map(e => {
                const date = new Date(e.event_date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
                const time = new Date(e.event_date).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
                const loc = e.location ? ` · ${e.location}` : '';
                const game = e.game_name ? ` · ${e.game_name}` : '';
                const type = TYPE_LABEL[e.event_type] || e.event_type;
                return `**${e.title}** [${type}${game}]\n${date} at ${time}${loc}`;
              });
              return interaction.editReply(`**Upcoming Events**\n\n${lines.join('\n\n')}`);
            }

            if (sub === 'achievements') {
              const res = await pool.query(
                `SELECT a.competition, a.placement, a.season, a.team_name, g.game_name
                 FROM universityachievement a
                 LEFT JOIN game g ON g.game_id = a.game_id
                 WHERE a.uni_id = $1 AND a.is_visible = TRUE
                 ORDER BY a.display_order, a.created_at DESC
                 LIMIT 10`,
                [uni.uni_id]
              );
              if (!res.rows.length) return interaction.editReply('No achievements listed yet.');
              const lines = res.rows.map(a => {
                const game = a.game_name ? ` (${a.game_name})` : '';
                const team = a.team_name ? ` · ${a.team_name}` : '';
                const season = a.season ? ` · ${a.season}` : '';
                return `**${a.placement}** - ${a.competition}${game}${team}${season}`;
              });
              return interaction.editReply(`**Achievements**\n\n${lines.join('\n')}`);
            }

            if (sub === 'news') {
              const res = await pool.query(
                `SELECT a.title, a.published_at, u.display_name AS author_name, u.username AS author_username
                 FROM universityarticle a
                 LEFT JOIN "User" u ON u.user_id = a.author_id
                 WHERE a.uni_id = $1 AND a.is_published = TRUE
                 ORDER BY a.published_at DESC
                 LIMIT 6`,
                [uni.uni_id]
              );
              if (!res.rows.length) return interaction.editReply('No published articles found.');
              const lines = res.rows.map(a => {
                const date = a.published_at
                  ? new Date(a.published_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                  : 'Unknown date';
                const author = a.author_name || a.author_username ? ` · by ${a.author_name || a.author_username}` : '';
                return `**${a.title}**\n${date}${author}`;
              });
              return interaction.editReply(`**Recent Articles**\n\n${lines.join('\n\n')}`);
            }

            if (sub === 'stats') {
              const [memberRes, teamRes, committeeRes, trialRes, achieveRes, eventRes] = await Promise.all([
                pool.query(`SELECT COUNT(*) FROM "User" WHERE uni_id = $1 AND verified = TRUE`, [uni.uni_id]),
                pool.query(`SELECT COUNT(*) FROM team WHERE uni_id = $1 AND is_active = TRUE`, [uni.uni_id]),
                pool.query(
                  `SELECT COUNT(DISTINCT ucr.user_id) FROM usercommitteerole ucr WHERE ucr.uni_id = $1 AND ucr.is_active = TRUE`,
                  [uni.uni_id]
                ),
                pool.query(
                  `SELECT COUNT(*) FROM trialsession WHERE uni_id = $1 AND status = 'open'`,
                  [uni.uni_id]
                ),
                pool.query(`SELECT COUNT(*) FROM universityachievement WHERE uni_id = $1 AND is_visible = TRUE`, [uni.uni_id]),
                pool.query(
                  `SELECT COUNT(*) FROM universityevent WHERE uni_id = $1 AND is_visible = TRUE AND event_date >= NOW()`,
                  [uni.uni_id]
                ),
              ]);
              const lines = [
                `**${uni.uni_name}**${uni.society_name ? ` - ${uni.society_name}` : ''}${uni.is_premium ? ' (Premium)' : ''}`,
                '',
                `Members: **${memberRes.rows[0].count}**`,
                `Active Teams: **${teamRes.rows[0].count}**`,
                `Committee Members: **${committeeRes.rows[0].count}**`,
                `Open Trials: **${trialRes.rows[0].count}**`,
                `Upcoming Events: **${eventRes.rows[0].count}**`,
                `Achievements Listed: **${achieveRes.rows[0].count}**`,
              ];
              return interaction.editReply(lines.join('\n'));
            }
          }

          // ==================== /team ====================
          if (cmd === 'team') {
            if (sub === 'info') {
              const teamName = interaction.options.getString('name');
              const teamRes = await pool.query(
                `SELECT t.team_id, t.team_name, g.game_name, t.captain_id,
                        cap.display_name AS captain_name, cap.username AS captain_username
                 FROM team t
                 JOIN game g ON g.game_id = t.game_id
                 LEFT JOIN "User" cap ON cap.user_id = t.captain_id
                 WHERE t.uni_id = $1 AND t.is_active = TRUE AND LOWER(t.team_name) LIKE LOWER($2) LIMIT 1`,
                [uni.uni_id, `%${teamName}%`]
              );
              if (!teamRes.rows.length) return interaction.editReply(`No team found matching "${teamName}".`);
              const team = teamRes.rows[0];

              const rosterRes = await pool.query(
                `SELECT u.display_name, u.username, tu.player_role
                 FROM teamuser tu JOIN "User" u ON u.user_id = tu.user_id
                 WHERE tu.team_id = $1 AND tu.is_active = TRUE
                 ORDER BY u.display_name`,
                [team.team_id]
              );

              // W/L/D from exhibition matches
              const resultsRes = await pool.query(
                `SELECT
                   SUM(CASE WHEN sm.status = 'completed' AND sr.result_status = 'confirmed'
                            AND sr.winner_team_id = $1 THEN 1 ELSE 0 END) AS wins,
                   SUM(CASE WHEN sm.status = 'completed' AND sr.result_status = 'confirmed'
                            AND sr.winner_team_id IS NOT NULL AND sr.winner_team_id != $1
                            AND (sm.challenger_team_id = $1 OR sm.challenged_team_id = $1) THEN 1 ELSE 0 END) AS losses,
                   SUM(CASE WHEN sm.status = 'completed' AND sr.result_status = 'confirmed'
                            AND sr.winner_team_id IS NULL
                            AND (sm.challenger_team_id = $1 OR sm.challenged_team_id = $1) THEN 1 ELSE 0 END) AS draws
                 FROM scrim_match sm
                 LEFT JOIN scrim_result sr ON sr.match_id = sm.match_id
                 WHERE (sm.challenger_team_id = $1 OR sm.challenged_team_id = $1)
                   AND sm.match_type = 'exhibition'`,
                [team.team_id]
              );

              const r = resultsRes.rows[0];
              const captainName = team.captain_name || team.captain_username || 'Not set';
              const rosterLines = rosterRes.rows.map(m =>
                `${m.user_id === team.captain_id ? '(C) ' : ''}${m.display_name || m.username}${m.player_role ? ` - ${m.player_role}` : ''}`
              );
              const lines = [
                `**${team.team_name}** - ${team.game_name}`,
                `Captain: ${captainName}`,
                `Record: ${r.wins || 0}W / ${r.losses || 0}L / ${r.draws || 0}D`,
                '',
                '**Roster:**',
                ...rosterLines,
              ];
              return interaction.editReply(lines.join('\n'));
            }

            if (sub === 'list') {
              const gameFilter = interaction.options.getString('game');
              const params = [uni.uni_id];
              const gameClause = gameFilter ? (params.push(`%${gameFilter}%`), `AND LOWER(g.game_name) LIKE LOWER($${params.length})`) : '';
              const res = await pool.query(
                `SELECT t.team_name, g.game_name,
                        COUNT(tu.user_id) FILTER (WHERE tu.is_active = TRUE) AS member_count,
                        cap.display_name AS captain_name, cap.username AS captain_username
                 FROM team t
                 JOIN game g ON g.game_id = t.game_id
                 LEFT JOIN teamuser tu ON tu.team_id = t.team_id
                 LEFT JOIN "User" cap ON cap.user_id = t.captain_id
                 WHERE t.uni_id = $1 AND t.is_active = TRUE ${gameClause}
                 GROUP BY t.team_id, t.team_name, g.game_name, cap.display_name, cap.username
                 ORDER BY g.game_name, t.team_name`,
                params
              );
              if (!res.rows.length) {
                return interaction.editReply(gameFilter ? `No teams found for game matching "${gameFilter}".` : 'No teams found.');
              }
              const lines = res.rows.map(t => {
                const cap = t.captain_name || t.captain_username ? ` · Captain: ${t.captain_name || t.captain_username}` : '';
                return `**${t.team_name}** (${t.game_name}) - ${t.member_count} member(s)${cap}`;
              });
              const header = gameFilter ? `Teams - ${gameFilter}` : 'All Teams';
              return interaction.editReply(`**${header} (${res.rows.length})**\n\n${lines.join('\n')}`);
            }

            if (sub === 'add') {
              if (!await hasPerm(interaction.user.id, uni.uni_id, 'manage_teams')) {
                return interaction.editReply('You need `manage_teams` permission on the platform.');
              }

              const targetUser = interaction.options.getUser('member');
              const teamName   = interaction.options.getString('team');

              const [memberRes, teamRes] = await Promise.all([
                pool.query(
                  `SELECT user_id, display_name, username FROM "User" WHERE discord_id = $1 AND uni_id = $2 LIMIT 1`,
                  [targetUser.id, uni.uni_id]
                ),
                pool.query(
                  `SELECT team_id, team_name FROM team WHERE uni_id = $1 AND is_active = TRUE AND LOWER(team_name) LIKE LOWER($2) LIMIT 1`,
                  [uni.uni_id, `%${teamName}%`]
                ),
              ]);

              if (!memberRes.rows.length) {
                return interaction.editReply(`${targetUser.username} doesn't have a platform account linked to this university.`);
              }
              if (!teamRes.rows.length) {
                return interaction.editReply(`No team found matching "${teamName}".`);
              }

              const { user_id, display_name, username } = memberRes.rows[0];
              const team = teamRes.rows[0];

              // Check if already active member
              const alreadyRes = await pool.query(
                `SELECT 1 FROM teamuser WHERE team_id = $1 AND user_id = $2 AND is_active = TRUE`,
                [team.team_id, user_id]
              );
              if (alreadyRes.rows.length) {
                return interaction.editReply(`**${display_name || username}** is already a member of **${team.team_name}**.`);
              }

              await pool.query(
                `INSERT INTO teamuser (user_id, team_id, joined_at, is_active) VALUES ($1, $2, NOW(), TRUE)`,
                [user_id, team.team_id]
              );
              return interaction.editReply(`Added **${display_name || username}** to **${team.team_name}**.`);
            }

            if (sub === 'captain') {
              if (!await hasPerm(interaction.user.id, uni.uni_id, 'manage_teams')) {
                return interaction.editReply('You need `manage_teams` permission on the platform.');
              }

              const targetUser = interaction.options.getUser('member');
              const teamName   = interaction.options.getString('team');

              const [memberRes, teamRes] = await Promise.all([
                pool.query(
                  `SELECT user_id, display_name, username FROM "User" WHERE discord_id = $1 AND uni_id = $2 LIMIT 1`,
                  [targetUser.id, uni.uni_id]
                ),
                pool.query(
                  `SELECT team_id, team_name FROM team WHERE uni_id = $1 AND is_active = TRUE AND LOWER(team_name) LIKE LOWER($2) LIMIT 1`,
                  [uni.uni_id, `%${teamName}%`]
                ),
              ]);

              if (!memberRes.rows.length) {
                return interaction.editReply(`${targetUser.username} doesn't have a platform account linked to this university.`);
              }
              if (!teamRes.rows.length) {
                return interaction.editReply(`No team found matching "${teamName}".`);
              }

              const { user_id, display_name, username } = memberRes.rows[0];
              const team = teamRes.rows[0];

              // Ensure they're an active member first
              const memberCheck = await pool.query(
                `SELECT 1 FROM teamuser WHERE team_id = $1 AND user_id = $2 AND is_active = TRUE`,
                [team.team_id, user_id]
              );
              if (!memberCheck.rows.length) {
                return interaction.editReply(`**${display_name || username}** is not currently a member of **${team.team_name}**. Add them first.`);
              }

              await pool.query(
                `UPDATE team SET captain_id = $1 WHERE team_id = $2`,
                [user_id, team.team_id]
              );
              return interaction.editReply(`Set **${display_name || username}** as captain of **${team.team_name}**.`);
            }
          }

          // ==================== /task ====================
          if (cmd === 'task') {
            if (!await hasPerm(interaction.user.id, uni.uni_id, 'manage_tasks')) {
              return interaction.editReply('You need `manage_tasks` permission on the platform.');
            }

            if (sub === 'list') {
              const statusFilter = interaction.options.getString('status') || 'pending';
              const res = await pool.query(
                `SELECT ct.task_id, ct.title, ct.priority, ct.status, ct.due_date,
                        u.display_name AS assigned_name, u.username AS assigned_username
                 FROM committeetask ct
                 LEFT JOIN "User" u ON u.user_id = ct.assigned_to
                 WHERE ct.uni_id = $1 AND ct.status = $2
                 ORDER BY CASE ct.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, ct.created_at
                 LIMIT 15`,
                [uni.uni_id, statusFilter]
              );
              if (!res.rows.length) return interaction.editReply(`No **${statusFilter.replace('_', ' ')}** tasks found.`);
              const PRIO = { urgent: '[URGENT]', high: '[HIGH]', medium: '[MED]', low: '[LOW]' };
              const lines = res.rows.map(t => {
                const due      = t.due_date ? ` · Due ${new Date(t.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : '';
                const assignee = t.assigned_name || t.assigned_username;
                const assigned = assignee ? ` · ${assignee}` : ' · Unassigned';
                return `${PRIO[t.priority] || ''} **#${t.task_id} ${t.title}**${due}${assigned}`;
              });
              return interaction.editReply(`**Tasks - ${statusFilter.replace('_', ' ')} (${res.rows.length})**\n\n${lines.join('\n')}`);
            }

            if (sub === 'done') {
              const taskId = interaction.options.getInteger('id');
              const res = await pool.query(
                `UPDATE committeetask SET status = 'completed', completed_at = NOW()
                 WHERE task_id = $1 AND uni_id = $2 RETURNING task_id, title`,
                [taskId, uni.uni_id]
              );
              if (!res.rows.length) return interaction.editReply(`Task #${taskId} not found in this university.`);
              return interaction.editReply(`Marked **#${taskId} ${res.rows[0].title}** as completed.`);
            }

            if (sub === 'assign') {
              const taskId     = interaction.options.getInteger('id');
              const targetUser = interaction.options.getUser('member');
              const memberRes  = await pool.query(
                `SELECT user_id, display_name, username FROM "User" WHERE discord_id = $1 AND uni_id = $2 LIMIT 1`,
                [targetUser.id, uni.uni_id]
              );
              if (!memberRes.rows.length) {
                return interaction.editReply(`${targetUser.username} doesn't have a platform account linked to this university.`);
              }
              const { user_id, display_name, username } = memberRes.rows[0];
              const res = await pool.query(
                `UPDATE committeetask SET assigned_to = $1, updated_at = NOW()
                 WHERE task_id = $2 AND uni_id = $3 RETURNING task_id, title`,
                [user_id, taskId, uni.uni_id]
              );
              if (!res.rows.length) return interaction.editReply(`Task #${taskId} not found in this university.`);
              return interaction.editReply(`Assigned **#${taskId} ${res.rows[0].title}** to **${display_name || username}**.`);
            }

            if (sub === 'create') {
              const title    = interaction.options.getString('title');
              const priority = interaction.options.getString('priority') || 'medium';
              const assignee = interaction.options.getUser('assign');

              let assignedUserId = null;
              if (assignee) {
                const assigneeRes = await pool.query(
                  `SELECT user_id FROM "User" WHERE discord_id = $1 AND uni_id = $2 LIMIT 1`,
                  [assignee.id, uni.uni_id]
                );
                if (!assigneeRes.rows.length) {
                  return interaction.editReply(`${assignee.username} doesn't have a platform account linked to this university.`);
                }
                assignedUserId = assigneeRes.rows[0].user_id;
              }

              // Resolve the caller's platform user_id for created_by / assigned_by
              const creatorRes = await pool.query(
                `SELECT user_id FROM "User" WHERE discord_id = $1 AND uni_id = $2 LIMIT 1`,
                [interaction.user.id, uni.uni_id]
              );
              const creatorId = creatorRes.rows[0]?.user_id || null;

              const res = await pool.query(
                `INSERT INTO committeetask (uni_id, title, priority, status, assigned_to, assigned_by, created_at, updated_at)
                 VALUES ($1, $2, $3, 'pending', $4, $5, NOW(), NOW())
                 RETURNING task_id`,
                [uni.uni_id, title, priority, assignedUserId, creatorId]
              );
              const taskId = res.rows[0].task_id;
              const assignMsg = assignee ? ` and assigned to **${assignee.username}**` : '';
              return interaction.editReply(`Created task **#${taskId} ${title}** (${priority} priority)${assignMsg}.`);
            }
          }

          // ==================== /welfare ====================
          if (cmd === 'welfare') {
            if (!await hasPerm(interaction.user.id, uni.uni_id, 'manage_welfare')) {
              return interaction.editReply('You need `manage_welfare` permission on the platform.');
            }

            if (sub === 'list') {
              const statusFilter = interaction.options.getString('status') || 'open';
              const res = await pool.query(
                `SELECT wt.ticket_ref, wt.subject, wt.category, wt.urgency, wt.status,
                        wt.is_anonymous, wt.created_at,
                        sub.display_name AS subject_name, sub.username AS subject_username,
                        asgn.display_name AS assignee_name, asgn.username AS assignee_username
                 FROM welfare_ticket wt
                 LEFT JOIN "User" sub ON sub.user_id = wt.subject_user_id AND wt.is_anonymous = FALSE
                 LEFT JOIN "User" asgn ON asgn.user_id = wt.assigned_to
                 WHERE wt.uni_id = $1 AND wt.status = $2
                 ORDER BY CASE wt.urgency WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, wt.created_at
                 LIMIT 12`,
                [uni.uni_id, statusFilter]
              );
              if (!res.rows.length) return interaction.editReply(`No **${statusFilter}** welfare tickets found.`);
              const URG = { high: '[HIGH]', medium: '[MED]', low: '[LOW]' };
              const lines = res.rows.map(t => {
                const who = t.is_anonymous ? 'Anonymous' : (t.subject_name || t.subject_username || 'Unknown');
                const asgn = t.assignee_name || t.assignee_username ? ` · Assigned: ${t.assignee_name || t.assignee_username}` : '';
                return `${URG[t.urgency] || ''} **${t.ticket_ref}** - ${t.subject}\n${t.category} · Re: ${who}${asgn}`;
              });
              return interaction.editReply(`**Welfare Tickets - ${statusFilter} (${res.rows.length})**\n\n${lines.join('\n\n')}`);
            }

            if (sub === 'view') {
              const ref = interaction.options.getString('ref').toUpperCase();
              const res = await pool.query(
                `SELECT wt.ticket_ref, wt.subject, wt.description, wt.category, wt.urgency,
                        wt.status, wt.is_anonymous, wt.created_at, wt.updated_at,
                        sub.display_name AS subject_name, sub.username AS subject_username,
                        rep.display_name AS reporter_name, rep.username AS reporter_username,
                        asgn.display_name AS assignee_name, asgn.username AS assignee_username,
                        res_u.display_name AS resolver_name, wt.resolved_at
                 FROM welfare_ticket wt
                 LEFT JOIN "User" sub  ON sub.user_id = wt.subject_user_id
                 LEFT JOIN "User" rep  ON rep.user_id = wt.reporter_id AND wt.is_anonymous = FALSE
                 LEFT JOIN "User" asgn ON asgn.user_id = wt.assigned_to
                 LEFT JOIN "User" res_u ON res_u.user_id = wt.resolved_by
                 WHERE wt.uni_id = $1 AND UPPER(wt.ticket_ref) = $2 LIMIT 1`,
                [uni.uni_id, ref]
              );
              if (!res.rows.length) return interaction.editReply(`Ticket **${ref}** not found.`);
              const t = res.rows[0];
              const subject = t.subject_name || t.subject_username || 'Unknown';
              const reporter = t.is_anonymous ? 'Anonymous' : (t.reporter_name || t.reporter_username || 'Unknown');
              const assignee = t.assignee_name || t.assignee_username || 'Unassigned';
              const descSnippet = t.description.length > 300 ? t.description.slice(0, 300) + '…' : t.description;
              const lines = [
                `**${t.ticket_ref}** - ${t.subject}`,
                `Status: **${t.status}** · Urgency: **${t.urgency}** · Category: **${t.category}**`,
                `Regarding: **${subject}** · Reported by: **${reporter}**`,
                `Assigned to: **${assignee}**`,
                t.resolved_at ? `Resolved: ${new Date(t.resolved_at).toLocaleDateString('en-GB')}` : '',
                `Created: ${new Date(t.created_at).toLocaleDateString('en-GB')}`,
                '',
                descSnippet,
              ].filter(s => s !== '');
              return interaction.editReply(lines.join('\n'));
            }

            if (sub === 'assign') {
              const ref        = interaction.options.getString('ref').toUpperCase();
              const targetUser = interaction.options.getUser('member');
              const memberRes  = await pool.query(
                `SELECT user_id, display_name, username FROM "User" WHERE discord_id = $1 AND uni_id = $2 LIMIT 1`,
                [targetUser.id, uni.uni_id]
              );
              if (!memberRes.rows.length) {
                return interaction.editReply(`${targetUser.username} doesn't have a platform account linked to this university.`);
              }
              const { user_id, display_name, username } = memberRes.rows[0];
              const res = await pool.query(
                `UPDATE welfare_ticket SET assigned_to = $1, status = CASE WHEN status = 'open' THEN 'in_progress' ELSE status END, updated_at = NOW()
                 WHERE uni_id = $2 AND UPPER(ticket_ref) = $3
                 RETURNING ticket_ref, subject`,
                [user_id, uni.uni_id, ref]
              );
              if (!res.rows.length) return interaction.editReply(`Ticket **${ref}** not found.`);
              return interaction.editReply(`Assigned **${res.rows[0].ticket_ref}** ("${res.rows[0].subject}") to **${display_name || username}**.`);
            }

            if (sub === 'close') {
              const ref = interaction.options.getString('ref').toUpperCase();
              // Get the caller's platform user_id for resolved_by
              const callerRes = await pool.query(
                `SELECT user_id FROM "User" WHERE discord_id = $1 AND uni_id = $2 LIMIT 1`,
                [interaction.user.id, uni.uni_id]
              );
              const callerId = callerRes.rows[0]?.user_id || null;
              const res = await pool.query(
                `UPDATE welfare_ticket SET status = 'resolved', resolved_by = $1, resolved_at = NOW(), updated_at = NOW()
                 WHERE uni_id = $2 AND UPPER(ticket_ref) = $3 AND status NOT IN ('resolved','closed')
                 RETURNING ticket_ref, subject`,
                [callerId, uni.uni_id, ref]
              );
              if (!res.rows.length) return interaction.editReply(`Ticket **${ref}** not found or already closed.`);
              return interaction.editReply(`Resolved ticket **${res.rows[0].ticket_ref}** - "${res.rows[0].subject}".`);
            }
          }

          // ==================== /trials ====================
          if (cmd === 'trials') {
            if (sub === 'list') {
              const res = await pool.query(
                `SELECT ts.session_id, g.game_name, ts.status, ts.created_at,
                        COUNT(sig.signup_id) FILTER (WHERE sig.no_show IS NOT TRUE) AS signup_count
                 FROM trialsession ts
                 JOIN game g ON g.game_id = ts.game_id
                 LEFT JOIN trialsignup sig ON sig.session_id = ts.session_id
                 WHERE ts.uni_id = $1 AND ts.status = 'open'
                 GROUP BY ts.session_id, g.game_name, ts.status, ts.created_at
                 ORDER BY g.game_name`,
                [uni.uni_id]
              );
              if (!res.rows.length) return interaction.editReply('No open trial sessions at the moment.');
              const lines = res.rows.map(t =>
                `**${t.game_name}** - ${t.signup_count} signup(s) · Started ${new Date(t.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
              );
              return interaction.editReply(`**Open Trials (${res.rows.length})**\n\n${lines.join('\n')}`);
            }

            if (sub === 'info') {
              const gameName = interaction.options.getString('game');
              const res = await pool.query(
                `SELECT ts.session_id, g.game_name, ts.status, ts.auto_accept,
                        ts.max_rounds, ts.match_mode, ts.created_at,
                        COUNT(sig.signup_id) FILTER (WHERE sig.no_show IS NOT TRUE) AS signup_count,
                        COUNT(sig.signup_id) FILTER (WHERE sig.no_show = TRUE) AS no_show_count
                 FROM trialsession ts
                 JOIN game g ON g.game_id = ts.game_id
                 LEFT JOIN trialsignup sig ON sig.session_id = ts.session_id
                 WHERE ts.uni_id = $1 AND ts.status = 'open' AND LOWER(g.game_name) LIKE LOWER($2)
                 GROUP BY ts.session_id, g.game_name, ts.status, ts.auto_accept, ts.max_rounds, ts.match_mode, ts.created_at
                 LIMIT 1`,
                [uni.uni_id, `%${gameName}%`]
              );
              if (!res.rows.length) return interaction.editReply(`No open trial found for game matching "${gameName}".`);
              const t = res.rows[0];
              const lines = [
                `**${t.game_name} Trial**`,
                `Status: **${t.status}**`,
                `Signups: **${t.signup_count}**${t.no_show_count > 0 ? ` (${t.no_show_count} no-shows)` : ''}`,
                t.auto_accept ? 'Auto-accept: enabled' : '',
                t.max_rounds  ? `Max rounds: ${t.max_rounds}` : '',
                t.match_mode  ? `Match mode: ${t.match_mode}` : '',
                `Started: ${new Date(t.created_at).toLocaleDateString('en-GB')}`,
              ].filter(Boolean);
              return interaction.editReply(lines.join('\n'));
            }
          }

          // ==================== /members ====================
          if (cmd === 'members') {
            if (sub === 'search') {
              const query = interaction.options.getString('query').trim();
              const res = await pool.query(
                `SELECT u.display_name, u.username, u.is_premium,
                        COUNT(tu.team_id) FILTER (WHERE tu.is_active = TRUE) AS team_count
                 FROM "User" u
                 LEFT JOIN teamuser tu ON tu.user_id = u.user_id
                 WHERE u.uni_id = $1 AND u.verified = TRUE
                   AND (LOWER(u.display_name) LIKE LOWER($2) OR LOWER(u.username) LIKE LOWER($2))
                 GROUP BY u.user_id, u.display_name, u.username, u.is_premium
                 ORDER BY u.display_name, u.username
                 LIMIT 10`,
                [uni.uni_id, `%${query}%`]
              );
              if (!res.rows.length) return interaction.editReply(`No members found matching "${query}".`);
              const lines = res.rows.map(m => {
                const prem = m.is_premium ? ' [Premium]' : '';
                return `**${m.display_name || m.username}** (@${m.username})${prem} · ${m.team_count} team(s)`;
              });
              return interaction.editReply(`**Members matching "${query}" (${res.rows.length})**\n\n${lines.join('\n')}`);
            }

            if (sub === 'recent') {
              const res = await pool.query(
                `SELECT u.display_name, u.username, u.is_premium, u.created_at
                 FROM "User" u
                 WHERE u.uni_id = $1 AND u.verified = TRUE
                 ORDER BY u.created_at DESC
                 LIMIT 10`,
                [uni.uni_id]
              );
              if (!res.rows.length) return interaction.editReply('No members found.');
              const lines = res.rows.map(m => {
                const joined = new Date(m.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
                const prem = m.is_premium ? ' [Premium]' : '';
                return `**${m.display_name || m.username}** (@${m.username})${prem} · Joined ${joined}`;
              });
              return interaction.editReply(`**Recently Joined Members**\n\n${lines.join('\n')}`);
            }
          }

          // ==================== /scrims ====================
          if (cmd === 'scrims') {
            if (sub === 'board') {
              const gameFilter = interaction.options.getString('game');
              const typeFilter = interaction.options.getString('type');
              const params     = [uni.uni_id];
              const clauses    = [];
              if (gameFilter) { params.push(`%${gameFilter}%`); clauses.push(`LOWER(g.game_name) LIKE LOWER($${params.length})`); }
              if (typeFilter) { params.push(typeFilter);        clauses.push(`sr.match_type = $${params.length}`); }
              const where = clauses.length ? `AND ${clauses.join(' AND ')}` : '';

              const res = await pool.query(
                `SELECT sr.request_id, t.team_name, g.game_name, sr.match_type,
                        sr.message, sr.scheduled_at, sr.created_at,
                        uni.uni_name AS opponent_uni
                 FROM scrim_request sr
                 JOIN team t ON t.team_id = sr.team_id
                 JOIN game g ON g.game_id = sr.game_id
                 JOIN university uni ON uni.uni_id = sr.uni_id
                 WHERE sr.status = 'open' ${where}
                 ORDER BY sr.created_at DESC
                 LIMIT 10`,
                params
              );
              if (!res.rows.length) return interaction.editReply('No open scrim/exhibition requests found.');
              const lines = res.rows.map(r => {
                const type = r.match_type === 'exhibition' ? 'Exhibition' : 'Scrim';
                const sched = r.scheduled_at
                  ? ` · ${new Date(r.scheduled_at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`
                  : '';
                const msg = r.message ? `\n> ${r.message.slice(0, 80)}${r.message.length > 80 ? '…' : ''}` : '';
                return `**[${type}] ${r.team_name}** (${r.game_name} · ${r.opponent_uni})${sched}${msg}`;
              });
              const header = [typeFilter ? (typeFilter === 'exhibition' ? 'Exhibition' : 'Scrim') : 'Scrim/Exhibition', 'Board'];
              return interaction.editReply(`**${header.join(' ')} (${res.rows.length})**\n\n${lines.join('\n\n')}`);
            }
          }
        } catch (err) {
          logger.error('discord.commands.handler_error', { category: 'discord', command: cmd, subcommand: sub || null, error: err.message });
          return interaction.editReply('An error occurred. Please try again.');
        }
      });

      // --------------- context menu handler ---------------

      client.on('interactionCreate', async (interaction) => {
        if (!interaction.isUserContextMenuCommand()) return;

        const cmd = interaction.commandName;
        if (!['View Profile', 'Show Teams', 'Add to Team', 'Set as Captain'].includes(cmd)) return;

        const targetUser = interaction.targetUser;

        // ---- View Profile (works in any context, including user-install) ----
        if (cmd === 'View Profile') {
          await interaction.deferReply({ ephemeral: true });
          try {
            // No guild filter - works in DMs / user-install context
            const embed = await buildProfileEmbed(targetUser, null);
            if (!embed) {
              return interaction.editReply(`${targetUser.username} doesn't have a linked platform account.`);
            }
            return interaction.editReply({ embeds: [embed] });
          } catch (err) {
            logger.error('discord.commands.context_menu_error', { category: 'discord', action: 'view_profile', error: err.message });
            return interaction.editReply('An error occurred. Please try again.');
          }
        }

        // ---- Show Teams (works in any context) ----
        if (cmd === 'Show Teams') {
          await interaction.deferReply({ ephemeral: true });
          try {
            const userRes = await pool.query(
              `SELECT u.user_id, u.display_name, u.username
               FROM "User" u
               WHERE u.discord_id = $1 AND u.verified = TRUE LIMIT 1`,
              [targetUser.id]
            );
            if (!userRes.rows.length) {
              return interaction.editReply(`${targetUser.username} doesn't have a linked platform account.`);
            }
            const u = userRes.rows[0];
            const teamsRes = await pool.query(
              `SELECT t.team_name, g.game_name, tu.player_role,
                      (t.captain_id = $1) AS is_captain, uni.uni_name,
                      COALESCE(wins.w, 0) AS wins, COALESCE(losses.l, 0) AS losses, COALESCE(draws.d, 0) AS draws
               FROM teamuser tu
               JOIN team t ON t.team_id = tu.team_id
               JOIN game g ON g.game_id = t.game_id
               JOIN university uni ON uni.uni_id = t.uni_id
               LEFT JOIN LATERAL (
                 SELECT COUNT(*) AS w FROM scrim_match sm
                 LEFT JOIN scrim_result sr ON sr.match_id = sm.match_id
                 WHERE (sm.challenger_team_id = t.team_id OR sm.challenged_team_id = t.team_id)
                   AND sm.match_type = 'exhibition' AND sr.result_status = 'confirmed' AND sr.winner_team_id = t.team_id
               ) wins ON TRUE
               LEFT JOIN LATERAL (
                 SELECT COUNT(*) AS l FROM scrim_match sm
                 LEFT JOIN scrim_result sr ON sr.match_id = sm.match_id
                 WHERE (sm.challenger_team_id = t.team_id OR sm.challenged_team_id = t.team_id)
                   AND sm.match_type = 'exhibition' AND sr.result_status = 'confirmed'
                   AND sr.winner_team_id IS NOT NULL AND sr.winner_team_id != t.team_id
               ) losses ON TRUE
               LEFT JOIN LATERAL (
                 SELECT COUNT(*) AS d FROM scrim_match sm
                 LEFT JOIN scrim_result sr ON sr.match_id = sm.match_id
                 WHERE (sm.challenger_team_id = t.team_id OR sm.challenged_team_id = t.team_id)
                   AND sm.match_type = 'exhibition' AND sr.result_status = 'confirmed' AND sr.winner_team_id IS NULL
               ) draws ON TRUE
               WHERE tu.user_id = $1 AND tu.is_active = TRUE AND t.is_active = TRUE
               ORDER BY g.game_name, t.team_name`,
              [u.user_id]
            );
            const displayName = u.display_name || u.username;
            if (!teamsRes.rows.length) {
              return interaction.editReply(`**${displayName}** is not currently on any teams.`);
            }
            const lines = teamsRes.rows.map(t => {
              const cap  = t.is_captain ? ' **(C)**' : '';
              const role = t.player_role ? ` - ${t.player_role}` : '';
              const rec  = (parseInt(t.wins) + parseInt(t.losses) + parseInt(t.draws)) > 0
                ? ` · ${t.wins}W/${t.losses}L/${t.draws}D` : '';
              return `**${t.team_name}**${cap} · ${t.game_name} · ${t.uni_name}${role}${rec}`;
            });
            return interaction.editReply(`**${displayName}'s Teams (${teamsRes.rows.length})**\n\n${lines.join('\n')}`);
          } catch (err) {
            logger.error('discord.commands.context_menu_error', { category: 'discord', action: 'show_teams', error: err.message });
            return interaction.editReply('An error occurred. Please try again.');
          }
        }

        // ---- Add to Team / Set as Captain - guild context required ----
        if (!interaction.guildId) {
          return interaction.reply({ content: 'This command only works inside a server.', ephemeral: true });
        }

        const uni = await getUniForGuild(interaction.guildId);
        if (!uni) {
          return interaction.reply({ content: 'This server is not linked to a university on the platform.', ephemeral: true });
        }

        if (!await hasPerm(interaction.user.id, uni.uni_id, 'manage_teams')) {
          return interaction.reply({ content: 'You need `manage_teams` permission on the platform.', ephemeral: true });
        }

        // Show a modal to collect the team name
        const isAdd = cmd === 'Add to Team';
        const modal = new ModalBuilder()
          .setCustomId(`${isAdd ? 'add_to_team' : 'set_captain'}:${targetUser.id}:${uni.uni_id}`)
          .setTitle(isAdd ? `Add ${targetUser.username} to Team` : `Set ${targetUser.username} as Captain`)
          .addComponents(
            new ActionRowBuilder().addComponents(
              new TextInputBuilder()
                .setCustomId('team_name')
                .setLabel('Team name (partial match ok)')
                .setStyle(TextInputStyle.Short)
                .setPlaceholder('e.g. Valorant A')
                .setRequired(true)
                .setMaxLength(100)
            )
          );

        return interaction.showModal(modal);
      });

      // --------------- modal submit handler ---------------

      client.on('interactionCreate', async (interaction) => {
        if (!interaction.isModalSubmit()) return;

        const [action, targetDiscordId, uniId] = interaction.customId.split(':');
        if (!['add_to_team', 'set_captain'].includes(action)) return;

        await interaction.deferReply({ ephemeral: true });

        const teamName = interaction.fields.getTextInputValue('team_name').trim();

        try {
          const [memberRes, teamRes] = await Promise.all([
            pool.query(
              `SELECT user_id, display_name, username FROM "User"
               WHERE discord_id = $1 AND uni_id = $2 LIMIT 1`,
              [targetDiscordId, uniId]
            ),
            pool.query(
              `SELECT team_id, team_name FROM team
               WHERE uni_id = $1 AND is_active = TRUE AND LOWER(team_name) LIKE LOWER($2) LIMIT 1`,
              [uniId, `%${teamName}%`]
            ),
          ]);

          if (!memberRes.rows.length) {
            return interaction.editReply(`That user doesn't have a platform account linked to this university.`);
          }
          if (!teamRes.rows.length) {
            return interaction.editReply(`No team found matching "${teamName}".`);
          }

          const { user_id, display_name, username } = memberRes.rows[0];
          const team = teamRes.rows[0];
          const name = display_name || username;

          if (action === 'add_to_team') {
            const alreadyRes = await pool.query(
              `SELECT 1 FROM teamuser WHERE team_id = $1 AND user_id = $2 AND is_active = TRUE`,
              [team.team_id, user_id]
            );
            if (alreadyRes.rows.length) {
              return interaction.editReply(`**${name}** is already a member of **${team.team_name}**.`);
            }
            await pool.query(
              `INSERT INTO teamuser (user_id, team_id, joined_at, is_active) VALUES ($1, $2, NOW(), TRUE)`,
              [user_id, team.team_id]
            );
            return interaction.editReply(`Added **${name}** to **${team.team_name}**.`);
          }

          if (action === 'set_captain') {
            const memberCheck = await pool.query(
              `SELECT 1 FROM teamuser WHERE team_id = $1 AND user_id = $2 AND is_active = TRUE`,
              [team.team_id, user_id]
            );
            if (!memberCheck.rows.length) {
              return interaction.editReply(`**${name}** is not a member of **${team.team_name}**. Add them first.`);
            }
            await pool.query(`UPDATE team SET captain_id = $1 WHERE team_id = $2`, [user_id, team.team_id]);
            return interaction.editReply(`Set **${name}** as captain of **${team.team_name}**.`);
          }
        } catch (err) {
          logger.error('discord.commands.modal_error', { category: 'discord', action, error: err.message });
          return interaction.editReply('An error occurred. Please try again.');
        }
      });

      return { registerForGuild, registerGlobal };
    },
  };
}
