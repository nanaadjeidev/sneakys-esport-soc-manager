/**
 * Public Stats Route
 * GET /api/stats - returns platform-wide counts, cached for 15 minutes
 */

import express from 'express';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';

const router = express.Router();

// In-memory cache: { data, expiresAt }
let cache = null;
const TTL_MS = 15 * 60 * 1000; // 15 minutes

const OWNER_DISCORD_ID = process.env.OWNER_DISCORD_ID || null;
const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN || null;

/**
 * Fetch the platform owner's current Discord display name via bot token.
 * Returns null if not configured or the API call fails.
 */
const OWNER_DISCORD_USERNAME_FALLBACK = 'sneakyonnightmode';

/**
 * Fetch the platform owner's current Discord display name via bot token.
 * Falls back to the hardcoded username if the API call fails or is not configured.
 */
async function fetchOwnerDiscordUsername() {
  if (!OWNER_DISCORD_ID || !BOT_TOKEN) return OWNER_DISCORD_USERNAME_FALLBACK;
  try {
    const res = await fetch(`https://discord.com/api/v10/users/${OWNER_DISCORD_ID}`, {
      headers: { Authorization: `Bot ${BOT_TOKEN}` },
    });
    if (!res.ok) return OWNER_DISCORD_USERNAME_FALLBACK;
    const data = await res.json();
    return data.global_name || data.username || OWNER_DISCORD_USERNAME_FALLBACK;
  } catch {
    return OWNER_DISCORD_USERNAME_FALLBACK;
  }
}

/**
 * GET /api/stats
 * Public endpoint - no auth required
 */
router.get('/', async (req, res) => {
  // Serve from cache if still valid
  if (cache && Date.now() < cache.expiresAt) {
    return res.json(cache.data);
  }

  try {
    const db = req.db;

    const [
      usersRes,
      unisRes,
      teamsRes,
      trialsRes,
      matchesRes,
      inviteRes,
      ownerDiscordUsername,
    ] = await Promise.all([
      db.query('SELECT COUNT(*) FROM "User" WHERE is_deleted = FALSE'),
      db.query('SELECT COUNT(*) FROM University WHERE is_hidden = FALSE'),
      db.query('SELECT COUNT(*) FROM Team t JOIN University u ON u.uni_id = t.uni_id WHERE u.is_hidden = FALSE'),
      db.query("SELECT COUNT(*) FROM TrialSession ts JOIN University u ON u.uni_id = ts.uni_id WHERE ts.status = 'closed' AND u.is_hidden = FALSE"),
      // EXPLAIN ANALYZE:
      //   Index scan on scrim_match via idx_scrim_match_status (status = 'completed')
      //   Index scan on scrim_match via idx_scrim_match_challenger_team_id / challenged_team_id
      //   Hash joins on Team and University tables
      db.query("SELECT COUNT(*) FROM scrim_match sm JOIN Team tc ON tc.team_id = sm.challenger_team_id JOIN University uc ON uc.uni_id = tc.uni_id JOIN Team td ON td.team_id = sm.challenged_team_id JOIN University ud ON ud.uni_id = td.uni_id WHERE sm.status = 'completed' AND uc.is_hidden = FALSE AND ud.is_hidden = FALSE"),
      db.query("SELECT value FROM platform_config WHERE key = 'support_server_invite'"),
      fetchOwnerDiscordUsername(),
    ]);

    const data = {
      total_users:             parseInt(usersRes.rows[0].count),
      total_universities:      parseInt(unisRes.rows[0].count),
      total_teams:             parseInt(teamsRes.rows[0].count),
      total_trials_run:        parseInt(trialsRes.rows[0].count),
      total_matches_played:    parseInt(matchesRes.rows[0].count),
      support_server_invite:   inviteRes.rows[0]?.value || null,
      owner_discord_id:        OWNER_DISCORD_ID,
      owner_discord_username:  ownerDiscordUsername,
    };

    cache = { data, expiresAt: Date.now() + TTL_MS };
    res.json(data);
  } catch (error) {
    logger.error('stats.fetch_failed', ctx(req, { event: 'stats.fetch_failed', error: error.message }));
    // If cache has stale data, return it rather than erroring
    if (cache) return res.json(cache.data);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

export default router;
