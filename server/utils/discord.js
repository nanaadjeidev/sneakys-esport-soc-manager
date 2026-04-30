import axios from 'axios';
import logger from './logger.js';

const DISCORD_API_BASE = 'https://discord.com/api/v10';
const DISCORD_TOKEN_URL = `${DISCORD_API_BASE}/oauth2/token`;

/**
 * Refresh a Discord OAuth token using the refresh token
 * @param {string} refreshToken - The Discord refresh token
 * @returns {Promise<Object>} - New token data (access_token, refresh_token, expires_in)
 */
export async function refreshDiscordToken(refreshToken) {
  try {
    const response = await axios.post(
      DISCORD_TOKEN_URL,
      new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID,
        client_secret: process.env.DISCORD_CLIENT_SECRET,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );

    return response.data;
  } catch (error) {
    const discordError = error.response?.data?.error;
    logger.error('discord.token.refresh_failed', { event: 'discord.token.refresh_failed', discordError: error.response?.data?.error, error: error.message });
    // invalid_grant = refresh token expired/revoked; signal callers to clear stored tokens
    if (discordError === 'invalid_grant') {
      const err = new Error('Discord token revoked - user must reconnect');
      err.code = 'DISCORD_TOKEN_REVOKED';
      throw err;
    }
    throw new Error('Failed to refresh Discord token');
  }
}

/**
 * Get a valid Discord access token for a user, refreshing if necessary
 * @param {Object} db - Database connection pool
 * @param {number} userId - User ID
 * @returns {Promise<string>} - Valid access token
 */
export async function getValidDiscordToken(db, userId) {
  // Get user's token info from database
  const result = await db.query(
    `SELECT discord_access_token, discord_refresh_token, discord_token_expires_at
     FROM "User" WHERE user_id = $1`,
    [userId]
  );

  if (result.rows.length === 0) {
    throw new Error('User not found');
  }

  const user = result.rows[0];

  if (!user.discord_access_token || !user.discord_refresh_token) {
    throw new Error('User has not connected Discord account');
  }

  // Check if token is expired or about to expire (within 5 minutes)
  const now = new Date();
  const expiresAt = new Date(user.discord_token_expires_at);
  const fiveMinutesFromNow = new Date(now.getTime() + 5 * 60 * 1000);

  if (expiresAt <= fiveMinutesFromNow) {
    // Token is expired or about to expire, refresh it
    logger.info('discord.token.refreshing', { event: 'discord.token.refreshing', userId });

    let tokenData;
    try {
      tokenData = await refreshDiscordToken(user.discord_refresh_token);
    } catch (err) {
      if (err.code === 'DISCORD_TOKEN_REVOKED') {
        // Clear stale tokens so the user is prompted to reconnect
        await db.query(
          `UPDATE "User"
           SET discord_access_token = NULL, discord_refresh_token = NULL, discord_token_expires_at = NULL
           WHERE user_id = $1`,
          [userId]
        );
      }
      throw err;
    }
    const newExpiresAt = new Date(Date.now() + tokenData.expires_in * 1000);

    // Update database with new tokens
    await db.query(
      `UPDATE "User"
       SET discord_access_token = $1,
           discord_refresh_token = $2,
           discord_token_expires_at = $3
       WHERE user_id = $4`,
      [tokenData.access_token, tokenData.refresh_token, newExpiresAt, userId]
    );

    return tokenData.access_token;
  }

  // Token is still valid
  return user.discord_access_token;
}

/**
 * Fetch user's Discord guilds (servers)
 * @param {string} accessToken - Valid Discord access token
 * @returns {Promise<Array>} - Array of guild objects
 */
export async function getUserGuilds(accessToken) {
  try {
    const allGuilds = [];
    let after = null;

    while (true) {
      const params = { limit: 200 };
      if (after) params.after = after;

      const response = await axios.get(`${DISCORD_API_BASE}/users/@me/guilds`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        params,
      });

      const page = response.data;
      allGuilds.push(...page);

      if (page.length < 200) break;
      after = page[page.length - 1].id;
    }

    return allGuilds;
  } catch (error) {
    logger.error('discord.guilds.fetch_failed', { event: 'discord.guilds.fetch_failed', error: error.message });
    throw new Error('Failed to fetch Discord guilds');
  }
}

/**
 * Fetch user's Discord profile information
 * @param {string} accessToken - Valid Discord access token
 * @returns {Promise<Object>} - User profile data
 */
export async function getUserProfile(accessToken) {
  try {
    const response = await axios.get(`${DISCORD_API_BASE}/users/@me`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    return response.data;
  } catch (error) {
    logger.error('discord.profile.fetch_failed', { event: 'discord.profile.fetch_failed', error: error.message });
    throw new Error('Failed to fetch Discord profile');
  }
}
