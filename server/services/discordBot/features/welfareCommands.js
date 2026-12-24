const CATEGORY_LABELS = {
  mental_health: 'Mental Health',
  conflict:      'Conflict',
  cheating:      'Cheating',
  rule_breaking: 'Rule Breaking',
};

const URGENCY_EMOJI = { high: '🔴', medium: '🟡', low: '🟢' };
const STATUS_EMOJI  = { open: '🔓', in_progress: '⚙️', resolved: '✅', closed: '🔒' };

import logger from '../../../utils/logger.js';

export function createWelfareCommandsFeature() {
  return {
    name: 'welfareCommands',
    async init({ client, pool, env }) {
      const token    = env.DISCORD_BOT_TOKEN;
      const clientId = env.DISCORD_CLIENT_ID;

      if (!clientId) {
        logger.warn('discord.welfare.client_id_missing', { category: 'discord' });
        return {};
      }

      let REST, Routes, SlashCommandBuilder;
      try {
        ({ REST, Routes, SlashCommandBuilder } = await import('discord.js'));
      } catch (err) {
        logger.error('discord.welfare.import_failed', { category: 'discord', error: err.message });
        return {};
      }

      const rest = new REST({ version: '10' }).setToken(token);

      // Build the /welfare command definition
      const welfareCommand = new SlashCommandBuilder()
        .setName('welfare')
        .setDescription('Manage welfare tickets (requires manage_welfare permission on the platform)')
        .addSubcommand(sub =>
          sub.setName('list')
            .setDescription('List welfare tickets')
            .addStringOption(opt =>
              opt.setName('status')
                .setDescription('Filter by status (default: open)')
                .setRequired(false)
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
            .setDescription('View a welfare ticket')
            .addStringOption(opt =>
              opt.setName('ref').setDescription('Ticket reference (e.g. WEL-001)').setRequired(true)
            )
        )
        .addSubcommand(sub =>
          sub.setName('status')
            .setDescription('Update the status of a ticket')
            .addStringOption(opt =>
              opt.setName('ref').setDescription('Ticket reference').setRequired(true)
            )
            .addStringOption(opt =>
              opt.setName('status').setDescription('New status').setRequired(true)
                .addChoices(
                  { name: 'Open',        value: 'open'        },
                  { name: 'In Progress', value: 'in_progress' },
                  { name: 'Resolved',    value: 'resolved'    },
                  { name: 'Closed',      value: 'closed'      },
                )
            )
        )
        .addSubcommand(sub =>
          sub.setName('note')
            .setDescription('Add a note to a ticket')
            .addStringOption(opt =>
              opt.setName('ref').setDescription('Ticket reference').setRequired(true)
            )
            .addStringOption(opt =>
              opt.setName('text').setDescription('Note content (max 2000 chars)').setRequired(true)
            )
        )
        .addSubcommand(sub =>
          sub.setName('assign')
            .setDescription('Assign a ticket to a committee member')
            .addStringOption(opt =>
              opt.setName('ref').setDescription('Ticket reference').setRequired(true)
            )
            .addUserOption(opt =>
              opt.setName('member').setDescription('The committee member to assign').setRequired(true)
            )
        )
        .addSubcommand(sub =>
          sub.setName('link')
            .setDescription('Link this thread or channel to a welfare ticket')
            .addStringOption(opt =>
              opt.setName('ticket')
                .setDescription('Select or type a ticket reference')
                .setRequired(true)
                .setAutocomplete(true)
            )
        )
        .toJSON();

      // --------------- helpers ---------------

      // Resolve guildId → uni row (60-second cache)
      const guildUniCache = new Map();
      const GUILD_CACHE_TTL = 60_000;

      const getUniForGuild = async (guildId) => {
        const cached = guildUniCache.get(guildId);
        if (cached && Date.now() - cached.fetchedAt < GUILD_CACHE_TTL) return cached.uni;
        try {
          // Check both main guild and committee guild
          const res = await pool.query(
            `SELECT uni_id, is_premium, discord_guild_id, committee_guild_id
             FROM University
             WHERE discord_guild_id = $1 OR committee_guild_id = $1 LIMIT 1`,
            [guildId]
          );
          const uni = res.rows[0] || null;
          guildUniCache.set(guildId, { uni, fetchedAt: Date.now() });
          return uni;
        } catch {
          return null;
        }
      };

      // Check manage_welfare via the same logic as server/middleware/permissions.js
      const hasWelfarePermission = async (discordId, uniId) => {
        try {
          const userRes = await pool.query(
            `SELECT u.user_id FROM "User" u
             WHERE u.discord_id = $1 AND u.uni_id = $2 AND u.verified = TRUE LIMIT 1`,
            [discordId, uniId]
          );
          if (!userRes.rows.length) return { allowed: false, userId: null };
          const { user_id } = userRes.rows[0];

          // Presidents + admin roles get full access; otherwise check manage_welfare
          const permRes = await pool.query(
            `SELECT EXISTS (
               SELECT 1
               FROM usercommitteerole ucr
               JOIN committeerole cr ON ucr.role_id = cr.role_id
               LEFT JOIN rolepermission rp ON cr.role_id = rp.role_id
               WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
                 AND (
                   cr.is_president = TRUE
                   OR rp.permission_type = 'admin'
                   OR rp.permission_type = 'manage_welfare'
                 )
             ) AS has_access`,
            [user_id, uniId]
          );
          return { allowed: permRes.rows[0]?.has_access || false, userId: user_id };
        } catch {
          return { allowed: false, userId: null };
        }
      };

      // --------------- register commands ---------------

      const registerForGuild = async (guildId) => {
        try {
          await rest.put(
            Routes.applicationGuildCommands(clientId, guildId),
            { body: [welfareCommand] }
          );
        } catch (err) {
          logger.warn('discord.welfare.guild_registration_failed', { category: 'discord', guildId, error: err.message });
        }
      };

      // Register on ready for all guilds that are linked to a university
      // (either as main guild or committee guild)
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
          logger.info('discord.welfare.guilds_registered', { category: 'discord', guildCount: guildIds.size });
        } catch (err) {
          logger.error('discord.welfare.ready_registration_failed', { category: 'discord', error: err.message });
        }
      });

      // Register when bot joins a new guild
      client.on('guildCreate', guild => registerForGuild(guild.id));

      // --------------- auto-import forum posts as welfare tickets ---------------

      client.on('threadCreate', async (thread, newlyCreated) => {
        // Only handle new forum posts (not thread replies or non-forum threads)
        if (!newlyCreated) return;
        if (!thread.parentId) return;

        try {
          // Find a university that has this channel as its welfare forum
          const uniRes = await pool.query(
            `SELECT uni_id, is_premium, discord_guild_id, committee_guild_id
             FROM University
             WHERE is_premium = TRUE
               AND welfare_forum_channel_id = $1
               AND (discord_guild_id = $2 OR committee_guild_id = $2)
             LIMIT 1`,
            [thread.parentId, thread.guildId]
          );
          if (!uniRes.rows.length) return; // Not a configured welfare forum

          const uni = uniRes.rows[0];

          // Avoid duplicates
          const existing = await pool.query(
            `SELECT ticket_id FROM welfare_ticket WHERE discord_thread_id = $1 AND uni_id = $2`,
            [thread.id, uni.uni_id]
          );
          if (existing.rows.length) return;

          // Fetch the starter message for the post body
          let description = '(No message content)';
          const starterMsg = await thread.fetchStarterMessage({ cache: false }).catch(() => null);
          if (starterMsg?.content) {
            description = starterMsg.content.slice(0, 2000);
          }

          const subject = thread.name.slice(0, 200) || '(Untitled post)';

          // Generate ticket ref using the same sequence as the platform
          const year = new Date().getFullYear();
          const seqRes = await pool.query(`SELECT nextval('welfare_ticket_ref_seq') AS n`);
          const ticketRef = `WLF-${year}-${String(seqRes.rows[0].n).padStart(3, '0')}`;

          await pool.query(
            `INSERT INTO welfare_ticket (ticket_ref, uni_id, subject, description, category, urgency, discord_thread_id, discord_guild_id)
             VALUES ($1, $2, $3, $4, 'mental_health', 'medium', $5, $6)`,
            [ticketRef, uni.uni_id, subject, description, thread.id, thread.guildId]
          );

          logger.info('discord.welfare.forum_post_imported', { category: 'discord', subject, ticketRef, uniId: uni.uni_id });
        } catch (err) {
          logger.warn('discord.welfare.forum_import_error', { category: 'discord', error: err.message });
        }
      });

      // --------------- autocomplete handler ---------------

      client.on('interactionCreate', async (interaction) => {
        if (!interaction.isAutocomplete() || interaction.commandName !== 'welfare') return;
        if (interaction.options.getSubcommand(false) !== 'link') return;

        const uni = await getUniForGuild(interaction.guildId);
        if (!uni) { return interaction.respond([]); }

        const query = interaction.options.getFocused() || '';
        try {
          const res = await pool.query(
            `SELECT ticket_ref, subject, status FROM welfare_ticket
             WHERE uni_id = $1
               AND ($2 = '' OR ticket_ref ILIKE $3 OR subject ILIKE $3)
             ORDER BY created_at DESC LIMIT 25`,
            [uni.uni_id, query, `%${query}%`]
          );
          const choices = res.rows.map(t => ({
            name: `${t.ticket_ref} - ${t.subject.slice(0, 60)}${t.subject.length > 60 ? '…' : ''} [${t.status.replace('_', ' ')}]`,
            value: t.ticket_ref,
          }));
          await interaction.respond(choices);
        } catch {
          await interaction.respond([]);
        }
      });

      // --------------- interaction handler ---------------

      client.on('interactionCreate', async (interaction) => {
        if (!interaction.isChatInputCommand() || interaction.commandName !== 'welfare') return;

        const uni = await getUniForGuild(interaction.guildId);
        if (!uni) {
          return interaction.reply({
            content: 'This server is not linked to a university on the platform.',
            ephemeral: true,
          });
        }

        const { allowed, userId } = await hasWelfarePermission(interaction.user.id, uni.uni_id);
        if (!allowed) {
          return interaction.reply({
            content: 'You do not have the `manage_welfare` permission on the platform. Ask a president to grant you that role.',
            ephemeral: true,
          });
        }

        const sub = interaction.options.getSubcommand();
        await interaction.deferReply({ ephemeral: true });

        try {
          // ---- LIST ----
          if (sub === 'list') {
            const statusFilter = interaction.options.getString('status') || 'open';
            const result = await pool.query(
              `SELECT ticket_ref, subject, status, urgency, category, created_at, assigned_display_name
               FROM welfare_ticket wt
               LEFT JOIN "User" asgn ON asgn.user_id = wt.assigned_to
               WHERE wt.uni_id = $1 AND wt.status = $2
               ORDER BY CASE wt.urgency WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, wt.created_at DESC
               LIMIT 10`,
              [uni.uni_id, statusFilter]
            );

            if (!result.rows.length) {
              return interaction.editReply(`No **${statusFilter.replace('_', ' ')}** welfare tickets found.`);
            }

            const lines = result.rows.map(t =>
              `${URGENCY_EMOJI[t.urgency] || ''} **${t.ticket_ref}** - ${t.subject}\n  ${STATUS_EMOJI[t.status] || ''} \`${t.status.replace('_', ' ')}\` · ${CATEGORY_LABELS[t.category] || t.category}${t.assigned_display_name ? ` · Assigned: ${t.assigned_display_name}` : ''}`
            );
            return interaction.editReply(`**Welfare Tickets (${statusFilter.replace('_', ' ')})**\n\n${lines.join('\n\n')}`);
          }

          // ---- VIEW ----
          if (sub === 'view') {
            const ref = interaction.options.getString('ref').toUpperCase().trim();
            const res = await pool.query(
              `SELECT wt.*, subj.username AS subject_username, subj.display_name AS subject_display_name,
                      asgn.display_name AS assigned_display_name
               FROM welfare_ticket wt
               LEFT JOIN "User" subj ON subj.user_id = wt.subject_user_id
               LEFT JOIN "User" asgn ON asgn.user_id = wt.assigned_to
               WHERE wt.ticket_ref = $1 AND wt.uni_id = $2`,
              [ref, uni.uni_id]
            );
            if (!res.rows.length) {
              return interaction.editReply(`Ticket \`${ref}\` not found.`);
            }
            const t = res.rows[0];
            const lines = [
              `**${t.ticket_ref}** - ${t.subject}`,
              `${URGENCY_EMOJI[t.urgency] || ''} ${t.urgency} urgency · ${STATUS_EMOJI[t.status] || ''} ${t.status.replace('_', ' ')} · ${CATEGORY_LABELS[t.category] || t.category}`,
              t.subject_username ? `Member: ${t.subject_display_name} (@${t.subject_username})` : '',
              t.assigned_display_name ? `Assigned to: ${t.assigned_display_name}` : 'Unassigned',
              `Opened: ${new Date(t.created_at).toLocaleDateString()}`,
              '',
              t.description.slice(0, 800),
              t.discord_thread_id ? `\nThread: <#${t.discord_thread_id}>` : '',
            ].filter(l => l !== undefined);
            return interaction.editReply(lines.join('\n'));
          }

          // ---- STATUS ----
          if (sub === 'status') {
            const ref       = interaction.options.getString('ref').toUpperCase().trim();
            const newStatus = interaction.options.getString('status');
            const isResolving = newStatus === 'resolved' || newStatus === 'closed';

            const res = await pool.query(
              `UPDATE welfare_ticket
               SET status      = $1,
                   resolved_by = CASE WHEN $2 THEN $3 ELSE resolved_by END,
                   resolved_at = CASE WHEN $2 THEN NOW() ELSE resolved_at END,
                   updated_at  = NOW()
               WHERE ticket_ref = $4 AND uni_id = $5
               RETURNING ticket_id, ticket_ref, status`,
              [newStatus, isResolving, userId, ref, uni.uni_id]
            );
            if (!res.rows.length) return interaction.editReply(`Ticket \`${ref}\` not found.`);

            // Fire-and-forget activity log
            pool.query(
              `INSERT INTO welfare_ticket_activity (ticket_id, user_id, type, content) VALUES ($1, $2, 'status_change', $3)`,
              [res.rows[0].ticket_id, userId, newStatus]
            ).catch(() => {});

            return interaction.editReply(`${STATUS_EMOJI[newStatus] || ''} Updated **${ref}** to \`${newStatus.replace('_', ' ')}\`.`);
          }

          // ---- NOTE ----
          if (sub === 'note') {
            const ref  = interaction.options.getString('ref').toUpperCase().trim();
            const text = interaction.options.getString('text');
            if (!text || text.length > 2000) {
              return interaction.editReply('Note must be between 1 and 2000 characters.');
            }

            const ticketRes = await pool.query(
              `SELECT ticket_id FROM welfare_ticket WHERE ticket_ref = $1 AND uni_id = $2`,
              [ref, uni.uni_id]
            );
            if (!ticketRes.rows.length) return interaction.editReply(`Ticket \`${ref}\` not found.`);
            const { ticket_id } = ticketRes.rows[0];

            await pool.query(
              `INSERT INTO welfare_ticket_activity (ticket_id, user_id, type, content) VALUES ($1, $2, 'note', $3)`,
              [ticket_id, userId, text]
            );
            await pool.query(`UPDATE welfare_ticket SET updated_at = NOW() WHERE ticket_id = $1`, [ticket_id]);

            return interaction.editReply(`Note added to **${ref}**.`);
          }

          // ---- ASSIGN ----
          if (sub === 'assign') {
            const ref        = interaction.options.getString('ref').toUpperCase().trim();
            const targetUser = interaction.options.getUser('member');

            const memberRes = await pool.query(
              `SELECT user_id, display_name, username FROM "User"
               WHERE discord_id = $1 AND uni_id = $2 LIMIT 1`,
              [targetUser.id, uni.uni_id]
            );
            if (!memberRes.rows.length) {
              return interaction.editReply(`${targetUser.username} doesn't have a platform account linked to this university.`);
            }
            const { user_id: targetUserId, display_name, username } = memberRes.rows[0];
            const name = display_name || username;

            const res = await pool.query(
              `UPDATE welfare_ticket SET assigned_to = $1, updated_at = NOW()
               WHERE ticket_ref = $2 AND uni_id = $3
               RETURNING ticket_id, ticket_ref`,
              [targetUserId, ref, uni.uni_id]
            );
            if (!res.rows.length) return interaction.editReply(`Ticket \`${ref}\` not found.`);

            pool.query(
              `INSERT INTO welfare_ticket_activity (ticket_id, user_id, type, content) VALUES ($1, $2, 'assigned', $3)`,
              [res.rows[0].ticket_id, userId, name]
            ).catch(() => {});

            return interaction.editReply(`Assigned **${ref}** to **${name}**.`);
          }

          // ---- LINK ----
          if (sub === 'link') {
            const ref = interaction.options.getString('ticket').toUpperCase().trim();
            const threadId  = interaction.channelId;
            const guildId   = interaction.guildId;

            const ticketRes = await pool.query(
              `SELECT ticket_id, ticket_ref, subject, discord_thread_id
               FROM welfare_ticket WHERE ticket_ref = $1 AND uni_id = $2`,
              [ref, uni.uni_id]
            );
            if (!ticketRes.rows.length) {
              return interaction.editReply(`Ticket \`${ref}\` not found.`);
            }
            const ticket = ticketRes.rows[0];

            if (ticket.discord_thread_id && ticket.discord_thread_id === threadId) {
              return interaction.editReply(`**${ref}** is already linked to this thread.`);
            }

            await pool.query(
              `UPDATE welfare_ticket SET discord_thread_id = $1, discord_guild_id = $2, updated_at = NOW()
               WHERE ticket_id = $3`,
              [threadId, guildId, ticket.ticket_id]
            );

            const prevNote = ticket.discord_thread_id && ticket.discord_thread_id !== threadId
              ? ` (replaced previous thread <#${ticket.discord_thread_id}>)`
              : '';
            return interaction.editReply(`Linked **${ticket.ticket_ref}** - ${ticket.subject} to this thread${prevNote}.`);
          }
        } catch (err) {
          logger.error('discord.welfare.handler_error', { category: 'discord', subcommand: sub, error: err.message });
          return interaction.editReply('An error occurred. Please try again.');
        }
      });

      return { registerForGuild };
    },
  };
}
