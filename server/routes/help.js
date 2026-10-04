/**
 * Public Help Routes
 * GET /api/help/topics - returns all published topics in tree form
 * No authentication required.
 */

import express from 'express';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';
import { sendError } from '../utils/errorResponse.js';

const router = express.Router();

router.get('/topics', async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT id, slug, parent_slug, title, intro, steps, tips, math_blocks,
              steps_label, related_topics, sort_order
       FROM help_topics
       WHERE is_published = true
       ORDER BY sort_order ASC, id ASC`,
    );
    res.json({ topics: result.rows });
  } catch (error) {
    logger.error('help.topics.fetch_failed', ctx(req, { error: error.message }));
    sendError(res, 500, 'Failed to fetch help topics');
  }
});

export default router;
