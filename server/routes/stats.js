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
    ] = await Promise.all([
      db.query('SELECT COUNT(*) FROM "User" WHERE is_deleted = FALSE'),
      db.query('SELECT COUNT(*) FROM University'),
      db.query('SELECT COUNT(*) FROM Team'),
      db.query("SELECT COUNT(*) FROM TrialSession WHERE status = 'closed'"),
      db.query("SELECT COUNT(*) FROM scrim_match WHERE status = 'completed'"),
      db.query("SELECT value FROM platform_config WHERE key = 'support_server_invite'"),
    ]);

    const data = {
      total_users:           parseInt(usersRes.rows[0].count),
      total_universities:    parseInt(unisRes.rows[0].count),
      total_teams:           parseInt(teamsRes.rows[0].count),
      total_trials_run:      parseInt(trialsRes.rows[0].count),
      total_matches_played:  parseInt(matchesRes.rows[0].count),
      support_server_invite: inviteRes.rows[0]?.value || null,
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
