/**
 * Audit Log Utility
 * Functions for logging committee administrative actions
 */

import logger from './logger.js';

/**
 * Log a committee action
 * @param {object} db - Database connection
 * @param {number} uniId - University ID
 * @param {number} userId - User who performed the action
 * @param {string} actionType - Type of action (e.g., 'add_member', 'remove_member')
 * @param {string} targetType - Type of target (e.g., 'user', 'role', 'team')
 * @param {number} targetId - ID of the affected entity
 * @param {object} details - Additional context as JSON object
 * @returns {Promise<void>}
 */
export async function logCommitteeAction(db, uniId, userId, actionType, targetType = null, targetId = null, details = {}) {
  try {
    await db.query(
      `INSERT INTO committeeauditlog (uni_id, user_id, action_type, target_type, target_id, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [uniId, userId, actionType, targetType, targetId, JSON.stringify(details)]
    );
  } catch (error) {
    logger.error('auditlog.write_failed', { event: 'auditlog.write_failed', uniId, userId, actionType, targetType, targetId, error: error.message });
    // Don't throw - we don't want audit log failures to break the actual action
  }
}

/**
 * Action type constants
 */
export const ACTION_TYPES = {
  // Member management
  ADD_MEMBER: 'add_member',
  REMOVE_MEMBER: 'remove_member',

  // Role management
  CREATE_ROLE: 'create_role',
  DELETE_ROLE: 'delete_role',
  ASSIGN_ROLE: 'assign_role',
  REMOVE_ROLE_ASSIGNMENT: 'remove_role_assignment',

  // Permission management
  ADD_PERMISSION: 'add_permission',
  REMOVE_PERMISSION: 'remove_permission',

  // Team management
  CREATE_TEAM: 'create_team',
  UPDATE_TEAM: 'update_team',
  DELETE_TEAM: 'delete_team',
  ADD_PLAYER: 'add_player',
  REMOVE_PLAYER: 'remove_player',
  SET_CAPTAIN: 'set_captain',
  UPDATE_PLAYER_ROLE: 'update_player_role',

  // Task management
  CREATE_TASK: 'create_task',
  UPDATE_TASK: 'update_task',
  DELETE_TASK: 'delete_task',
  ASSIGN_TASK: 'assign_task',

  // Trials management
  CREATE_TRIAL: 'create_trial',
  START_TRIAL: 'start_trial',
  CLOSE_TRIAL: 'close_trial',
  DELETE_TRIAL: 'delete_trial',
  EVALUATE_SIGNUP: 'evaluate_signup',
  UPDATE_SIGNUP_STATUS: 'update_signup_status',
  DELETE_SIGNUP: 'delete_signup',
  ADD_SIGNUP: 'add_signup',
  ADD_SIGNUP_COMMENT: 'add_signup_comment',
  SAVE_TRIAL_TEAMS: 'save_trial_teams',

  // Public page management
  UPDATE_PAGE_CONFIG: 'update_page_config',
  UPDATE_PAGE_SECTIONS: 'update_page_sections',
  CREATE_ACHIEVEMENT: 'create_achievement',
  UPDATE_ACHIEVEMENT: 'update_achievement',
  DELETE_ACHIEVEMENT: 'delete_achievement',
  CREATE_EVENT: 'create_event',
  UPDATE_EVENT: 'update_event',
  DELETE_EVENT: 'delete_event',
  CREATE_ARTICLE: 'create_article',
  UPDATE_ARTICLE: 'update_article',
  DELETE_ARTICLE: 'delete_article',
  PUBLISH_ARTICLE: 'publish_article',

  // President management
  PRESIDENT_HANDOVER: 'president_handover',

  // Events
  RSVP_EVENT: 'rsvp_event',
  SEND_EVENT_BLAST: 'send_event_blast',
};

// ─── Discord audit log ────────────────────────────────────────────────────────

const DISCORD_COLORS = {
  welfare:  0xe879f9, // fuchsia
  trial:    0x6366f1, // indigo
  team:     0x10b981, // emerald
  task:     0xf59e0b, // amber
  discord:  0x5865f2, // blurple
};

/**
 * Post a structured embed to the university's configured Discord audit log channel.
 * Fire-and-forget - never throws.
 *
 * @param {Object} pool      pg Pool
 * @param {Object} botClient discord.js Client (may be null)
 * @param {number} uniId
 * @param {Object} embed     Discord embed fields (color, title, description, fields)
 */
export async function sendDiscordAuditLog(pool, botClient, uniId, embed) {
  if (!botClient) return;
  try {
    const res = await pool.query(
      `SELECT audit_log_channel_id, discord_guild_id, committee_guild_id
       FROM University WHERE uni_id = $1`,
      [uniId]
    );
    const uni = res.rows[0];
    if (!uni?.audit_log_channel_id) return;

    // Prefer committee guild for privacy; fall back to main guild
    const guildId = uni.committee_guild_id || uni.discord_guild_id;
    if (!guildId) return;

    const guild = botClient.guilds.cache.get(guildId);
    if (!guild) return;

    const channel = await guild.channels.fetch(uni.audit_log_channel_id).catch(() => null);
    if (!channel?.isTextBased()) return;

    await channel.send({
      embeds: [{
        ...embed,
        timestamp: new Date().toISOString(),
        footer: { text: 'EsportsUniHub' },
      }],
    });
  } catch (err) {
    logger.error('discord.audit_log.send_failed', { event: 'discord.audit_log.send_failed', error: err.message });
  }
}

/** Helper: build a welfare-flavoured embed */
export function welfareAuditEmbed(action, { ref, subject, actorName, detail } = {}) {
  return {
    color: DISCORD_COLORS.welfare,
    title: `Welfare \u2014 ${action}`,
    description: ref ? `**${ref}** \u2014 ${subject || ''}` : (subject || ''),
    fields: [
      actorName ? { name: 'By', value: actorName, inline: true } : null,
      detail    ? { name: 'Detail', value: String(detail).slice(0, 1024), inline: false } : null,
    ].filter(Boolean),
  };
}

/** Helper: build a trial-flavoured embed */
export function trialAuditEmbed(action, { trialName, gameName, actorName, detail } = {}) {
  return {
    color: DISCORD_COLORS.trial,
    title: `Trial \u2014 ${action}`,
    description: trialName ? `**${trialName}**${gameName ? ` (${gameName})` : ''}` : '',
    fields: [
      actorName ? { name: 'By', value: actorName, inline: true } : null,
      detail    ? { name: 'Detail', value: String(detail).slice(0, 1024), inline: false } : null,
    ].filter(Boolean),
  };
}

/** Helper: build a team-flavoured embed */
export function teamAuditEmbed(action, { teamName, memberName, actorName, detail } = {}) {
  return {
    color: DISCORD_COLORS.team,
    title: `Team \u2014 ${action}`,
    description: teamName ? `**${teamName}**` : '',
    fields: [
      memberName ? { name: 'Member', value: memberName, inline: true } : null,
      actorName  ? { name: 'By', value: actorName, inline: true } : null,
      detail     ? { name: 'Detail', value: String(detail).slice(0, 1024), inline: false } : null,
    ].filter(Boolean),
  };
}

/** Helper: build a task-flavoured embed */
export function taskAuditEmbed(action, { taskTitle, actorName, priority, assignee } = {}) {
  return {
    color: DISCORD_COLORS.task,
    title: `Task \u2014 ${action}`,
    description: taskTitle ? `**${taskTitle}**` : '',
    fields: [
      priority  ? { name: 'Priority', value: priority, inline: true } : null,
      assignee  ? { name: 'Assigned to', value: assignee, inline: true } : null,
      actorName ? { name: 'By', value: actorName, inline: true } : null,
    ].filter(Boolean),
  };
}

/** Helper: build a discord-settings-flavoured embed */
export function discordAuditEmbed(action, { detail, actorName } = {}) {
  return {
    color: DISCORD_COLORS.discord,
    title: `Discord \u2014 ${action}`,
    description: detail || '',
    fields: [
      actorName ? { name: 'By', value: actorName, inline: true } : null,
    ].filter(Boolean),
  };
}

/**
 * Post a rich embed to the recipient university's configured mail notification channel
 * when a new society mail arrives.
 * Fire-and-forget - never throws.
 *
 * @param {Object} pool         pg Pool
 * @param {Object} botClient    discord.js Client (may be null)
 * @param {number} toUniId      Recipient university ID
 * @param {Object} opts
 * @param {number} opts.fromUniId
 * @param {string} opts.fromUniName
 * @param {string|null} opts.fromSocietyName
 * @param {string|null} opts.fromLogoUrl
 * @param {string} opts.subject
 * @param {string} opts.body
 */
export async function sendMailDiscordNotification(pool, botClient, toUniId, { fromUniId, fromUniName, fromSocietyName, fromLogoUrl, subject, body }) {
  if (!botClient) return;
  try {
    const [res, blockRes] = await Promise.all([
      pool.query(
        `SELECT mail_notification_channel_id, discord_guild_id, committee_guild_id
         FROM University WHERE uni_id = $1`,
        [toUniId]
      ),
      fromUniId != null
        ? pool.query(
            `SELECT 1 FROM society_mail_blocks
             WHERE blocker_uni_id = $1 AND blocked_uni_id = $2 AND block_notifications = TRUE`,
            [toUniId, fromUniId]
          )
        : Promise.resolve({ rowCount: 0 }),
    ]);
    if (blockRes.rowCount) return; // notifications suppressed by recipient
    const uni = res.rows[0];
    if (!uni?.mail_notification_channel_id) return;

    // Prefer committee guild for privacy; fall back to main guild
    const guildId = uni.committee_guild_id || uni.discord_guild_id;
    if (!guildId) return;

    const guild = botClient.guilds.cache.get(guildId);
    if (!guild) return;

    const channel = await guild.channels.fetch(uni.mail_notification_channel_id).catch(() => null);
    if (!channel?.isTextBased()) return;

    const truncatedBody = body.length > 1000 ? `${body.slice(0, 1000)}…` : body;
    const senderLabel = fromSocietyName || fromUniName;

    await channel.send({
      embeds: [{
        color: 0x6366f1,
        title: subject.slice(0, 256),
        description: truncatedBody,
        fields: [
          { name: 'From', value: fromUniName, inline: true },
        ],
        footer: {
          text: `From ${senderLabel}`,
          ...(fromLogoUrl ? { icon_url: fromLogoUrl } : {}),
        },
        timestamp: new Date().toISOString(),
      }],
    });
  } catch (err) {
    logger.error('discord.mail_notification.send_failed', { event: 'discord.mail_notification.send_failed', error: err.message });
  }
}

/**
 * Target type constants
 */
export const TARGET_TYPES = {
  USER: 'user',
  ROLE: 'role',
  PERMISSION: 'permission',
  TEAM: 'team',
  TASK: 'task',
  TRIAL: 'trial',
  SIGNUP: 'signup',
  PAGE_CONFIG: 'page_config',
  PAGE_SECTION: 'page_section',
  ACHIEVEMENT: 'achievement',
  EVENT: 'event',
  ARTICLE: 'article',
};
