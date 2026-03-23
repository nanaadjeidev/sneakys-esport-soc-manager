/**
 * Public Changelog Routes
 * GET /api/changelog - returns all platform changelog entries, newest first
 * No authentication required.
 */

import express from 'express';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';

const router = express.Router();

/**
 * GET /api/changelog
 */
router.get('/', async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT c.changelog_id, c.version, c.title, c.content, c.created_at,
              u.username AS published_by_username
       FROM platform_changelog c
       LEFT JOIN "User" u ON u.user_id = c.published_by
       ORDER BY c.created_at DESC`,
    );
    res.json({ entries: result.rows });
  } catch (error) {
    logger.error('changelog.fetch_failed', ctx(req, { event: 'changelog.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch changelog' });
  }
});

export default router;
