/**
 * Discord Integration Routes
 *
 * Mounted at /api/committee/:uni_id/discord
 */

import express from 'express';
import { getValidDiscordToken, getUserGuilds } from '../utils/discord.js';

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
         AND LOWER(cr.role_name) = 'president'
     ) as is_president`,
    [req.session.userId, uni_id]
  );
  if (!result.rows[0].is_president) {
    return res.status(403).json({ error: 'President only' });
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
      `SELECT discord_guild_id, discord_default_category_id,
              discord_staging_voice_id, discord_announcements_channel_id,
              discord_linked_at
       FROM University WHERE uni_id = $1`,
      [uni_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'University not found' });
    }

    const uni = result.rows[0];
    let guildInfo = null;

    if (uni.discord_guild_id) {
      const botClient = req.app.locals.discordBot?.client;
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

    res.json({
      linked: !!uni.discord_guild_id,
      guild: guildInfo,
      defaults: {
        categoryId: uni.discord_default_category_id,
        stagingVoiceId: uni.discord_staging_voice_id,
        announcementsId: uni.discord_announcements_channel_id,
      },
      linkedAt: uni.discord_linked_at,
    });
  } catch (error) {
    console.error('Error fetching discord status:', error);
    res.status(500).json({ error: 'Failed to fetch discord status' });
  }
});

/**
 * POST /link
 * Link a Discord guild to the university
 */
router.post('/link', requireCommitteeMember, async (req, res) => {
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
      const inviteUrl = `https://discord.com/api/oauth2/authorize?client_id=${clientId}&permissions=19922944&scope=bot`;
      return res.status(400).json({
        error: 'bot_not_in_guild',
        message: 'The bot is not in that server. Add it first.',
        inviteUrl,
      });
    }

    // Bot is present — now verify user has MANAGE_GUILD permission via Discord API
    const token = await getValidDiscordToken(req.db, req.session.userId);
    const guilds = await getUserGuilds(token);

    const userGuild = guilds.find(g => g.id === guild_id);
    if (!userGuild) {
      return res.status(400).json({ error: 'You are not a member of that server' });
    }

    const permissions = parseInt(userGuild.permissions);
    const MANAGE_GUILD = 0x20;
    if ((permissions & MANAGE_GUILD) === 0) {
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
    res.json({
      success: true,
      guild: {
        id: guild.id,
        name: guild.name,
        icon: guild.iconURL({ size: 64 }),
      },
    });
  } catch (error) {
    console.error('Error linking discord:', error);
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
    res.json({ success: true });
  } catch (error) {
    console.error('Error unlinking discord:', error);
    res.status(500).json({ error: 'Failed to unlink Discord server' });
  }
});

/**
 * GET /channels
 * Fetch categories, voice, and text channels from linked guild
 */
router.get('/channels', requireCommitteeMember, async (req, res) => {
  const { uni_id } = req.params;
  try {
    const result = await req.db.query(
      'SELECT discord_guild_id FROM University WHERE uni_id = $1',
      [uni_id]
    );

    if (result.rows.length === 0 || !result.rows[0].discord_guild_id) {
      return res.status(400).json({ error: 'No Discord server linked' });
    }

    const guildId = result.rows[0].discord_guild_id;
    const botClient = req.app.locals.discordBot?.client;
    const guild = botClient?.guilds?.cache?.get(guildId);

    if (!guild) {
      return res.status(400).json({ error: 'Bot cannot access this Discord server' });
    }

    // Refresh channel cache
    await guild.channels.fetch().catch(() => null);

    const categories = [];
    const voiceChannels = [];
    const textChannels = [];

    for (const [, channel] of guild.channels.cache) {
      // ChannelType values: 0=text, 2=voice, 4=category
      if (channel.type === 4) {
        categories.push({ id: channel.id, name: channel.name });
      } else if (channel.type === 2) {
        voiceChannels.push({ id: channel.id, name: channel.name, parentId: channel.parentId });
      } else if (channel.type === 0) {
        textChannels.push({ id: channel.id, name: channel.name, parentId: channel.parentId });
      }
    }

    // Sort by name
    const byName = (a, b) => a.name.localeCompare(b.name);
    categories.sort(byName);
    voiceChannels.sort(byName);
    textChannels.sort(byName);

    // Find category IDs already used by active trials
    const usedResult = await req.db.query(
      `SELECT discord_category_id FROM TrialSession
       WHERE uni_id = $1 AND status NOT IN ('closed') AND discord_category_id IS NOT NULL`,
      [uni_id]
    );
    const usedCategoryIds = usedResult.rows.map(r => r.discord_category_id);

    res.json({ categories, voiceChannels, textChannels, usedCategoryIds });
  } catch (error) {
    console.error('Error fetching channels:', error);
    res.status(500).json({ error: 'Failed to fetch Discord channels' });
  }
});

/**
 * PUT /defaults
 * Save default category/staging/announcements channel IDs
 */
router.put('/defaults', requireCommitteeMember, async (req, res) => {
  const { uni_id } = req.params;
  const { categoryId, stagingVoiceId, announcementsId } = req.body;

  try {
    await req.db.query(
      `UPDATE University
       SET discord_default_category_id = $1,
           discord_staging_voice_id = $2,
           discord_announcements_channel_id = $3
       WHERE uni_id = $4`,
      [categoryId || null, stagingVoiceId || null, announcementsId || null, uni_id]
    );
    res.json({ success: true });
  } catch (error) {
    console.error('Error saving defaults:', error);
    res.status(500).json({ error: 'Failed to save defaults' });
  }
});

/**
 * GET /bot-invite-url
 * Return OAuth2 bot invite URL
 */
router.get('/bot-invite-url', requireCommitteeMember, async (req, res) => {
  const clientId = process.env.DISCORD_CLIENT_ID;
  if (!clientId) {
    return res.status(500).json({ error: 'Bot client ID not configured' });
  }
  const inviteUrl = `https://discord.com/api/oauth2/authorize?client_id=${clientId}&permissions=19922944&scope=bot`;
  res.json({ inviteUrl });
});

export default router;
