/**
 * Discord Integration Routes
 *
 * Mounted at /api/committee/:uni_id/discord
 */

import express from 'express';
import { getValidDiscordToken, getUserGuilds } from '../utils/discord.js';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';

const router = express.Router({ mergeParams: true });

// Shared auth + committee check
async function requireCommitteeMember(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  const { uni_id } = req.params;
  const result = await req.db.query(
    `SELECT EXISTS (
       SELECT 1 FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
     ) as is_member`,
    [req.session.userId, uni_id]
  );
  if (!result.rows[0].is_member) {
    return res.status(403).json({ error: 'Not a committee member' });
  }
  next();
}

async function requirePresidentRole(req, res, next) {
  const { uni_id } = req.params;
  const result = await req.db.query(
    `SELECT EXISTS (
       SELECT 1 FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
         AND cr.is_president = TRUE
     ) as is_president`,
    [req.session.userId, uni_id]
  );
  if (!result.rows[0].is_president) {
    return res.status(403).json({ error: 'President only' });
  }
  next();
}

async function requirePresidentOrAdmin(req, res, next) {
  const { uni_id } = req.params;
  const result = await req.db.query(
    `SELECT EXISTS (
       SELECT 1 FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       LEFT JOIN rolepermission rp ON rp.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
         AND (cr.is_president = TRUE OR rp.permission_type = 'admin')
     ) as has_access`,
    [req.session.userId, uni_id]
  );
  if (!result.rows[0].has_access) {
    return res.status(403).json({ error: 'President or admin only' });
  }
  next();
}

/**
 * GET /status
 * University's Discord link status
 */
router.get('/status', requireCommitteeMember, async (req, res) => {
  const { uni_id } = req.params;
  try {
    const result = await req.db.query(
      `SELECT discord_guild_id, discord_default_guild_id, discord_default_category_id,
              discord_staging_voice_id, discord_announcements_channel_id,
              discord_linked_at, discord_verified_role_id,
              discord_announcement_channel_ids, welfare_forum_channel_id,
              audit_log_channel_id, mail_notification_channel_id,
              committee_guild_id, committee_guild_linked_at
       FROM University WHERE uni_id = $1`,
      [uni_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'University not found' });
    }

    const uni = result.rows[0];
    const botClient = req.app.locals.discordBot?.client;
    let guildInfo = null;

    if (uni.discord_guild_id) {
      const guild = botClient?.guilds?.cache?.get(uni.discord_guild_id);
      if (guild) {
        guildInfo = {
          id: guild.id,
          name: guild.name,
          icon: guild.iconURL({ size: 64 }),
        };
      } else {
        guildInfo = { id: uni.discord_guild_id, name: null, icon: null };
      }
    }

    // Committee guild info
    let committeeGuildInfo = null;
    if (uni.committee_guild_id) {
      const cGuild = botClient?.guilds?.cache?.get(uni.committee_guild_id);
      committeeGuildInfo = cGuild
        ? { id: cGuild.id, name: cGuild.name, icon: cGuild.iconURL({ size: 64 }) }
        : { id: uni.committee_guild_id, name: null, icon: null };
    }

    // Fetch game Discord servers
    const gameServersResult = await req.db.query(
      `SELECT ugs.id, ugs.game_id, ugs.guild_id, ugs.guild_name, ugs.guild_icon,
              ugs.linked_at, g.game_name
       FROM uni_game_discord_server ugs
       JOIN game g ON g.game_id = ugs.game_id
       WHERE ugs.uni_id = $1
       ORDER BY g.game_name`,
      [uni_id]
    );
    const gameServers = gameServersResult.rows.map(gs => {
      const gsGuild = botClient?.guilds?.cache?.get(gs.guild_id);
      return {
        id: gs.id,
        game_id: gs.game_id,
        game_name: gs.game_name,
        guild_id: gs.guild_id,
        guild_name: gsGuild?.name || gs.guild_name || null,
        guild_icon: gsGuild?.iconURL({ size: 64 }) || gs.guild_icon || null,
        linked_at: gs.linked_at,
      };
    });

    res.json({
      linked: !!uni.discord_guild_id,
      guild: guildInfo,
      committeeGuild: committeeGuildInfo,
      committeeLinkedAt: uni.committee_guild_linked_at,
      defaults: {
        defaultGuildId: uni.discord_default_guild_id || null,
        categoryId: uni.discord_default_category_id,
        stagingVoiceId: uni.discord_staging_voice_id,
        announcementsId: uni.discord_announcements_channel_id,
        verifiedRoleId: uni.discord_verified_role_id || null,
        announcementChannelIds: uni.discord_announcement_channel_ids || [],
        welfareForum: uni.welfare_forum_channel_id || null,
        auditLogChannel: uni.audit_log_channel_id || null,
        mailNotificationChannel: uni.mail_notification_channel_id || null,
      },
      linkedAt: uni.discord_linked_at,
      gameServers,
    });
  } catch (error) {
    logger.error('discord.status.fetch_failed', ctx(req, { event: 'discord.status.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch discord status' });
  }
});

/**
 * POST /link
 * Link a Discord guild to the university
 */
