/**
 * Notifications Routes
 * In-app notification fetch and mark-read endpoints
 */

import express from 'express';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';

const router = express.Router();

const requireAuth = (req, res, next) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'Not authenticated' });
  next();
};

/**
 * GET /api/notifications?limit=20&offset=0
 * Returns the current user's notifications plus an unread count
 */
router.get('/', requireAuth, async (req, res) => {
  const limit  = Math.min(parseInt(req.query.limit  || '20', 10), 100);
  const offset = Math.max(parseInt(req.query.offset || '0',  10), 0);

  try {
    const [notifRes, countRes] = await Promise.all([
      req.db.query(
        `SELECT notification_id, notification_type, title, body, link_url, is_read, created_at
         FROM notification
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT $2 OFFSET $3`,
        [req.session.userId, limit, offset]
      ),
      req.db.query(
        `SELECT COUNT(*) AS unread_count FROM notification WHERE user_id = $1 AND is_read = FALSE`,
        [req.session.userId]
      ),
    ]);

    res.json({
      notifications: notifRes.rows,
      unread_count: parseInt(countRes.rows[0].unread_count, 10),
    });
  } catch (err) {
    logger.error('notifications.fetch_failed', ctx(req, { event: 'notifications.fetch_failed', error: err.message }));
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

/**
 * GET /api/notifications/count
 * Lightweight endpoint polled by the Navbar to update the badge
 */
router.get('/count', requireAuth, async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT COUNT(*) AS unread_count FROM notification WHERE user_id = $1 AND is_read = FALSE`,
      [req.session.userId]
    );
    res.json({ unread_count: parseInt(result.rows[0].unread_count, 10) });
  } catch (err) {
    logger.error('notifications.count_failed', ctx(req, { event: 'notifications.count_failed', error: err.message }));
    res.status(500).json({ error: 'Failed to fetch count' });
  }
});

/**
 * POST /api/notifications/mark-read
 * Body: { notification_ids: number[] } — if empty array or omitted, marks all as read
 */
router.post('/mark-read', requireAuth, async (req, res) => {
  const ids = Array.isArray(req.body?.notification_ids) ? req.body.notification_ids : [];

  // Validate ids are integers
  const validIds = ids.filter(id => Number.isInteger(id) && id > 0);

  try {
    if (validIds.length > 0) {
      await req.db.query(
        `UPDATE notification SET is_read = TRUE
         WHERE user_id = $1 AND notification_id = ANY($2::int[])`,
        [req.session.userId, validIds]
      );
    } else {
      // No ids = mark all read
      await req.db.query(
        `UPDATE notification SET is_read = TRUE WHERE user_id = $1`,
        [req.session.userId]
      );
    }
    res.json({ success: true });
  } catch (err) {
    logger.error('notifications.mark_read_failed', ctx(req, { event: 'notifications.mark_read_failed', error: err.message }));
    res.status(500).json({ error: 'Failed to mark notifications as read' });
  }
});

export default router;
