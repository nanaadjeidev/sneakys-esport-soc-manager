/**
 * Discord DM notification utility.
 *
 * Sends a Direct Message to a user via the Discord bot.
 * If the DM cannot be delivered (user has DMs disabled or bot can't reach them),
 * an in-app notification is created explaining the failure.
 *
 * Discord error 50007 = "Cannot send messages to this user" (DMs disabled).
 */

import logger from './logger.js';

/**
 * Send a Discord DM to a platform user.
 *
 * @param {object} pool        - pg Pool
 * @param {object} botClient   - discord.js Client (may be null/undefined)
 * @param {number} userId      - platform user_id
 * @param {{ title: string, body: string, url?: string }} payload
 * @param {string|null} notifType - notification_type key to check discord_preferences
 */
export async function sendDiscordDMToUser(pool, botClient, userId, payload, notifType = null) {
  if (!botClient) return;

  // Check user's Discord DM preference for this notification type
  if (notifType) {
    try {
      const prefRes = await pool.query(
        `SELECT discord_preferences->$1 AS pref FROM "User" WHERE user_id = $2`,
        [notifType, userId]
      );
      // null = not set (default enabled); false = explicitly disabled
      if (prefRes.rows[0]?.pref === false) return;
    } catch {
      // If preference check fails, proceed with sending
    }
  }

  // Fetch the user's discord_id
  let discordId;
  try {
    const userRes = await pool.query(
      `SELECT discord_id FROM "User" WHERE user_id = $1`,
      [userId]
    );
    discordId = userRes.rows[0]?.discord_id;
  } catch (err) {
    logger.warn('discord_dm.fetch_user_failed', { event: 'discord_dm.fetch_user_failed', userId, error: err.message });
    return;
  }

  if (!discordId) return;

  // Build message content
  const content = [
    `**${payload.title}**`,
    payload.body,
    payload.url ? `[View on the platform →](<${payload.url}>)` : null,
  ].filter(Boolean).join('\n');

  try {
    const discordUser = await botClient.users.fetch(discordId).catch(() => null);
    if (!discordUser) return;
    await discordUser.send({ content });
  } catch (err) {
    // DM failed — create an in-app notification explaining why
    const isDmsDisabled = err.code === 50007;
    const reason = isDmsDisabled
      ? 'You may have DMs from server members disabled in your Discord privacy settings.'
      : 'Discord could not deliver the message.';

    logger.warn('discord_dm.send_failed', {
      event: 'discord_dm.send_failed',
      userId,
      discordId,
      errorCode: err.code,
      notifType,
    });

    try {
      await pool.query(
        `INSERT INTO notification (user_id, notification_type, title, body, link_url)
         VALUES ($1, 'discord_dm_failed', $2, $3, $4)`,
        [
          userId,
          'Discord DM not delivered',
          `We tried to send you a Discord DM about "${payload.title}" but couldn't. ${reason}${isDmsDisabled ? ' You can update this in Discord \u2192 User Settings \u2192 Privacy & Safety.' : ''}`,
          payload.url || null,
        ]
      );
    } catch {
      // Silently ignore notification insert failure
    }
  }
}