router.post('/link', requireCommitteeMember, requirePresidentRole, async (req, res) => {
  const { uni_id } = req.params;
  const { guild_id } = req.body;

  if (!guild_id || typeof guild_id !== 'string') {
    return res.status(400).json({ error: 'guild_id is required' });
  }

  try {
    // Check if bot is in the guild first (cheap, no API call)
    const botClient = req.app.locals.discordBot?.client;
    const botInGuild = botClient?.guilds?.cache?.has(guild_id);

    if (!botInGuild) {
      const clientId = process.env.DISCORD_CLIENT_ID;
      const inviteUrl = `https://discord.com/api/oauth2/authorize?client_id=${clientId}&permissions=19922944&scope=bot&guild_id=${guild_id}`;
      return res.status(400).json({
        error: 'bot_not_in_guild',
        message: 'The bot is not in that server. Add it first.',
        inviteUrl,
      });
    }

    // Bot is present - now verify user has MANAGE_GUILD permission via Discord API
    const token = await getValidDiscordToken(req.db, req.session.userId);
    const guilds = await getUserGuilds(token);

    const userGuild = guilds.find(g => g.id === guild_id);
    if (!userGuild) {
      return res.status(400).json({ error: 'You are not a member of that server' });
    }

    const MANAGE_GUILD = BigInt(0x20);
    const ADMINISTRATOR = BigInt(0x8);
    const guildPerms = BigInt(userGuild.permissions || '0');
    const hasGuildPerms = userGuild.owner || (guildPerms & MANAGE_GUILD) !== 0n || (guildPerms & ADMINISTRATOR) !== 0n;
    if (!hasGuildPerms) {
      return res.status(403).json({ error: 'You need Manage Server permission in that Discord server' });
    }

    // Check guild isn't already linked to another university
    const existingLink = await req.db.query(
      'SELECT uni_id FROM University WHERE discord_guild_id = $1 AND uni_id != $2',
      [guild_id, uni_id]
    );
    if (existingLink.rows.length > 0) {
      return res.status(409).json({ error: 'This Discord server is already linked to another university' });
    }

    // Link
    await req.db.query(
      `UPDATE University
       SET discord_guild_id = $1, discord_linked_at = CURRENT_TIMESTAMP, discord_linked_by = $2
       WHERE uni_id = $3`,
      [guild_id, req.session.userId, uni_id]
    );

    const guild = botClient.guilds.cache.get(guild_id);
    logger.info('discord.guild.linked', ctx(req, { event: 'discord.guild.linked', uniId: uni_id, guildId: guild_id, guildName: guild.name }));
    res.json({
      success: true,
      guild: {
        id: guild.id,
        name: guild.name,
        icon: guild.iconURL({ size: 64 }),
      },
    });
  } catch (error) {
    logger.error('discord.guild.link_failed', ctx(req, { event: 'discord.guild.link_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: error.message || 'Failed to link Discord server' });
  }
});

/**
 * DELETE /link
 * Unlink Discord guild (president only)
 */
router.delete('/link', requireCommitteeMember, requirePresidentRole, async (req, res) => {
  const { uni_id } = req.params;
  try {
    await req.db.query(
      `UPDATE University
       SET discord_guild_id = NULL, discord_default_category_id = NULL,
           discord_staging_voice_id = NULL, discord_announcements_channel_id = NULL,
           discord_linked_at = NULL, discord_linked_by = NULL
       WHERE uni_id = $1`,
      [uni_id]
    );
    logger.warn('discord.guild.unlinked', ctx(req, { event: 'discord.guild.unlinked', uniId: uni_id }));
    res.json({ success: true });
  } catch (error) {
    logger.error('discord.guild.unlink_failed', ctx(req, { event: 'discord.guild.unlink_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to unlink Discord server' });
  }
});

/**
 * POST /committee-link
 * Link a separate committee Discord server
 */
router.post('/committee-link', requireCommitteeMember, requirePresidentOrAdmin, async (req, res) => {
  const { uni_id } = req.params;
  const { guild_id } = req.body;

  if (!guild_id || typeof guild_id !== 'string') {
    return res.status(400).json({ error: 'guild_id is required' });
  }

  try {
    // Committee server is a premium feature
    const premiumCheck = await req.db.query('SELECT is_premium FROM University WHERE uni_id = $1', [uni_id]);
    if (!premiumCheck.rows[0]?.is_premium) {
      return res.status(403).json({ premium_required: true, error: 'Linking a committee server requires a premium university account' });
    }

    const botClient = req.app.locals.discordBot?.client;
    const botInGuild = botClient?.guilds?.cache?.has(guild_id);
    if (!botInGuild) {
      const clientId = process.env.DISCORD_CLIENT_ID;
      const inviteUrl = `https://discord.com/api/oauth2/authorize?client_id=${clientId}&permissions=19922944&scope=bot&guild_id=${guild_id}`;
      return res.status(400).json({ error: 'bot_not_in_guild', message: 'The bot is not in that server.', inviteUrl });
    }

    const token = await getValidDiscordToken(req.db, req.session.userId);
    const guilds = await getUserGuilds(token);
    const userGuild = guilds.find(g => g.id === guild_id);
    if (!userGuild) return res.status(400).json({ error: 'You are not a member of that server' });
    const MANAGE_GUILD = BigInt(0x20);
    const ADMINISTRATOR = BigInt(0x8);
    const committeeGuildPerms = BigInt(userGuild.permissions || '0');
    const hasCommitteePerms = userGuild.owner || (committeeGuildPerms & MANAGE_GUILD) !== 0n || (committeeGuildPerms & ADMINISTRATOR) !== 0n;
    if (!hasCommitteePerms) {
      return res.status(403).json({ error: 'You need Manage Server permission in that Discord server' });
    }

    await req.db.query(
      `UPDATE University SET committee_guild_id = $1, committee_guild_linked_at = NOW(), committee_guild_linked_by = $2 WHERE uni_id = $3`,
      [guild_id, req.session.userId, uni_id]
    );

    const guild = botClient.guilds.cache.get(guild_id);
    logger.info('discord.committee_guild.linked', ctx(req, { event: 'discord.committee_guild.linked', uniId: uni_id, guildId: guild_id, guildName: guild.name }));
    res.json({ success: true, guild: { id: guild.id, name: guild.name, icon: guild.iconURL({ size: 64 }) } });
  } catch (error) {
    logger.error('discord.committee_guild.link_failed', ctx(req, { event: 'discord.committee_guild.link_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: error.message || 'Failed to link committee server' });
  }
});

/**
 * DELETE /committee-link
 * Unlink committee Discord server
 */
router.delete('/committee-link', requireCommitteeMember, requirePresidentOrAdmin, async (req, res) => {
  const { uni_id } = req.params;
  try {
    await req.db.query(
      `UPDATE University SET committee_guild_id = NULL, committee_guild_linked_at = NULL, committee_guild_linked_by = NULL WHERE uni_id = $1`,
      [uni_id]
    );
    logger.warn('discord.committee_guild.unlinked', ctx(req, { event: 'discord.committee_guild.unlinked', uniId: uni_id }));
    res.json({ success: true });
  } catch (error) {
    logger.error('discord.committee_guild.unlink_failed', ctx(req, { event: 'discord.committee_guild.unlink_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to unlink committee server' });
  }
});

/**
 * GET /committee-channels
 * Fetch channels from the committee guild (if linked), otherwise fall back to main guild
 */
router.get('/committee-channels', requireCommitteeMember, async (req, res) => {
  const { uni_id } = req.params;
  try {
    const result = await req.db.query(
      'SELECT committee_guild_id, discord_guild_id FROM University WHERE uni_id = $1',
      [uni_id]
    );
    const guildId = result.rows[0]?.committee_guild_id || result.rows[0]?.discord_guild_id;
    if (!guildId) return res.status(400).json({ error: 'No Discord server linked' });

    const botClient = req.app.locals.discordBot?.client;
    const guild = botClient?.guilds?.cache?.get(guildId);
    if (!guild) return res.status(400).json({ error: 'Bot cannot access this server' });

    await guild.channels.fetch().catch(() => null);

    const textChannels = [];
    const forumChannels = [];
    for (const [, ch] of guild.channels.cache) {
      if (ch.type === 0 || ch.type === 5) textChannels.push({ id: ch.id, name: ch.name });
      else if (ch.type === 15) forumChannels.push({ id: ch.id, name: ch.name });
    }
    const byName = (a, b) => a.name.localeCompare(b.name);
    textChannels.sort(byName);
    forumChannels.sort(byName);

    res.json({ textChannels, forumChannels, guildId, guildName: guild.name });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch committee channels' });
  }
});

/**
 * Helper: extract channels from a guild into flat arrays with category metadata.
 * Each channel entry carries guild_id, guild_name, guild_type, game_id, game_name,
 * and categoryName (resolved from the guild's category map).
 */
function extractGuildChannels(guild, meta = {}) {
  // Build category id→name map first
  const categoryMap = {};
  for (const [, ch] of guild.channels.cache) {
    if (ch.type === 4) categoryMap[ch.id] = ch.name;
  }

  const base = {
    guild_id: guild.id,
    guild_name: meta.guild_name || guild.name,
    guild_type: meta.guild_type || 'main',
    game_id: meta.game_id || null,
    game_name: meta.game_name || null,
  };

  const categories = [];
  const voiceChannels = [];
  const textChannels = [];
  const forumChannels = [];

  for (const [, ch] of guild.channels.cache) {
    const categoryName = ch.parentId ? (categoryMap[ch.parentId] || null) : null;
    if (ch.type === 4) {
      categories.push({ ...base, id: ch.id, name: ch.name });
    } else if (ch.type === 2) {
      voiceChannels.push({ ...base, id: ch.id, name: ch.name, parentId: ch.parentId, categoryName });
    } else if (ch.type === 0 || ch.type === 5) {
      textChannels.push({ ...base, id: ch.id, name: ch.name, parentId: ch.parentId, categoryName });
    } else if (ch.type === 15) {
      forumChannels.push({ ...base, id: ch.id, name: ch.name, parentId: ch.parentId, categoryName });
    }
  }

  const byName = (a, b) => a.name.localeCompare(b.name);
  return {
    categories: categories.sort(byName),
    voiceChannels: voiceChannels.sort(byName),
    textChannels: textChannels.sort(byName),
    forumChannels: forumChannels.sort(byName),
  };
}

/**
 * GET /channels
 * Fetch categories, voice, and text channels from the linked main guild AND
 * all linked game Discord servers.  Each channel entry includes guild_id,
 * guild_name, guild_type ('main'|'game'), game_id, game_name, and categoryName
 * so the frontend can render "Category > channel-name" grouped by server.
 */
router.get('/channels', requireCommitteeMember, async (req, res) => {
  const { uni_id } = req.params;
  try {
    const result = await req.db.query(
      `SELECT u.discord_guild_id,
              json_agg(json_build_object(
                'game_id', ugs.game_id,
                'game_name', g.game_name,
                'guild_id', ugs.guild_id
              )) FILTER (WHERE ugs.guild_id IS NOT NULL) AS game_servers
       FROM University u
       LEFT JOIN uni_game_discord_server ugs ON ugs.uni_id = u.uni_id
       LEFT JOIN game g ON g.game_id = ugs.game_id
       WHERE u.uni_id = $1
       GROUP BY u.discord_guild_id`,
      [uni_id]
    );

    if (result.rows.length === 0 || !result.rows[0].discord_guild_id) {
      return res.status(400).json({ error: 'No Discord server linked' });
    }

    const { discord_guild_id: mainGuildId, game_servers } = result.rows[0];
    const botClient = req.app.locals.discordBot?.client;

    // Aggregate all channels across servers
    const allCategories = [];
    const allVoiceChannels = [];
    const allTextChannels = [];
    const allForumChannels = [];

    // Main guild
    const mainGuild = botClient?.guilds?.cache?.get(mainGuildId);
    if (mainGuild) {
      await mainGuild.channels.fetch().catch(() => null);
      const extracted = extractGuildChannels(mainGuild, { guild_type: 'main' });
      allCategories.push(...extracted.categories);
      allVoiceChannels.push(...extracted.voiceChannels);
      allTextChannels.push(...extracted.textChannels);
      allForumChannels.push(...extracted.forumChannels);
    }

    // Game servers
    for (const gs of (game_servers || [])) {
      const gsGuild = botClient?.guilds?.cache?.get(gs.guild_id);
      if (!gsGuild) continue;
      await gsGuild.channels.fetch().catch(() => null);
      const extracted = extractGuildChannels(gsGuild, {
        guild_type: 'game',
        game_id: gs.game_id,
        game_name: gs.game_name,
      });
      allCategories.push(...extracted.categories);
      allVoiceChannels.push(...extracted.voiceChannels);
      allTextChannels.push(...extracted.textChannels);
      allForumChannels.push(...extracted.forumChannels);
    }

    // Find category IDs already used by active trials (main guild only)
    const usedResult = await req.db.query(
      `SELECT discord_category_id FROM TrialSession
       WHERE uni_id = $1 AND status NOT IN ('closed') AND discord_category_id IS NOT NULL`,
      [uni_id]
    );
    const usedCategoryIds = usedResult.rows.map(r => r.discord_category_id);

    // Legacy flat arrays (main guild only) for backward compat with existing selectors
    const mainChannels = mainGuild ? extractGuildChannels(mainGuild, { guild_type: 'main' }) : { categories: [], voiceChannels: [], textChannels: [], forumChannels: [] };

    res.json({
      // Legacy flat fields — main guild only (used by trial/defaults selectors)
      categories: mainChannels.categories,
      voiceChannels: mainChannels.voiceChannels,
      textChannels: mainChannels.textChannels,
      forumChannels: mainChannels.forumChannels,
      usedCategoryIds,
      // Multi-server fields — used by announcement channel picker and team discord settings
      allCategories,
      allVoiceChannels,
      allTextChannels,
      allForumChannels,
    });
  } catch (error) {
    logger.error('discord.channels.fetch_failed', ctx(req, { event: 'discord.channels.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch Discord channels' });
  }
});

/**
 * PUT /defaults
 * Save default category/staging/announcements channel IDs + verified role + announcement channels
 */
router.put('/defaults', requireCommitteeMember, requirePresidentOrAdmin, async (req, res) => {
  const { uni_id } = req.params;
  const {
    categoryId,
    stagingVoiceId,
    announcementsId,
    defaultGuildId,
    verified_role_id,
    announcement_channel_ids,
    welfare_forum_channel_id,
    audit_log_channel_id,
    mail_notification_channel_id,
  } = req.body;

  const sanitizeChannelId = (v) => v ? String(v).replace(/\D/g, '') || null : null;
  const welfareForumChannelId     = sanitizeChannelId(welfare_forum_channel_id);
  const auditLogChannelId         = sanitizeChannelId(audit_log_channel_id);
  const mailNotificationChannelId = sanitizeChannelId(mail_notification_channel_id);

  try {
    await req.db.query(
      `UPDATE University
       SET discord_default_guild_id = $1,
           discord_default_category_id = $2,
           discord_staging_voice_id = $3,
           discord_announcements_channel_id = $4,
           discord_verified_role_id = $5,
           discord_announcement_channel_ids = $6,
           welfare_forum_channel_id = $7,
           audit_log_channel_id = $8,
           mail_notification_channel_id = $9
       WHERE uni_id = $10`,
      [
        defaultGuildId || null,
        categoryId || null,
        stagingVoiceId || null,
        announcementsId || null,
        verified_role_id || null,
        JSON.stringify(announcement_channel_ids || []),
        welfareForumChannelId,
        auditLogChannelId,
        mailNotificationChannelId,
        uni_id,
      ]
    );
    logger.info('discord.defaults.saved', ctx(req, { event: 'discord.defaults.saved', uniId: uni_id }));
    res.json({ success: true });
  } catch (error) {
    logger.error('discord.defaults.save_failed', ctx(req, { event: 'discord.defaults.save_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to save defaults' });
  }
});

/**
 * GET /bot-invite-url
 * Return OAuth2 bot invite URL
 */
router.get('/bot-invite-url', requireCommitteeMember, async (_req, res) => {
  const clientId = process.env.DISCORD_CLIENT_ID;
  if (!clientId) {
    return res.status(500).json({ error: 'Bot client ID not configured' });
  }
  const inviteUrl = `https://discord.com/api/oauth2/authorize?client_id=${clientId}&permissions=19922944&scope=bot`;
  res.json({ inviteUrl });
});

/**
 * GET /roles
 * Fetch guild roles (excluding @everyone and bot-managed roles)
 */
router.get('/roles', requireCommitteeMember, async (req, res) => {
  const { uni_id } = req.params;
  try {
    const result = await req.db.query(
      'SELECT discord_guild_id FROM University WHERE uni_id = $1',
      [uni_id]
    );
    if (!result.rows[0]?.discord_guild_id) {
      return res.status(400).json({ error: 'No Discord server linked' });
    }
    const guildId = result.rows[0].discord_guild_id;
    const botClient = req.app.locals.discordBot?.client;
    const guild = botClient?.guilds?.cache?.get(guildId);
    if (!guild) return res.status(400).json({ error: 'Bot cannot access this Discord server' });

    await guild.roles.fetch().catch(() => null);

    const roles = [];
    for (const [, role] of guild.roles.cache) {
      if (role.name === '@everyone') continue;
      if (role.managed) continue; // bot-managed roles
      roles.push({ id: role.id, name: role.name, color: role.hexColor, position: role.position });
    }
    roles.sort((a, b) => b.position - a.position);

    res.json({ roles });
  } catch (error) {
    logger.error('discord.roles.fetch_failed', ctx(req, { event: 'discord.roles.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch Discord roles' });
  }
});

/**
 * GET /events
 * Fetch Discord scheduled events from linked guild
 */
router.get('/events', requireCommitteeMember, async (req, res) => {
  const { uni_id } = req.params;
  try {
    const result = await req.db.query(
      'SELECT discord_guild_id FROM University WHERE uni_id = $1',
      [uni_id]
    );
    if (!result.rows[0]?.discord_guild_id) {
      return res.status(400).json({ error: 'No Discord server linked' });
    }
    const guildId = result.rows[0].discord_guild_id;
    const botClient = req.app.locals.discordBot?.client;
    const guild = botClient?.guilds?.cache?.get(guildId);
    if (!guild) return res.status(400).json({ error: 'Bot cannot access this Discord server' });

    const scheduled = await guild.scheduledEvents.fetch().catch(() => null);
    if (!scheduled) return res.json({ events: [] });

    // Filter out events already imported into the DB
    const importedRes = await req.db.query(
      `SELECT discord_event_id FROM universityevent WHERE uni_id = $1 AND discord_event_id IS NOT NULL`,
      [uni_id]
    );
    const importedIds = new Set(importedRes.rows.map((r) => r.discord_event_id));

    const events = [...scheduled.values()]
      .filter((e) => !importedIds.has(e.id))
      .map((e) => ({
        id: e.id,
        name: e.name,
        description: e.description || null,
        start_time: e.scheduledStartAt?.toISOString() || null,
        end_time: e.scheduledEndAt?.toISOString() || null,
        status: e.status,
        location: e.entityMetadata?.location || null,
        user_count: e.userCount || 0,
      }));

    res.json({ events });
  } catch (error) {
    logger.error('discord.events.fetch_failed', ctx(req, { event: 'discord.events.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch Discord events' });
  }
});

/**
 * POST /events/:discord_event_id/import
 * Import a Discord scheduled event as a universityevent
 */
router.post('/events/:discord_event_id/import', requireCommitteeMember, async (req, res) => {
  const { uni_id, discord_event_id } = req.params;
  try {
    const result = await req.db.query(
      'SELECT discord_guild_id FROM University WHERE uni_id = $1',
      [uni_id]
    );
    if (!result.rows[0]?.discord_guild_id) {
      return res.status(400).json({ error: 'No Discord server linked' });
    }
    const guildId = result.rows[0].discord_guild_id;
    const botClient = req.app.locals.discordBot?.client;
    const guild = botClient?.guilds?.cache?.get(guildId);
    if (!guild) return res.status(400).json({ error: 'Bot cannot access this Discord server' });

    const discordEvent = await guild.scheduledEvents.fetch(discord_event_id).catch(() => null);
    if (!discordEvent) return res.status(404).json({ error: 'Discord event not found' });

    // Check for duplicate
    const existing = await req.db.query(
      'SELECT event_id FROM universityevent WHERE uni_id = $1 AND discord_event_id = $2',
      [uni_id, discord_event_id]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'This Discord event has already been imported' });
    }

    const insertResult = await req.db.query(
      `INSERT INTO universityevent
         (uni_id, title, description, event_date, end_date, location, event_type,
          is_visible, created_by, discord_event_id)
       VALUES ($1, $2, $3, $4, $5, $6, 'event', TRUE, $7, $8)
       RETURNING *`,
      [
        uni_id,
        discordEvent.name,
        discordEvent.description || null,
        discordEvent.scheduledStartAt?.toISOString(),
        discordEvent.scheduledEndAt?.toISOString() || null,
        discordEvent.entityMetadata?.location || null,
        req.session.userId,
        discord_event_id,
      ]
    );

    logger.info('discord.event.imported', ctx(req, { event: 'discord.event.imported', uniId: uni_id, discordEventId: discord_event_id, title: discordEvent.name }));
    res.json({ event: insertResult.rows[0] });
  } catch (error) {
    logger.error('discord.event.import_failed', ctx(req, { event: 'discord.event.import_failed', uniId: uni_id, discordEventId: discord_event_id, error: error.message }));
    res.status(500).json({ error: 'Failed to import Discord event' });
  }
});

/**
 * GET /announcement-messages
 * For each configured announcement channel, return recent messages (with hidden flags)
 */
router.get('/announcement-messages', requireCommitteeMember, async (req, res) => {
  const { uni_id } = req.params;
  try {
    const uniResult = await req.db.query(
      `SELECT discord_guild_id, discord_announcement_channel_ids FROM University WHERE uni_id = $1`,
      [uni_id]
    );
    if (!uniResult.rows[0]?.discord_guild_id) {
      return res.json({ channels: [] });
    }
    const channelIds = uniResult.rows[0].discord_announcement_channel_ids || [];
    if (channelIds.length === 0) return res.json({ channels: [] });

    const botClient = req.app.locals.discordBot?.client;
    const announcementFeed = req.app.locals.discordBot?.getFeature?.('announcementFeed');
    if (!announcementFeed) return res.json({ channels: [] });

    // Fetch hidden message IDs for this uni
    const hiddenRes = await req.db.query(
      'SELECT message_id FROM discord_hidden_message WHERE uni_id = $1',
      [uni_id]
    );
    const hiddenIds = new Set(hiddenRes.rows.map((r) => r.message_id));

    const channels = [];
    for (const channelId of channelIds) {
      const messages = await announcementFeed.getMessages(channelId, 20);
      // Fetch channel name
      const channel = await botClient?.channels?.fetch(channelId).catch(() => null);
      const channelName = channel?.name || channelId;

      const enriched = messages.map((m) => ({ ...m, is_hidden: hiddenIds.has(m.id) }));
      channels.push({ channel_id: channelId, channel_name: channelName, messages: enriched });
    }

    res.json({ channels });
  } catch (error) {
    logger.error('discord.announcements.fetch_failed', ctx(req, { event: 'discord.announcements.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch announcement messages' });
  }
});

/**
 * POST /hide-message
 * Hide a specific Discord message from the public page
 */
router.post('/hide-message', requireCommitteeMember, requirePresidentOrAdmin, async (req, res) => {
  const { uni_id } = req.params;
  const { channel_id, message_id } = req.body;
  if (!channel_id || !message_id) {
    return res.status(400).json({ error: 'channel_id and message_id are required' });
  }
  try {
    await req.db.query(
      `INSERT INTO discord_hidden_message (uni_id, channel_id, message_id)
       VALUES ($1, $2, $3) ON CONFLICT (uni_id, message_id) DO NOTHING`,
      [uni_id, channel_id, message_id]
    );
    res.json({ success: true });
  } catch (error) {
    logger.error('discord.message.hide_failed', ctx(req, { event: 'discord.message.hide_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to hide message' });
  }
});

/**
 * DELETE /hide-message/:message_id
 * Unhide a message
 */
router.delete('/hide-message/:message_id', requireCommitteeMember, requirePresidentOrAdmin, async (req, res) => {
  const { uni_id, message_id } = req.params;
  try {
    await req.db.query(
      'DELETE FROM discord_hidden_message WHERE uni_id = $1 AND message_id = $2',
      [uni_id, message_id]
    );
    res.json({ success: true });
  } catch (error) {
    logger.error('discord.message.unhide_failed', ctx(req, { event: 'discord.message.unhide_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to unhide message' });
  }
});

/**
 * POST /users/sync-all
 * Sync all active committee members' Discord roles for this university
 */
router.post('/users/sync-all', requireCommitteeMember, requirePresidentOrAdmin, async (req, res) => {
  const { uni_id } = req.params;
  try {
    const uniResult = await req.db.query(
      'SELECT discord_guild_id FROM University WHERE uni_id = $1',
      [uni_id]
    );
    if (!uniResult.rows[0]?.discord_guild_id) {
      return res.status(400).json({ error: 'No Discord server linked' });
    }
    const guildId = uniResult.rows[0].discord_guild_id;
    const memberSync = req.app.locals.discordBot?.getFeature?.('memberSync');
    if (!memberSync) return res.status(503).json({ error: 'Bot not available' });

    // Get all active committee members with a discord_id
    const usersRes = await req.db.query(
      `SELECT DISTINCT u.discord_id
       FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       JOIN "User" u ON ucr.user_id = u.user_id
       WHERE cr.uni_id = $1 AND ucr.is_active = TRUE AND u.discord_id IS NOT NULL`,
      [uni_id]
    );

    let synced = 0;
    for (const row of usersRes.rows) {
      await memberSync.syncUserRoles(guildId, row.discord_id).catch(() => null);
      synced++;
    }

    logger.info('discord.users.sync_all', ctx(req, { event: 'discord.users.sync_all', uniId: uni_id, synced }));
    res.json({ success: true, synced });
  } catch (error) {
    logger.error('discord.users.sync_all_failed', ctx(req, { event: 'discord.users.sync_all_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to sync users' });
  }
});

/**
 * POST /notify-unsigned
 * DM any guild member who holds a mapped committee role but has no platform account.
 * President-only.
 */
router.post('/notify-unsigned', requirePresidentRole, async (req, res) => {
  const { uni_id } = req.params;
  try {
    // 1. Get all mapped Discord role IDs for this university
    const rolesRes = await req.db.query(
      `SELECT cr.discord_role_id, cr.role_name
       FROM committeerole cr
       WHERE cr.uni_id = $1 AND cr.discord_role_id IS NOT NULL`,
      [uni_id]
    );
    if (rolesRes.rows.length === 0) {
      return res.json({ notified: 0, already_registered: 0, dm_failed: 0 });
    }

    const mappedRoleIds = new Set(rolesRes.rows.map((r) => r.discord_role_id));
    const roleNames = Object.fromEntries(rolesRes.rows.map((r) => [r.discord_role_id, r.role_name]));

    // 2. Fetch guild
    const uniRes = await req.db.query(
      'SELECT discord_guild_id, uni_name FROM University WHERE uni_id = $1',
      [uni_id]
    );
    if (!uniRes.rows[0]?.discord_guild_id) {
      return res.status(400).json({ error: 'No Discord server linked' });
    }
    const { discord_guild_id: guildId, uni_name: uniName } = uniRes.rows[0];
    const botClient = req.app.locals.discordBot?.client;
    const guild = botClient?.guilds?.cache?.get(guildId);
    if (!guild) return res.status(400).json({ error: 'Bot cannot access this Discord server' });

    // 3. Fetch all guild members
    const members = await guild.members.fetch().catch(() => null);
    if (!members) return res.status(400).json({ error: 'Failed to fetch guild members' });

    const siteUrl = process.env.PLATFORM_URL || 'https://sneakyunihub.com';
    let notified = 0;
    let already_registered = 0;
    let dm_failed = 0;

    // Phase A: collect target members without any DB queries
    const targetMembers = [];
    for (const [memberId, member] of members) {
      if (member.user.bot) continue;
      const memberRoleIds = [...member.roles.cache.keys()];
      const matchedRoleId = memberRoleIds.find((id) => mappedRoleIds.has(id));
      if (matchedRoleId) targetMembers.push({ memberId, member, matchedRoleId });
    }

    // Early return guard (avoids empty-array ANY($1) edge case)
    if (targetMembers.length === 0) {
      return res.json({ notified: 0, already_registered: 0, dm_failed: 0 });
    }

    // Phase B: single bulk query to find already-registered members
    const discordIds = targetMembers.map((m) => m.memberId);
    const registeredRes = await req.db.query(
      `SELECT discord_id FROM "User" WHERE discord_id = ANY($1)`,
      [discordIds]
    );
    const registeredSet = new Set(registeredRes.rows.map((r) => r.discord_id));

    // Phase C: send DMs using Set membership check
    for (const { memberId, member, matchedRoleId } of targetMembers) {
      if (registeredSet.has(memberId)) { already_registered++; continue; }
      const roleName = roleNames[matchedRoleId] || 'committee';
      try {
        await member.send(
          `Hi! You have a **${roleName}** role at **${uniName}** on Discord.\n\n` +
          `Your society uses **Sneaky's Esports Uni Hub** to manage committee members, teams, player trials, and more.\n\n` +
          `Sign up with your Discord account at ${siteUrl} to access the committee portal and get started.`
        );
        notified++;
      } catch {
        dm_failed++;
      }
    }

    logger.info('discord.notify_unsigned', ctx(req, { event: 'discord.notify_unsigned', uniId: uni_id, notified, already_registered, dm_failed }));
    res.json({ notified, already_registered, dm_failed });
  } catch (error) {
    logger.error('discord.notify_unsigned.failed', ctx(req, { event: 'discord.notify_unsigned.failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to notify members' });
  }
});

/**
 * PUT /trials/:trial_session_id/set-category
 * Set (or change) the Discord category for an in-progress trial session.
 */
router.put('/trials/:trial_session_id/set-category', requireCommitteeMember, async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { categoryId } = req.body;

  if (!categoryId || typeof categoryId !== 'string') {
    return res.status(400).json({ error: 'categoryId is required' });
  }

  try {
    const trialResult = await req.db.query(
      'SELECT status FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2',
      [trial_session_id, uni_id]
    );
    if (trialResult.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });
    if (trialResult.rows[0].status !== 'in_progress') {
      return res.status(400).json({ error: 'Trial is not in progress' });
    }

    await req.db.query(
      'UPDATE TrialSession SET discord_category_id = $1 WHERE trial_session_id = $2',
      [categoryId.slice(0, 30), trial_session_id]
    );

    logger.info('discord.trial.set_category', ctx(req, { event: 'discord.trial.set_category', uniId: uni_id, sessionId: trial_session_id, categoryId }));
    res.json({ success: true, categoryId });
  } catch (error) {
    logger.error('discord.trial.set_category_failed', ctx(req, { event: 'discord.trial.set_category_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update category' });
  }
});

/**
 * PUT /trials/:trial_session_id/set-staging
 * Link an existing voice channel as the staging channel for an in-progress trial.
 */
router.put('/trials/:trial_session_id/set-staging', requireCommitteeMember, async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { stagingVoiceId } = req.body;

  if (!stagingVoiceId || typeof stagingVoiceId !== 'string') {
    return res.status(400).json({ error: 'stagingVoiceId is required' });
  }

  try {
    const trialResult = await req.db.query(
      'SELECT status FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2',
      [trial_session_id, uni_id]
    );
    if (trialResult.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });
    if (trialResult.rows[0].status !== 'in_progress') {
      return res.status(400).json({ error: 'Trial is not in progress' });
    }

    await req.db.query(
      'UPDATE TrialSession SET discord_staging_voice_id = $1 WHERE trial_session_id = $2',
      [stagingVoiceId.slice(0, 30), trial_session_id]
    );

    // Register in bot so voice presence tracking picks it up
    const discordTrialBot = req.app.locals.discordTrialBot;
    if (discordTrialBot) {
      await discordTrialBot.registerTrial(parseInt(trial_session_id), parseInt(uni_id)).catch(() => null);
    }

    logger.info('discord.trial.set_staging', ctx(req, { event: 'discord.trial.set_staging', uniId: uni_id, sessionId: trial_session_id, stagingVoiceId }));
    res.json({ success: true, stagingVoiceId });
  } catch (error) {
    logger.error('discord.trial.set_staging_failed', ctx(req, { event: 'discord.trial.set_staging_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update staging channel' });
  }
});

/**
 * POST /trials/:trial_session_id/create-channels
 * Create all voice channels for every lobby in the given trial session.
 */
router.post('/trials/:trial_session_id/create-channels', requireCommitteeMember, async (req, res) => {
  const { uni_id, trial_session_id } = req.params;

  try {
    // Fetch trial + lobby state
    const trialResult = await req.db.query(
      `SELECT ts.trial_session_id, ts.uni_id, ts.game_id, ts.status, ts.lobby_state, ts.lobby_count
       FROM TrialSession ts
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];
    if (trial.status !== 'in_progress') {
      return res.status(400).json({ error: 'Trial is not in progress' });
    }

    const discordTrialBot = req.app.locals.discordTrialBot;
    if (!discordTrialBot) {
      return res.status(503).json({ error: 'Discord bot is not configured' });
    }

    // Build lobby list from saved state, or generate defaults
    const lobbyState = trial.lobby_state || {};
    let lobbies = lobbyState.lobbies;
    if (!lobbies || lobbies.length === 0) {
      const lobbyNames = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta'];
      const count = trial.lobby_count || 3;
      lobbies = Array.from({ length: count }, (_, i) => ({
        id: i + 1,
        name: `Lobby ${lobbyNames[i] || i + 1}`,
        matches: [],
      }));
    }

    const result = await discordTrialBot.createAllChannels({
      trialSessionId: parseInt(trial_session_id),
      uniId: parseInt(uni_id),
      lobbies,
    });

    logger.info('discord.trial.create_all_channels', ctx(req, {
      event: 'discord.trial.create_all_channels',
      uniId: uni_id,
      sessionId: trial_session_id,
      channelCount: result.channels.length,
    }));

    // Mark channels as created in lobby_state so the button disappears
    await req.db.query(
      `UPDATE TrialSession
       SET lobby_state = COALESCE(lobby_state, '{}'::jsonb) || '{"discordChannelsCreated":true}'::jsonb
       WHERE trial_session_id = $1`,
      [trial_session_id]
    );

    res.json({ success: true, channels: result.channels, categoryId: result.categoryId });
  } catch (error) {
    logger.error('discord.trial.create_all_channels_failed', ctx(req, {
      event: 'discord.trial.create_all_channels_failed',
      uniId: uni_id,
      sessionId: trial_session_id,
      error: error.message,
    }));
    res.status(500).json({ error: error.message || 'Failed to create Discord channels' });
  }
});

/**
 * POST /create-category
 * Create a new Discord category for trials and save it as the university default.
 */
router.post('/create-category', requireCommitteeMember, requirePresidentOrAdmin, async (req, res) => {
  const { uni_id } = req.params;
  const { name } = req.body;

  const discordTrialBot = req.app.locals.discordTrialBot;
  if (!discordTrialBot) return res.status(503).json({ error: 'Discord bot is not configured' });

  try {
    const result = await discordTrialBot.createCategoryInGuild({ uniId: parseInt(uni_id), name: name || 'Trials' });
    await req.db.query(
      'UPDATE University SET discord_default_category_id = $1 WHERE uni_id = $2',
      [result.categoryId, uni_id]
    );
    logger.info('discord.setup.create_category', ctx(req, { event: 'discord.setup.create_category', uniId: uni_id, categoryId: result.categoryId }));
    res.json({ success: true, categoryId: result.categoryId, categoryName: result.categoryName });
  } catch (error) {
    logger.error('discord.setup.create_category_failed', ctx(req, { event: 'discord.setup.create_category_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: error.message || 'Failed to create Discord category' });
  }
});

/**
 * POST /create-staging-voice
 * Create a Staging voice channel and save it as the university default.
 */
router.post('/create-staging-voice', requireCommitteeMember, requirePresidentOrAdmin, async (req, res) => {
  const { uni_id } = req.params;
  const { categoryId } = req.body;

  const discordTrialBot = req.app.locals.discordTrialBot;
  if (!discordTrialBot) return res.status(503).json({ error: 'Discord bot is not configured' });

  try {
    const result = await discordTrialBot.createStagingVoiceInGuild({ uniId: parseInt(uni_id), categoryId });
    await req.db.query(
      'UPDATE University SET discord_staging_voice_id = $1 WHERE uni_id = $2',
      [result.voiceChannelId, uni_id]
    );
    logger.info('discord.setup.create_staging_voice', ctx(req, { event: 'discord.setup.create_staging_voice', uniId: uni_id, channelId: result.voiceChannelId }));
    res.json({ success: true, voiceChannelId: result.voiceChannelId, channelName: result.channelName });
  } catch (error) {
    logger.error('discord.setup.create_staging_voice_failed', ctx(req, { event: 'discord.setup.create_staging_voice_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: error.message || 'Failed to create staging voice channel' });
  }
});

/**
 * POST /create-announcements
 * Create a trial-announcements text channel and save it as the university default.
 */
router.post('/create-announcements', requireCommitteeMember, requirePresidentOrAdmin, async (req, res) => {
  const { uni_id } = req.params;
  const { categoryId } = req.body;

  const discordTrialBot = req.app.locals.discordTrialBot;
  if (!discordTrialBot) return res.status(503).json({ error: 'Discord bot is not configured' });

  try {
    const result = await discordTrialBot.createAnnouncementsInGuild({ uniId: parseInt(uni_id), categoryId });
    await req.db.query(
      'UPDATE University SET discord_announcements_channel_id = $1 WHERE uni_id = $2',
      [result.channelId, uni_id]
    );
    logger.info('discord.setup.create_announcements', ctx(req, { event: 'discord.setup.create_announcements', uniId: uni_id, channelId: result.channelId }));
    res.json({ success: true, channelId: result.channelId, channelName: result.channelName });
  } catch (error) {
    logger.error('discord.setup.create_announcements_failed', ctx(req, { event: 'discord.setup.create_announcements_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: error.message || 'Failed to create announcements channel' });
  }
});

/**
 * POST /trials/:trial_session_id/create-staging
 * Create a new Staging voice channel inside the trial's Discord category.
 * Only allowed when no staging channel is already linked to this trial session.
 */
router.post('/trials/:trial_session_id/create-staging', requireCommitteeMember, async (req, res) => {
  const { uni_id, trial_session_id } = req.params;

  try {
    const trialResult = await req.db.query(
      `SELECT ts.trial_session_id, ts.uni_id, ts.status,
              ts.discord_category_id, ts.discord_staging_voice_id,
              u.discord_default_category_id, u.discord_staging_voice_id AS uni_staging_voice_id
       FROM TrialSession ts
       JOIN University u ON u.uni_id = ts.uni_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];
    if (trial.status !== 'in_progress') {
      return res.status(400).json({ error: 'Trial is not in progress' });
    }

    // Block if a staging channel is already linked (trial-level or university-level)
    const existingStagingId = trial.discord_staging_voice_id || trial.uni_staging_voice_id;
    if (existingStagingId) {
      return res.status(409).json({ error: 'A staging channel is already linked to this trial' });
    }

    const discordTrialBot = req.app.locals.discordTrialBot;
    if (!discordTrialBot) {
      return res.status(503).json({ error: 'Discord bot is not configured' });
    }

    const result = await discordTrialBot.createStagingChannel({
      trialSessionId: parseInt(trial_session_id),
      uniId: parseInt(uni_id),
    });

    // Save the new staging voice ID on the trial session
    await req.db.query(
      `UPDATE TrialSession SET discord_staging_voice_id = $1 WHERE trial_session_id = $2`,
      [result.stagingVoiceId, trial_session_id]
    );

    logger.info('discord.trial.create_staging', ctx(req, {
      event: 'discord.trial.create_staging',
      uniId: uni_id,
      sessionId: trial_session_id,
      stagingVoiceId: result.stagingVoiceId,
    }));

    res.json({ success: true, stagingVoiceId: result.stagingVoiceId, channelName: result.channelName });
  } catch (error) {
    logger.error('discord.trial.create_staging_failed', ctx(req, {
      event: 'discord.trial.create_staging_failed',
      uniId: uni_id,
      sessionId: trial_session_id,
      error: error.message,
    }));
    res.status(500).json({ error: error.message || 'Failed to create staging channel' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// Game Discord Servers
// ═══════════════════════════════════════════════════════════════════════════

/**
 * GET /game-servers
 * List all game-specific Discord servers linked to this university.
 */
router.get('/game-servers', requireCommitteeMember, async (req, res) => {
  const { uni_id } = req.params;
  try {
    const result = await req.db.query(
      `SELECT ugs.id, ugs.game_id, ugs.guild_id, ugs.guild_name, ugs.guild_icon,
              ugs.linked_at, g.game_name
       FROM uni_game_discord_server ugs
       JOIN game g ON g.game_id = ugs.game_id
       WHERE ugs.uni_id = $1
       ORDER BY g.game_name`,
      [uni_id]
    );
    const botClient = req.app.locals.discordBot?.client;
    const servers = result.rows.map(gs => {
      const gsGuild = botClient?.guilds?.cache?.get(gs.guild_id);
      return {
        id: gs.id,
        game_id: gs.game_id,
        game_name: gs.game_name,
        guild_id: gs.guild_id,
        guild_name: gsGuild?.name || gs.guild_name || null,
        guild_icon: gsGuild?.iconURL({ size: 64 }) || gs.guild_icon || null,
        linked_at: gs.linked_at,
        bot_present: !!gsGuild,
      };
    });
    res.json({ servers });
  } catch (error) {
    logger.error('discord.game_servers.fetch_failed', ctx(req, { event: 'discord.game_servers.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch game Discord servers' });
  }
});

/**
 * POST /game-servers
 * Link a game-specific Discord server.  Body: { game_id, guild_id }
 */
router.post('/game-servers', requireCommitteeMember, requirePresidentOrAdmin, async (req, res) => {
  const { uni_id } = req.params;
  const { game_id, guild_id } = req.body;

  if (!game_id || !guild_id) {
    return res.status(400).json({ error: 'game_id and guild_id are required' });
  }
  if (typeof guild_id !== 'string' || !/^\d+$/.test(guild_id)) {
    return res.status(400).json({ error: 'Invalid guild_id' });
  }

  try {
    // Validate game exists
    const gameCheck = await req.db.query('SELECT game_id, game_name FROM game WHERE game_id = $1', [game_id]);
    if (!gameCheck.rows.length) {
      return res.status(404).json({ error: 'Game not found' });
    }

    // Check bot is in guild
    const botClient = req.app.locals.discordBot?.client;
    const botInGuild = botClient?.guilds?.cache?.has(guild_id);
    if (!botInGuild) {
      const clientId = process.env.DISCORD_CLIENT_ID;
      const inviteUrl = `https://discord.com/api/oauth2/authorize?client_id=${clientId}&permissions=19922944&scope=bot&guild_id=${guild_id}`;
      return res.status(400).json({ error: 'bot_not_in_guild', message: 'The bot is not in that server. Add it first.', inviteUrl });
    }

    // Verify user has MANAGE_GUILD in that server
    const token = await getValidDiscordToken(req.db, req.session.userId);
    const guilds = await getUserGuilds(token);
    const userGuild = guilds.find(g => g.id === guild_id);
    if (!userGuild) return res.status(400).json({ error: 'You are not a member of that server' });
    const MANAGE_GUILD = BigInt(0x20);
    const ADMINISTRATOR = BigInt(0x8);
    const perms = BigInt(userGuild.permissions || '0');
    if (!userGuild.owner && (perms & MANAGE_GUILD) === 0n && (perms & ADMINISTRATOR) === 0n) {
      return res.status(403).json({ error: 'You need Manage Server permission in that Discord server' });
    }

    const guild = botClient.guilds.cache.get(guild_id);
    await req.db.query(
      `INSERT INTO uni_game_discord_server (uni_id, game_id, guild_id, guild_name, guild_icon, linked_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (uni_id, game_id) DO UPDATE
         SET guild_id = EXCLUDED.guild_id,
             guild_name = EXCLUDED.guild_name,
             guild_icon = EXCLUDED.guild_icon,
             linked_at = NOW(),
             linked_by = EXCLUDED.linked_by`,
      [uni_id, game_id, guild_id, guild.name, guild.iconURL({ size: 64 }), req.session.userId]
    );

    logger.info('discord.game_server.linked', ctx(req, { event: 'discord.game_server.linked', uniId: uni_id, gameId: game_id, guildId: guild_id, guildName: guild.name }));
    res.json({
      success: true,
      server: {
        game_id: parseInt(game_id),
        game_name: gameCheck.rows[0].game_name,
        guild_id,
        guild_name: guild.name,
        guild_icon: guild.iconURL({ size: 64 }),
      },
    });
  } catch (error) {
    logger.error('discord.game_server.link_failed', ctx(req, { event: 'discord.game_server.link_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: error.message || 'Failed to link game Discord server' });
  }
});

/**
 * DELETE /game-servers/:game_id
 * Unlink a game-specific Discord server.
 */
router.delete('/game-servers/:game_id', requireCommitteeMember, requirePresidentOrAdmin, async (req, res) => {
  const { uni_id, game_id } = req.params;
  try {
    await req.db.query(
      'DELETE FROM uni_game_discord_server WHERE uni_id = $1 AND game_id = $2',
      [uni_id, game_id]
    );
    logger.warn('discord.game_server.unlinked', ctx(req, { event: 'discord.game_server.unlinked', uniId: uni_id, gameId: game_id }));
    res.json({ success: true });
  } catch (error) {
    logger.error('discord.game_server.unlink_failed', ctx(req, { event: 'discord.game_server.unlink_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to unlink game Discord server' });
  }
});

/**
 * GET /game-servers/:game_id/channels
 * Fetch text + voice channels from a specific game Discord server.
 */
router.get('/game-servers/:game_id/channels', requireCommitteeMember, async (req, res) => {
  const { uni_id, game_id } = req.params;
  try {
    const result = await req.db.query(
      `SELECT ugs.guild_id, g.game_name
       FROM uni_game_discord_server ugs
       JOIN game g ON g.game_id = ugs.game_id
       WHERE ugs.uni_id = $1 AND ugs.game_id = $2`,
      [uni_id, game_id]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: 'No game Discord server linked for this game' });
    }
    const { guild_id, game_name } = result.rows[0];
    const botClient = req.app.locals.discordBot?.client;
    const guild = botClient?.guilds?.cache?.get(guild_id);
    if (!guild) return res.status(400).json({ error: 'Bot cannot access this game Discord server' });

    await guild.channels.fetch().catch(() => null);
    const extracted = extractGuildChannels(guild, { guild_type: 'game', game_id: parseInt(game_id), game_name });

    res.json({
      guild_id,
      guild_name: guild.name,
      game_id: parseInt(game_id),
      game_name,
      ...extracted,
    });
  } catch (error) {
    logger.error('discord.game_server.channels_failed', ctx(req, { event: 'discord.game_server.channels_failed', uniId: uni_id, gameId: game_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch game server channels' });
  }
});

/**
 * GET /game-servers/:game_id/roles
 * Fetch roles from a specific game Discord server.
 */
router.get('/game-servers/:game_id/roles', requireCommitteeMember, async (req, res) => {
  const { uni_id, game_id } = req.params;
  try {
    const result = await req.db.query(
      `SELECT guild_id FROM uni_game_discord_server WHERE uni_id = $1 AND game_id = $2`,
      [uni_id, game_id]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: 'No game Discord server linked for this game' });
    }
    const { guild_id } = result.rows[0];
    const botClient = req.app.locals.discordBot?.client;
    const guild = botClient?.guilds?.cache?.get(guild_id);
    if (!guild) return res.status(400).json({ error: 'Bot cannot access this game Discord server' });

    await guild.roles.fetch().catch(() => null);
    const roles = [];
    for (const [, role] of guild.roles.cache) {
      if (role.name === '@everyone') continue;
      if (role.managed) continue;
      roles.push({ id: role.id, name: role.name, color: role.hexColor, position: role.position });
    }
    roles.sort((a, b) => b.position - a.position);
    res.json({ roles, guild_id, guild_name: guild.name });
  } catch (error) {
    logger.error('discord.game_server.roles_failed', ctx(req, { event: 'discord.game_server.roles_failed', uniId: uni_id, gameId: game_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch game server roles' });
  }
});

export default router;
