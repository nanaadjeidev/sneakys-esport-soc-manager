/**
 * Committee Discord slash commands
 *
 * /uni info          — University summary
 * /uni teams         — List teams
 * /uni members       — List committee members
 * /team info <name>  — Team roster and results
 * /team add <@user> <team> — Add member to team (manage_teams)
 * /team captain <@user> <team> — Set team captain (manage_teams)
 * /profile <@user>   — Platform profile for a Discord user
 * /task list         — List tasks (manage_tasks)
 * /task done <id>    — Mark task done (manage_tasks)
 */

export function createCommitteeCommandsFeature() {
  return {
    name: 'committeeCommands',
    async init({ client, pool, env }) {
      const token    = env.DISCORD_BOT_TOKEN;
      const clientId = env.DISCORD_CLIENT_ID;

      if (!clientId) {
        console.warn('[committeeCommands] DISCORD_CLIENT_ID not set — slash commands disabled');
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
        console.error('[committeeCommands] Failed to import discord.js:', err.message);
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
                  { name: 'Open',        value: 'open'        },
                  { name: 'In Progress', value: 'in_progress' },
                  { name: 'Done',        value: 'done'        },
                )
            )
        )
        .addSubcommand(sub =>
          sub.setName('done')
            .setDescription('Mark a task as done')
            .addIntegerOption(opt => opt.setName('id').setDescription('Task ID').setRequired(true))
        )
        .toJSON();

      const commands = [uniCommand, teamCommand, profileCommand, taskCommand];

      // --------------- context menu commands ---------------

      // "View Profile" — available everywhere including user-install context (DMs, private channels)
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
                 AND (LOWER(cr.role_name) = 'president' OR rp.permission_type = 'admin' OR rp.permission_type = $3)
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
        const uniText = u.uni_name + (u.society_name ? ` — ${u.society_name}` : '');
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
            const role = t.player_role ? ` — ${t.player_role}` : '';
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
          console.warn(`[committeeCommands] Registration failed for guild ${guildId}:`, err.message);
        }
      };

      // Register "View Profile" context menu + /profile slash command globally
      const registerGlobal = async () => {
        try {
          await rest.put(Routes.applicationCommands(clientId), { body: [viewProfileCtx, profileCommand] });
          console.log('[committeeCommands] Global "View Profile" + /profile registered');
        } catch (err) {
          console.warn('[committeeCommands] Global registration failed:', err.message);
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
          console.log(`[committeeCommands] Commands registered for ${guildIds.size} guild(s)`);
        } catch (err) {
          console.error('[committeeCommands] Registration error:', err.message);
        }
      });

      client.on('guildCreate', guild => registerForGuild(guild.id));

      // --------------- interaction handler ---------------

      client.on('interactionCreate', async (interaction) => {
        if (!interaction.isChatInputCommand()) return;
        const cmd = interaction.commandName;
        if (!['uni', 'team', 'profile', 'task'].includes(cmd)) return;

        // /profile can run globally (no guild required)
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
            console.error('[committeeCommands] /profile error:', err.message);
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
          (cmd === 'team' && sub === 'info')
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
                `**${uni.uni_name}**${uni.society_name ? ` — ${uni.society_name}` : ''}`,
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
              const lines = res.rows.map(t => `**${t.team_name}** (${t.game_name}) — ${t.member_count} member(s)`);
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
              const lines = res.rows.map(m => `**${m.display_name || m.username}** — ${m.role_name}`);
              return interaction.editReply(`**Committee Members**\n\n${lines.join('\n')}`);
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
                `${m.user_id === team.captain_id ? '(C) ' : ''}${m.display_name || m.username}${m.player_role ? ` — ${m.player_role}` : ''}`
              );
              const lines = [
                `**${team.team_name}** — ${team.game_name}`,
                `Captain: ${captainName}`,
                `Record: ${r.wins || 0}W / ${r.losses || 0}L / ${r.draws || 0}D`,
                '',
                '**Roster:**',
                ...rosterLines,
              ];
              return interaction.editReply(lines.join('\n'));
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
              const statusFilter = interaction.options.getString('status') || 'open';
              const res = await pool.query(
                `SELECT ct.task_id, ct.title, ct.priority, ct.due_date,
                        u.display_name AS assigned_name, u.username AS assigned_username
                 FROM committeetask ct
                 LEFT JOIN "User" u ON u.user_id = ct.assigned_to
                 WHERE ct.uni_id = $1 AND ct.status = $2
                 ORDER BY CASE ct.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, ct.created_at
                 LIMIT 10`,
                [uni.uni_id, statusFilter]
              );
              if (!res.rows.length) return interaction.editReply(`No **${statusFilter.replace('_', ' ')}** tasks found.`);
              const PRIO = { high: '🔴', medium: '🟡', low: '🟢' };
              const lines = res.rows.map(t => {
                const due      = t.due_date ? ` · Due ${new Date(t.due_date).toLocaleDateString()}` : '';
                const assignee = t.assigned_name || t.assigned_username;
                const assigned = assignee ? ` · ${assignee}` : '';
                return `${PRIO[t.priority] || ''} **#${t.task_id} ${t.title}**${due}${assigned}`;
              });
              return interaction.editReply(`**Tasks (${statusFilter.replace('_', ' ')})**\n\n${lines.join('\n')}`);
            }

            if (sub === 'done') {
              const taskId = interaction.options.getInteger('id');
              const res = await pool.query(
                `UPDATE committeetask SET status = 'done', completed_at = NOW()
                 WHERE task_id = $1 AND uni_id = $2 RETURNING task_id, title`,
                [taskId, uni.uni_id]
              );
              if (!res.rows.length) return interaction.editReply(`Task #${taskId} not found in this university.`);
              return interaction.editReply(`Marked **#${taskId} ${res.rows[0].title}** as done.`);
            }
          }
        } catch (err) {
          console.error(`[committeeCommands] Error in /${cmd} ${sub || ''}:`, err.message);
          return interaction.editReply('An error occurred. Please try again.');
        }
      });

      // --------------- context menu handler ---------------

      client.on('interactionCreate', async (interaction) => {
        if (!interaction.isUserContextMenuCommand()) return;

        const cmd = interaction.commandName;
        if (!['View Profile', 'Add to Team', 'Set as Captain'].includes(cmd)) return;

        const targetUser = interaction.targetUser;

        // ---- View Profile (works in any context, including user-install) ----
        if (cmd === 'View Profile') {
          await interaction.deferReply({ ephemeral: true });
          try {
            // No guild filter — works in DMs / user-install context
            const embed = await buildProfileEmbed(targetUser, null);
            if (!embed) {
              return interaction.editReply(`${targetUser.username} doesn't have a linked platform account.`);
            }
            return interaction.editReply({ embeds: [embed] });
          } catch (err) {
            console.error('[committeeCommands] View Profile ctx error:', err.message);
            return interaction.editReply('An error occurred. Please try again.');
          }
        }

        // ---- Add to Team / Set as Captain — guild context required ----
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
          console.error(`[committeeCommands] Modal ${action} error:`, err.message);
          return interaction.editReply('An error occurred. Please try again.');
        }
      });

      return { registerForGuild, registerGlobal };
    },
  };
}
