import express from 'express';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';

const router = express.Router();

// All routes require authentication
const requireAuth = (req, res, next) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  next();
};

/**
 * GET /api/settings
 * Return the authenticated user's settings fields
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT u.user_id, u.username, u.personal_email, u.university_email,
              u.notification_preferences, u.push_preferences, u.discord_preferences,
              u.hide_from_member_list,
              u.uni_id, u.secondary_uni_id, u.active_uni_id, u.verified,
              uni.uni_name, uni.email_domain, uni.url_slug,
              suni.uni_name AS secondary_uni_name
       FROM "User" u
       LEFT JOIN University uni ON u.uni_id = uni.uni_id
       LEFT JOIN University suni ON u.secondary_uni_id = suni.uni_id
       WHERE u.user_id = $1`,
      [req.session.userId]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'User not found' });
    res.json(result.rows[0]);
  } catch (error) {
    logger.error('settings.fetch.failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to fetch settings' });
  }
});

/**
 * PUT /api/settings/personal-email
 * Update the user's personal email
 */
router.put('/personal-email', requireAuth, async (req, res) => {
  const { personal_email } = req.body;

  // Basic validation — allow null/empty to clear it
  const email = personal_email ? String(personal_email).trim().toLowerCase() : null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Invalid email address' });
  }

  try {
    await req.db.query(
      'UPDATE "User" SET personal_email = $1 WHERE user_id = $2',
      [email, req.session.userId]
    );
    logger.info('settings.personal_email.updated', ctx(req, {
      event: 'settings.personal_email.updated',
      hasEmail: !!email,
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('settings.personal_email.update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update email' });
  }
});

/**
 * PUT /api/settings/notifications
 * Update the user's notification preferences
 */
router.put('/notifications', requireAuth, async (req, res) => {
  const { notification_preferences } = req.body;

  if (!notification_preferences || typeof notification_preferences !== 'object') {
    return res.status(400).json({ error: 'notification_preferences must be an object' });
  }

  const NOTIF_KEYS = ['team_invites', 'team_added', 'match_results', 'announcements',
    'trial_updates', 'trial_signup_confirmation', 'welfare_ticket_assigned', 'scrim_result',
    'report_received', 'committee_position', 'task_assigned', 'event_rsvp_update', 'event_reminder'];

  const sanitised = {};
  for (const key of NOTIF_KEYS) {
    if (key in notification_preferences) {
      sanitised[key] = Boolean(notification_preferences[key]);
    }
  }

  try {
    await req.db.query(
      'UPDATE "User" SET notification_preferences = $1::jsonb WHERE user_id = $2',
      [JSON.stringify(sanitised), req.session.userId]
    );
    logger.info('settings.notifications.updated', ctx(req, {
      event: 'settings.notifications.updated',
      keys: Object.keys(sanitised),
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('settings.notifications.update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update notification preferences' });
  }
});

/**
 * PUT /api/settings/university-email
 * Change the user's university email (and therefore their registered university).
 * Marks the user inactive on active teams from their old university.
 */
router.put('/university-email', requireAuth, async (req, res) => {
  const { university_email } = req.body;

  const email = university_email ? String(university_email).trim().toLowerCase() : null;
  if (!email) {
    return res.status(400).json({ error: 'university_email is required' });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Invalid email address' });
  }

  try {
    // Extract domain (support subdomains — match longest suffix)
    const emailDomain = email.split('@')[1];

    // Find a university whose email_domain matches the email
    const uniResult = await req.db.query(
      `SELECT uni_id, uni_name, email_domain, open_enrollment
       FROM University
       WHERE $1 LIKE '%@' || email_domain
          OR $1 LIKE '%@%.' || email_domain
       ORDER BY LENGTH(email_domain) DESC
       LIMIT 1`,
      [email]
    );

    if (uniResult.rows.length === 0) {
      return res.status(400).json({
        error: 'No registered university found for this email domain',
        domain: emailDomain,
      });
    }

    const newUni = uniResult.rows[0];

    // Get user's current university
    const userResult = await req.db.query(
      'SELECT uni_id FROM "User" WHERE user_id = $1',
      [req.session.userId]
    );
    const oldUniId = userResult.rows[0]?.uni_id;

    // If same university as current, just update the email (re-verify same uni)
    if (oldUniId === newUni.uni_id) {
      await req.db.query(
        'UPDATE "User" SET university_email = $1, verified = FALSE WHERE user_id = $2',
        [email, req.session.userId]
      );
      logger.info('settings.university_email.updated', ctx(req, {
        event: 'settings.university_email.updated',
        uniId: newUni.uni_id,
        uniName: newUni.uni_name,
        uniChanged: false,
      }));
      return res.json({ success: true, university: { uni_id: newUni.uni_id, uni_name: newUni.uni_name } });
    }

    // Different university — mark user inactive on old uni's active teams
    let teamsDeactivated = 0;
    if (oldUniId) {
      const deactivateResult = await req.db.query(
        `UPDATE TeamUser tu
         SET is_active = FALSE
         FROM Team t
         WHERE tu.team_id = t.team_id
           AND tu.user_id = $1
           AND tu.is_active = TRUE
           AND t.uni_id = $2`,
        [req.session.userId, oldUniId]
      );
      teamsDeactivated = deactivateResult.rowCount;
    }

    // Update user record
    await req.db.query(
      `UPDATE "User"
       SET university_email = $1,
           uni_id = $2,
           verified = FALSE
       WHERE user_id = $3`,
      [email, newUni.uni_id, req.session.userId]
    );

    logger.info('settings.university_email.updated', ctx(req, {
      event: 'settings.university_email.updated',
      oldUniId,
      newUniId: newUni.uni_id,
      newUniName: newUni.uni_name,
      uniChanged: true,
      teamsDeactivated,
    }));

    res.json({
      success: true,
      university: { uni_id: newUni.uni_id, uni_name: newUni.uni_name },
      teams_left: !!oldUniId,
    });
  } catch (error) {
    logger.error('settings.university_email.update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update university email' });
  }
});

/**
 * PUT /api/settings/privacy
 * Update user privacy settings (hide_from_member_list)
 */
router.put('/privacy', requireAuth, async (req, res) => {
  const { hide_from_member_list } = req.body;

  if (typeof hide_from_member_list !== 'boolean') {
    return res.status(400).json({ error: 'hide_from_member_list must be a boolean' });
  }

  try {
    await req.db.query(
      'UPDATE "User" SET hide_from_member_list = $1 WHERE user_id = $2',
      [hide_from_member_list, req.session.userId]
    );
    logger.info('settings.privacy.updated', ctx(req, {
      event: 'settings.privacy.updated',
      hideFromMemberList: hide_from_member_list,
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('settings.privacy.update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update privacy settings' });
  }
});

/**
 * PUT /api/settings/active-university
 * Switch the user's active university display between primary and secondary.
 * body: { active_uni_id: number }
 */
router.put('/active-university', requireAuth, async (req, res) => {
  const { active_uni_id } = req.body;

  if (!active_uni_id || typeof active_uni_id !== 'number') {
    return res.status(400).json({ error: 'active_uni_id must be a number' });
  }

  try {
    const userRes = await req.db.query(
      'SELECT uni_id, secondary_uni_id, active_uni_id FROM "User" WHERE user_id = $1',
      [req.session.userId]
    );
    if (!userRes.rows.length) return res.status(404).json({ error: 'User not found' });

    const { uni_id, secondary_uni_id, active_uni_id: prev_active } = userRes.rows[0];
    if (active_uni_id !== uni_id && active_uni_id !== secondary_uni_id) {
      return res.status(400).json({ error: 'active_uni_id must be one of your enrolled universities' });
    }

    await req.db.query(
      'UPDATE "User" SET active_uni_id = $1 WHERE user_id = $2',
      [active_uni_id, req.session.userId]
    );
    logger.info('settings.active_university.switched', ctx(req, {
      event: 'settings.active_university.switched',
      fromUniId: prev_active ?? uni_id,
      toUniId: active_uni_id,
    }));
    res.json({ success: true, active_uni_id });
  } catch (error) {
    logger.error('settings.active_university.switch_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update active university' });
  }
});

/**
 * PUT /api/settings/push-preferences
 * Update per-type push notification preferences
 */
router.put('/push-preferences', requireAuth, async (req, res) => {
  const { push_preferences } = req.body;

  if (!push_preferences || typeof push_preferences !== 'object') {
    return res.status(400).json({ error: 'push_preferences must be an object' });
  }

  const NOTIF_KEYS = ['team_invites', 'team_added', 'match_results', 'announcements',
    'trial_updates', 'trial_signup_confirmation', 'welfare_ticket_assigned', 'scrim_result',
    'report_received', 'committee_position', 'task_assigned', 'event_rsvp_update', 'event_reminder'];

  const sanitised = {};
  for (const key of NOTIF_KEYS) {
    if (key in push_preferences) {
      sanitised[key] = Boolean(push_preferences[key]);
    }
  }

  try {
    await req.db.query(
      'UPDATE "User" SET push_preferences = $1::jsonb WHERE user_id = $2',
      [JSON.stringify(sanitised), req.session.userId]
    );
    logger.info('settings.push_preferences.updated', ctx(req, {
      event: 'settings.push_preferences.updated',
      keys: Object.keys(sanitised),
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('settings.push_preferences.update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update push preferences' });
  }
});

/**
 * PUT /api/settings/discord-preferences
 * Update per-type Discord DM notification preferences
 */
router.put('/discord-preferences', requireAuth, async (req, res) => {
  const { discord_preferences } = req.body;

  if (!discord_preferences || typeof discord_preferences !== 'object') {
    return res.status(400).json({ error: 'discord_preferences must be an object' });
  }

  const NOTIF_KEYS = ['team_invites', 'team_added', 'match_results', 'announcements',
    'trial_updates', 'trial_signup_confirmation', 'welfare_ticket_assigned', 'scrim_result',
    'report_received', 'committee_position', 'task_assigned', 'event_rsvp_update', 'event_reminder'];

  const sanitised = {};
  for (const key of NOTIF_KEYS) {
    if (key in discord_preferences) {
      sanitised[key] = Boolean(discord_preferences[key]);
    }
  }

  try {
    await req.db.query(
      'UPDATE "User" SET discord_preferences = $1::jsonb WHERE user_id = $2',
      [JSON.stringify(sanitised), req.session.userId]
    );
    logger.info('settings.discord_preferences.updated', ctx(req, {
      event: 'settings.discord_preferences.updated',
      keys: Object.keys(sanitised),
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('settings.discord_preferences.update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update Discord preferences' });
  }
});

export default router;
