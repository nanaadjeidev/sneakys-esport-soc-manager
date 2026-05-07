/**
 * Dashboard Route
 * Single aggregation endpoint for the user dashboard page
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
 * GET /api/dashboard
 * Returns aggregated data for the authenticated user's dashboard
 */
router.get('/', requireAuth, async (req, res) => {
  const userId = req.session.userId;

  try {
    // Fetch user's uni_id first so we can scope queries
    const userRes = await req.db.query(
      `SELECT u.uni_id, u.username, uni.url_slug AS uni_slug
       FROM "User" u
       LEFT JOIN university uni ON uni.uni_id = u.uni_id
       WHERE u.user_id = $1`,
      [userId]
    );
    const userRow = userRes.rows[0];
    if (!userRow) return res.status(404).json({ error: 'User not found' });

    const uniId = userRow.uni_id;

    // Block dashboard if the user's university is disabled
    if (uniId) {
      const uniStatus = await req.db.query(
        'SELECT is_disabled FROM university WHERE uni_id = $1',
        [uniId]
      );
      if (uniStatus.rows[0]?.is_disabled) {
        return res.status(403).json({ error: 'university_disabled' });
      }
    }

    const thirtyDaysOut = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    // Fetch user's discord_id for support server membership check
    const discordIdRes = await req.db.query(
      `SELECT discord_id FROM "User" WHERE user_id = $1`,
      [userId]
    );
    const discordId = discordIdRes.rows[0]?.discord_id || null;

    const [
      teamsRes,
      trialsRes,
      eventsRes,
      scrimsRes,
      statsRes,
      notifRes,
      supportServerRes,
      inSupportServerRes,
    ] = await Promise.all([
      // My teams
      req.db.query(
        `SELECT t.team_id, t.team_name, t.team_type, t.logo_url,
                g.game_name, g.image_url AS game_image_url,
                u.url_slug AS uni_slug
         FROM team t
         JOIN teamuser tu ON tu.team_id = t.team_id AND tu.user_id = $1 AND tu.is_active = TRUE
         JOIN game g ON g.game_id = t.game_id
         JOIN university u ON u.uni_id = t.uni_id
         ORDER BY t.team_name ASC`,
        [userId]
      ),
      // Open trials at user's university
      uniId ? req.db.query(
        `SELECT ts.trial_session_id, ts.game_id, ts.title, ts.signup_deadline, ts.status,
                g.game_name, g.image_url AS game_image_url,
                u.url_slug AS uni_slug
         FROM trialsession ts
         JOIN game g ON g.game_id = ts.game_id
         JOIN university u ON u.uni_id = ts.uni_id
         WHERE ts.uni_id = $1 AND ts.status = 'open'
         ORDER BY ts.created_at DESC
         LIMIT 10`,
        [uniId]
      ) : Promise.resolve({ rows: [] }),
      // Upcoming events at user's university with RSVP status
      uniId ? req.db.query(
        `SELECT e.event_id, e.title, e.event_date, e.end_date, e.location, e.event_type,
                e.link_url, e.game_id, g.game_name,
                COALESCE(r.status, NULL) AS my_rsvp_status,
                (SELECT COUNT(*) FROM event_rsvp er WHERE er.event_id = e.event_id AND er.status = 'going')::int AS rsvp_going_count,
                (SELECT COUNT(*) FROM event_rsvp er WHERE er.event_id = e.event_id AND er.status = 'tentative')::int AS rsvp_tentative_count
         FROM universityevent e
         LEFT JOIN game g ON g.game_id = e.game_id
         LEFT JOIN event_rsvp r ON r.event_id = e.event_id AND r.user_id = $2
         WHERE e.uni_id = $1 AND e.is_visible = TRUE AND e.event_date >= NOW()
         ORDER BY e.event_date ASC
         LIMIT 10`,
        [uniId, userId]
      ) : Promise.resolve({ rows: [] }),
      // Upcoming scrims for user's teams
      req.db.query(
        `SELECT sm.match_id AS scrim_id, sm.scheduled_at, sm.status, sm.match_type AS format,
                t1.team_name AS our_team_name, t1.game_id,
                g.game_name,
                CASE WHEN sm.challenger_team_id IN (
                  SELECT tu2.team_id FROM teamuser tu2 WHERE tu2.user_id = $1 AND tu2.is_active = TRUE
                ) THEN t2.team_name ELSE t1.team_name END AS opponent_name
         FROM scrim_match sm
         JOIN team t1 ON t1.team_id = sm.challenger_team_id
         JOIN team t2 ON t2.team_id = sm.challenged_team_id
         JOIN game g ON g.game_id = sm.game_id
         WHERE (sm.challenger_team_id IN (
                  SELECT tu3.team_id FROM teamuser tu3 WHERE tu3.user_id = $1 AND tu3.is_active = TRUE
                ) OR sm.challenged_team_id IN (
                  SELECT tu4.team_id FROM teamuser tu4 WHERE tu4.user_id = $1 AND tu4.is_active = TRUE
                ))
           AND sm.scheduled_at >= NOW()
           AND sm.scheduled_at <= $2::timestamptz
           AND sm.status = 'accepted'
         ORDER BY sm.scheduled_at ASC
         LIMIT 10`,
        [userId, thirtyDaysOut]
      ),
      // Stats
      req.db.query(
        `SELECT
           (SELECT COUNT(*) FROM teamuser WHERE user_id = $1 AND is_active = TRUE)::int AS teams_count,
           (SELECT COUNT(*) FROM scrim_match sm
            WHERE (sm.challenger_team_id IN (SELECT tu.team_id FROM teamuser tu WHERE tu.user_id = $1 AND tu.is_active = TRUE)
                OR sm.challenged_team_id IN (SELECT tu2.team_id FROM teamuser tu2 WHERE tu2.user_id = $1 AND tu2.is_active = TRUE))
              AND sm.status = 'completed')::int AS scrims_played,
           (SELECT COUNT(*) FROM trialsignup ts2
            WHERE ts2.user_id = $1)::int AS trials_participated`,
        [userId]
      ),
      // Recent unread notifications
      req.db.query(
        `SELECT notification_id, notification_type, title, body, link_url, is_read, created_at
         FROM notification
         WHERE user_id = $1 AND is_read = FALSE
         ORDER BY created_at DESC
         LIMIT 5`,
        [userId]
      ),
      // Support server invite link
      req.db.query(
        `SELECT value FROM platform_config WHERE key = 'support_server_invite'`
      ),
      // Whether this user is in the support server
      discordId
        ? req.db.query(
            `SELECT 1 FROM support_server_member WHERE discord_id = $1`,
            [discordId]
          )
        : Promise.resolve({ rows: [] }),
    ]);

    res.json({
      my_teams:             teamsRes.rows,
      open_trials:          trialsRes.rows,
      upcoming_events:      eventsRes.rows,
      upcoming_scrims:      scrimsRes.rows,
      stats:                statsRes.rows[0] || { teams_count: 0, scrims_played: 0, trials_participated: 0 },
      recent_notifications: notifRes.rows,
      uni_id:               uniId,
      uni_slug:             userRow.uni_slug || null,
      support_server_invite: supportServerRes.rows[0]?.value || null,
      in_support_server:    inSupportServerRes.rows.length > 0,
    });
  } catch (err) {
    logger.error('dashboard.fetch_failed', ctx(req, { event: 'dashboard.fetch_failed', error: err.message }));
    res.status(500).json({ error: 'Failed to load dashboard data' });
  }
});

export default router;
