import express from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { sendEmailIfPreferred, buildScrimResultEmail, buildScrimChallengeEmail } from '../utils/email.js';
import { sendDiscordDMToUser } from '../utils/discordDm.js';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';

const router = express.Router();

// --- Schemas ---

const IdParams = z.object({
  id: z.coerce.number().int().positive(),
});

const RequestIdParams = z.object({
  request_id: z.coerce.number().int().positive(),
});

const TeamIdParams = z.object({
  team_id: z.coerce.number().int().positive(),
});

const BoardQuery = z.object({
  game_id: z.coerce.number().int().positive().optional(),
  match_type: z.enum(['scrim', 'exhibition']).optional(),
});

const UniversitiesQuery = z.object({
  game_id: z.coerce.number().int().positive(),
});

const TeamsQuery = z.object({
  game_id: z.coerce.number().int().positive(),
  uni_id: z.coerce.number().int().positive().optional(),
});

const PostRequestSchema = z.object({
  team_id: z.coerce.number().int().positive(),
  match_type: z.enum(['scrim', 'exhibition']),
  message: z.string().optional().nullable(),
  scheduled_at: z.string().optional().nullable(),
  best_of: z.coerce.number().int().positive().optional().nullable(),
  confirm_mode: z.enum(['per_game', 'at_end']).optional().default('at_end'),
  create_discord_channels: z.boolean().optional().default(true),
});

const ApplyBody = z.object({
  my_team_id: z.coerce.number().int().positive(),
  message: z.string().optional().nullable(),
});

const RespondBody = z.object({
  response: z.enum(['accepted', 'declined']),
});

const InviteBody = z.object({
  my_team_id: z.coerce.number().int().positive(),
  opponent_team_id: z.coerce.number().int().positive(),
  match_type: z.enum(['scrim', 'exhibition']),
  scheduled_at: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  best_of: z.coerce.number().int().positive().optional().nullable(),
  confirm_mode: z.enum(['per_game', 'at_end']).optional().default('at_end'),
  create_discord_channels: z.boolean().optional().default(true),
});

const ResultBody = z.object({
  winner_team_id: z.coerce.number().int().positive().optional().nullable(),
  score: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

const DisputeBody = z.object({
  reason: z.string().max(500).optional().nullable(),
  notify_admins: z.boolean().optional().default(false),
});

const GameResultBody = z.object({
  winner_team_id: z.coerce.number().int().positive().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

const MatchGameParams = z.object({
  id: z.coerce.number().int().positive(),
  game_id: z.coerce.number().int().positive(),
});

// --- Middleware ---
const requireAuth = (req, res, next) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  next();
};

// --- Helpers ---
async function requireCaptain(db, userId, teamId) {
  const r = await db.query(
    'SELECT team_id FROM team WHERE team_id = $1 AND captain_id = $2',
    [teamId, userId]
  );
  return r.rows.length > 0;
}

// ─── Public endpoints ─────────────────────────────────────────────────────────

/**
 * GET /api/scrims/board
 * Open board requests with team/uni/game info.
 */
router.get('/board', validate(BoardQuery, 'query'), async (req, res) => {
  const { game_id, match_type } = req.query;
  const conditions = ["sr.status = 'open'"];
  const params = [];

  if (game_id) {
    params.push(game_id);
    conditions.push(`sr.game_id = $${params.length}`);
  }
  if (match_type) {
    params.push(match_type);
    conditions.push(`sr.match_type = $${params.length}`);
  }

  try {
    const result = await req.db.query(
      `SELECT sr.request_id, sr.team_id, sr.uni_id, sr.game_id,
              sr.match_type, sr.message, sr.scheduled_at, sr.status, sr.created_at,
              sr.best_of, sr.confirm_mode, sr.create_discord_channels,
              t.team_name, t.captain_id,
              u.uni_name, u.society_name, u.url_slug AS uni_slug,
              g.game_name, g.image_url AS game_image_url,
              uc.username AS created_by_username, uc.display_name AS created_by_name,
              (SELECT COUNT(*) FROM scrim_application sa
               WHERE sa.request_id = sr.request_id AND sa.status = 'pending') AS application_count
       FROM scrim_request sr
       JOIN team t ON t.team_id = sr.team_id
       JOIN university u ON u.uni_id = sr.uni_id AND u.is_hidden = FALSE AND u.is_disabled = FALSE
       JOIN game g ON g.game_id = sr.game_id
       LEFT JOIN "User" uc ON uc.user_id = sr.created_by AND uc.is_deleted = FALSE
       WHERE ${conditions.join(' AND ')}
       ORDER BY sr.created_at DESC`,
      params
    );
    res.json({ requests: result.rows });
  } catch (error) {
    logger.error('scrim.board.fetch_failed', ctx(req, { event: 'scrim.board.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch board' });
  }
});

/**
 * GET /api/scrims/universities?game_id=X
 * Universities that have teams in a given game (for hierarchical picker).
 */
router.get('/universities', validate(UniversitiesQuery, 'query'), async (req, res) => {
  const { game_id } = req.query;

  try {
    const result = await req.db.query(
      `SELECT DISTINCT u.uni_id, u.uni_name, u.society_name, u.url_slug, u.logo_url
       FROM university u
       JOIN team t ON t.uni_id = u.uni_id
       WHERE t.game_id = $1 AND u.is_hidden = FALSE AND u.is_disabled = FALSE
       ORDER BY u.uni_name`,
      [game_id]
    );
    res.json({ universities: result.rows });
  } catch (error) {
    logger.error('scrim.universities.fetch_failed', ctx(req, { event: 'scrim.universities.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch universities' });
  }
});

/**
 * GET /api/scrims/teams?game_id=X&uni_id=Y
 * Teams for a given game, optionally filtered by university.
 */
router.get('/teams', validate(TeamsQuery, 'query'), async (req, res) => {
  const { game_id, uni_id } = req.query;

  const conditions = ['t.game_id = $1', 'u.is_hidden = FALSE', 'u.is_disabled = FALSE'];
  const params = [game_id];
  if (uni_id) {
    params.push(uni_id);
    conditions.push(`t.uni_id = $${params.length}`);
  }

  try {
    const result = await req.db.query(
      `SELECT t.team_id, t.team_name, t.captain_id,
              u.uni_id, u.uni_name, u.society_name, u.url_slug AS uni_slug,
              g.game_name, g.image_url AS game_image_url
       FROM team t
       JOIN university u ON u.uni_id = t.uni_id
       JOIN game g ON g.game_id = t.game_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY u.uni_name, t.team_name`,
      params
    );
    res.json({ teams: result.rows });
  } catch (error) {
    logger.error('scrim.teams.fetch_failed', ctx(req, { event: 'scrim.teams.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch teams' });
  }
});

/**
 * GET /api/scrims/team/:team_id/results
 * Public exhibition results for a team (confirmed only).
 */
router.get('/team/:team_id/results', validate(TeamIdParams, 'params'), async (req, res) => {
  const { team_id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT sm.match_id, sm.match_type, sm.scheduled_at, sm.status,
              sm.challenger_team_id, sm.challenged_team_id,
              sr.winner_team_id, sr.score, sr.notes AS result_notes,
              t1.team_name AS challenger_name,
              t2.team_name AS challenged_name,
              u1.uni_name AS challenger_uni, u2.uni_name AS challenged_uni,
              g.game_name, g.image_url AS game_image_url
       FROM scrim_match sm
       JOIN scrim_result sr ON sr.match_id = sm.match_id AND sr.result_status = 'confirmed'
       JOIN team t1 ON t1.team_id = sm.challenger_team_id
       JOIN team t2 ON t2.team_id = sm.challenged_team_id
       LEFT JOIN university u1 ON u1.uni_id = t1.uni_id
       LEFT JOIN university u2 ON u2.uni_id = t2.uni_id
       JOIN game g ON g.game_id = sm.game_id
       WHERE sm.match_type = 'exhibition'
         AND (sm.challenger_team_id = $1 OR sm.challenged_team_id = $1)
         AND sm.status = 'completed'
       ORDER BY sm.scheduled_at DESC, sm.created_at DESC`,
      [team_id]
    );
    res.json({ results: result.rows });
  } catch (error) {
    logger.error('scrim.team_results.fetch_failed', ctx(req, { event: 'scrim.team_results.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch results' });
  }
});

// ─── Authenticated endpoints ───────────────────────────────────────────────────

/**
 * GET /api/scrims/my-matches
 * All matches + incoming applications + own pending applications for captain's teams.
 */
router.get('/my-matches', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get teams captained by this user
    const teamsResult = await req.db.query(
      `SELECT t.team_id, t.team_name, g.game_id, g.game_name, g.image_url AS game_image_url
       FROM team t
       JOIN game g ON g.game_id = t.game_id
       WHERE t.captain_id = $1 AND t.is_active = TRUE`,
      [req.session.userId]
    );

    if (teamsResult.rows.length === 0) {
      return res.json({ matches: [], captain_teams: [], incoming_applications: [], my_applications: [] });
    }

    const teamIds = teamsResult.rows.map(t => t.team_id);

    // Matches involving captain's teams
    const matchesResult = await req.db.query(
      `SELECT sm.match_id, sm.match_type, sm.scheduled_at, sm.status, sm.notes,
              sm.challenger_team_id, sm.challenged_team_id, sm.request_id,
              sm.best_of, sm.confirm_mode, sm.create_discord_channels,
              t1.team_name AS challenger_name, t2.team_name AS challenged_name,
              u1.uni_name AS challenger_uni, u2.uni_name AS challenged_uni,
              g.game_id, g.game_name, g.image_url AS game_image_url,
              sr.result_id, sr.winner_team_id, sr.score, sr.notes AS result_notes,
              sr.result_status, sr.recorded_by AS result_recorded_by
       FROM scrim_match sm
       JOIN team t1 ON t1.team_id = sm.challenger_team_id
       JOIN team t2 ON t2.team_id = sm.challenged_team_id
       LEFT JOIN university u1 ON u1.uni_id = t1.uni_id
       LEFT JOIN university u2 ON u2.uni_id = t2.uni_id
       JOIN game g ON g.game_id = sm.game_id
       LEFT JOIN scrim_result sr ON sr.match_id = sm.match_id
       WHERE (sm.challenger_team_id = ANY($1) OR sm.challenged_team_id = ANY($1))
         AND sm.status NOT IN ('declined','cancelled')
       ORDER BY sm.created_at DESC`,
      [teamIds]
    );

    // Incoming applications to the poster's own board posts (pending only)
    const incomingResult = await req.db.query(
      `SELECT sa.application_id, sa.request_id, sa.team_id AS applicant_team_id,
              sa.message, sa.status, sa.created_at,
              t.team_name AS applicant_team_name,
              u.uni_name AS applicant_uni, u.society_name AS applicant_society,
              sr.match_type, sr.scheduled_at, sr.team_id AS poster_team_id,
              pt.team_name AS poster_team_name,
              g.game_name, g.image_url AS game_image_url
       FROM scrim_application sa
       JOIN scrim_request sr ON sr.request_id = sa.request_id
       JOIN team t ON t.team_id = sa.team_id
       JOIN team pt ON pt.team_id = sr.team_id
       JOIN university u ON u.uni_id = t.uni_id
       JOIN game g ON g.game_id = sr.game_id
       WHERE sr.team_id = ANY($1)
         AND sa.status = 'pending'
         AND sr.status = 'open'
       ORDER BY sa.created_at DESC`,
      [teamIds]
    );

    // Applications this user sent to others' board posts
    const myAppsResult = await req.db.query(
      `SELECT sa.application_id, sa.request_id, sa.team_id, sa.status, sa.created_at,
              sr.match_type, sr.scheduled_at,
              poster_t.team_name AS poster_team_name,
              poster_u.uni_name AS poster_uni
       FROM scrim_application sa
       JOIN scrim_request sr ON sr.request_id = sa.request_id
       JOIN team poster_t ON poster_t.team_id = sr.team_id
       JOIN university poster_u ON poster_u.uni_id = poster_t.uni_id
       WHERE sa.created_by = $1
         AND sa.status = 'pending'
       ORDER BY sa.created_at DESC`,
      [req.session.userId]
    );

    res.json({
      matches: matchesResult.rows,
      captain_teams: teamsResult.rows,
      incoming_applications: incomingResult.rows,
      my_applications: myAppsResult.rows,
    });
  } catch (error) {
    logger.error('scrim.my_matches.fetch_failed', ctx(req, { event: 'scrim.my_matches.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch matches' });
  }
});

/**
 * POST /api/scrims/request
 * Captain only - post an open board request.
 */
router.post('/request', requireAuth, validate(PostRequestSchema), async (req, res) => {
  const { team_id, match_type, message, scheduled_at, best_of, confirm_mode, create_discord_channels } = req.body;

  if (match_type === 'exhibition' && !best_of) {
    return res.status(400).json({ error: 'Exhibition matches must have a Best of format set' });
  }

  const isCaptain = await requireCaptain(req.db, req.session.userId, team_id);
  if (!isCaptain) {
    return res.status(403).json({ error: 'Only the team captain can post requests' });
  }

  try {
    const teamResult = await req.db.query(
      'SELECT uni_id, game_id FROM team WHERE team_id = $1',
      [team_id]
    );
    if (teamResult.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found' });
    }
    const { uni_id, game_id } = teamResult.rows[0];

    const result = await req.db.query(
      `INSERT INTO scrim_request (team_id, uni_id, game_id, match_type, message, scheduled_at, created_by, best_of, confirm_mode, create_discord_channels)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING request_id`,
      [team_id, uni_id, game_id, match_type, message || null, scheduled_at || null, req.session.userId, best_of || null, confirm_mode || 'at_end', create_discord_channels !== false]
    );

    const requestId = result.rows[0].request_id;
    logger.info('scrim.request.posted', ctx(req, {
      event: 'scrim.request.posted',
      requestId,
      teamId: team_id,
      uniId: uni_id,
      gameId: game_id,
      matchType: match_type,
    }));

    // Fire-and-forget: post announcement to the support server scrims channel
    const scrimAutomation = req.app.locals.discordBot?.getFeature?.('scrimAutomation');
    if (scrimAutomation) {
      const teamData = teamResult.rows[0];
      scrimAutomation.postScrimRequestAnnouncement({
        requestId,
        teamId: team_id,
        uniId: uni_id,
        gameId: game_id,
        matchType: match_type,
        message: message || null,
        scheduledAt: scheduled_at || null,
        db: req.db,
      }).catch(err => logger.warn('scrim.announcement.failed', { requestId, error: err.message }));
    }

    res.json({ success: true, request_id: requestId });
  } catch (error) {
    logger.error('scrim.request.post_failed', ctx(req, { teamId: team_id, error: error.message }));
    res.status(500).json({ error: 'Failed to post request' });
  }
});

/**
 * DELETE /api/scrims/request/:id
 * Captain (owner) - cancel own board request.
 */
router.delete('/request/:id', validate(IdParams, 'params'), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { id: requestId } = req.params;

  try {
    const rResult = await req.db.query(
      'SELECT team_id, created_by FROM scrim_request WHERE request_id = $1',
      [requestId]
    );
    if (rResult.rows.length === 0) {
      return res.status(404).json({ error: 'Request not found' });
    }

    const { team_id, created_by } = rResult.rows[0];
    if (created_by !== req.session.userId) {
      const isCaptain = await requireCaptain(req.db, req.session.userId, team_id);
      if (!isCaptain) {
        return res.status(403).json({ error: 'Not authorised to cancel this request' });
      }
    }

    await req.db.query(
      "UPDATE scrim_request SET status = 'cancelled' WHERE request_id = $1",
      [requestId]
    );

    // Delete the support server announcement if one was posted
    req.app.locals.discordBot?.getFeature?.('scrimAutomation')
      ?.deleteScrimRequestAnnouncement(requestId, req.db)
      ?.catch(err => logger.warn('scrim.announcement.delete_failed', { requestId, error: err.message }));

    logger.info('scrim.request.cancelled', ctx(req, { event: 'scrim.request.cancelled', requestId }));
    res.json({ success: true });
  } catch (error) {
    logger.error('scrim.request.cancel_failed', ctx(req, { requestId, error: error.message }));
    res.status(500).json({ error: 'Failed to cancel request' });
  }
});

/**
 * POST /api/scrims/board/:request_id/apply
 * Captain - apply to a board post to request a match.
 */
router.post('/board/:request_id/apply', validate(RequestIdParams, 'params'), validate(ApplyBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { request_id: requestId } = req.params;
  const { my_team_id, message } = req.body;

  const isCaptain = await requireCaptain(req.db, req.session.userId, my_team_id);
  if (!isCaptain) {
    return res.status(403).json({ error: 'Only team captains can apply' });
  }

  try {
    const rResult = await req.db.query(
      `SELECT request_id, team_id, game_id, uni_id, match_type, message,
              scheduled_at, status, created_by, created_at
       FROM scrim_request WHERE request_id = $1 AND status = 'open'`,
      [requestId]
    );
    if (rResult.rows.length === 0) {
      return res.status(404).json({ error: 'Board post not found or no longer open' });
    }

    const request = rResult.rows[0];

    if (request.team_id === Number(my_team_id)) {
      return res.status(400).json({ error: 'Cannot apply to your own request' });
    }

    // Game must match
    const myTeam = await req.db.query('SELECT game_id FROM team WHERE team_id = $1', [my_team_id]);
    if (myTeam.rows[0]?.game_id !== request.game_id) {
      return res.status(400).json({ error: 'Your team must play the same game' });
    }

    await req.db.query(
      `INSERT INTO scrim_application (request_id, team_id, message, created_by)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (request_id, team_id) DO UPDATE SET message = EXCLUDED.message`,
      [requestId, my_team_id, message || null, req.session.userId]
    );

    // Notify the poster team captain that a new application has arrived
    const posterTeamRes = await req.db.query(
      `SELECT t.captain_id, t.team_name, g.game_name
       FROM team t JOIN game g ON g.game_id = t.game_id
       WHERE t.team_id = $1`,
      [request.team_id]
    );
    const posterTeam = posterTeamRes.rows[0];
    const applicantTeamRes = await req.db.query('SELECT team_name FROM team WHERE team_id = $1', [my_team_id]);
    const applicantTeamName = applicantTeamRes.rows[0]?.team_name || 'A team';

    if (posterTeam?.captain_id) {
      const typeLabel = request.match_type === 'exhibition' ? 'exhibition match' : 'scrim';
      const notifTitle = `New ${typeLabel} application from ${applicantTeamName}`;
      const notifBody = `${applicantTeamName} applied to your ${typeLabel} request. Log in to accept or decline.`;
      const matchUrl = `${process.env.PLATFORM_URL || ''}/scrims`;
      await req.db.query(
        `INSERT INTO notification (user_id, notification_type, title, body, link_url)
         VALUES ($1, 'scrim_challenge', $2, $3, $4)`,
        [posterTeam.captain_id, notifTitle, notifBody, matchUrl]
      );
      const botClient = req.app.locals.discordBot?.client;
      sendDiscordDMToUser(req.db, botClient, posterTeam.captain_id, { title: notifTitle, body: notifBody, url: matchUrl }, 'scrim_challenge');
    }

    logger.info('scrim.application.submitted', ctx(req, {
      event: 'scrim.application.submitted',
      requestId,
      applicantTeamId: my_team_id,
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('scrim.application.submit_failed', ctx(req, { requestId, teamId: my_team_id, error: error.message }));
    res.status(500).json({ error: 'Failed to apply' });
  }
});

/**
 * PUT /api/scrims/application/:id/respond
 * Poster captain - accept or decline an incoming application.
 * Accepting creates the match and declines all other pending applications for that request.
 */
router.put('/application/:id/respond', validate(IdParams, 'params'), validate(RespondBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { id: applicationId } = req.params;
  const { response } = req.body; // 'accepted' | 'declined'

  try {
    const appResult = await req.db.query(
      `SELECT sa.*, sr.team_id AS poster_team_id, sr.game_id, sr.match_type,
              sr.scheduled_at AS request_scheduled_at,
              sr.best_of, sr.confirm_mode, sr.create_discord_channels
       FROM scrim_application sa
       JOIN scrim_request sr ON sr.request_id = sa.request_id
       WHERE sa.application_id = $1 AND sa.status = 'pending'`,
      [applicationId]
    );
    if (appResult.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found or already resolved' });
    }

    const app = appResult.rows[0];

    // Current user must be captain of the poster's team
    const isCaptain = await requireCaptain(req.db, req.session.userId, app.poster_team_id);
    if (!isCaptain) {
      return res.status(403).json({ error: 'Only the poster team captain can respond to applications' });
    }

    let newMatchId = null;
    if (response === 'accepted') {
      // Create the match, carrying settings from the board request
      const matchInsert = await req.db.query(
        `INSERT INTO scrim_match
           (challenger_team_id, challenged_team_id, game_id, match_type, scheduled_at, status, request_id, created_by,
            best_of, confirm_mode, create_discord_channels)
         VALUES ($1, $2, $3, $4, $5, 'accepted', $6, $7, $8, $9, $10)
         RETURNING match_id`,
        [
          app.poster_team_id,
          app.team_id,
          app.game_id,
          app.match_type,
          app.request_scheduled_at,
          app.request_id,
          req.session.userId,
          app.best_of || null,
          app.confirm_mode || 'at_end',
          app.create_discord_channels !== false,
        ]
      );
      newMatchId = matchInsert.rows[0].match_id;

      // Mark this application accepted
      await req.db.query(
        "UPDATE scrim_application SET status = 'accepted' WHERE application_id = $1",
        [applicationId]
      );

      // Decline all other pending applications for this request
      await req.db.query(
        `UPDATE scrim_application SET status = 'declined'
         WHERE request_id = $1 AND application_id != $2 AND status = 'pending'`,
        [app.request_id, applicationId]
      );

      // Take the request off the board
      await req.db.query(
        "UPDATE scrim_request SET status = 'accepted' WHERE request_id = $1",
        [app.request_id]
      );
    } else {
      // Just decline this one application
      await req.db.query(
        "UPDATE scrim_application SET status = 'declined' WHERE application_id = $1",
        [applicationId]
      );
    }

    // Notify the applicant team captain of the decision
    const applicantTeamRes = await req.db.query(
      `SELECT t.captain_id, t.team_name, pt.team_name AS poster_team_name
       FROM team t
       JOIN team pt ON pt.team_id = $2
       WHERE t.team_id = $1`,
      [app.team_id, app.poster_team_id]
    );
    const applicantInfo = applicantTeamRes.rows[0];
    if (applicantInfo?.captain_id) {
      const typeLabel = app.match_type === 'exhibition' ? 'exhibition match' : 'scrim';
      const baseUrl = process.env.PLATFORM_URL || '';
      const linkUrl = response === 'accepted' && newMatchId
        ? `${baseUrl}/scrims/match/${newMatchId}`
        : `${baseUrl}/scrims`;
      let notifTitle, notifBody;
      if (response === 'accepted') {
        notifTitle = `Your ${typeLabel} application was accepted`;
        notifBody = `${applicantInfo.poster_team_name} accepted your application. Your match is ready.`;
      } else {
        notifTitle = `Your ${typeLabel} application was declined`;
        notifBody = `${applicantInfo.poster_team_name} declined your application.`;
      }
      await req.db.query(
        `INSERT INTO notification (user_id, notification_type, title, body, link_url)
         VALUES ($1, 'scrim_challenge', $2, $3, $4)`,
        [applicantInfo.captain_id, notifTitle, notifBody, linkUrl]
      );
      const botClient = req.app.locals.discordBot?.client;
      sendDiscordDMToUser(req.db, botClient, applicantInfo.captain_id, { title: notifTitle, body: notifBody, url: linkUrl }, 'scrim_challenge');
    }

    logger.info('scrim.application.responded', ctx(req, {
      event: 'scrim.application.responded',
      applicationId,
      response,
      posterTeamId: app.poster_team_id,
      applicantTeamId: app.team_id,
      matchType: app.match_type,
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('scrim.application.respond_failed', ctx(req, { applicationId, error: error.message }));
    res.status(500).json({ error: 'Failed to respond to application' });
  }
});

/**
 * POST /api/scrims/invite
 * Captain - send a direct invite to a specific team.
 */
router.post('/invite', validate(InviteBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { my_team_id, opponent_team_id, match_type, scheduled_at, notes, best_of, confirm_mode, create_discord_channels } = req.body;

  if (Number(my_team_id) === Number(opponent_team_id)) {
    return res.status(400).json({ error: 'Cannot invite your own team' });
  }

  if (match_type === 'exhibition' && !best_of) {
    return res.status(400).json({ error: 'Exhibition matches must have a Best of format set' });
  }

  const isCaptain = await requireCaptain(req.db, req.session.userId, my_team_id);
  if (!isCaptain) {
    return res.status(403).json({ error: 'Only team captains can send invites' });
  }

  try {
    const teamsResult = await req.db.query(
      `SELECT t.team_id, t.game_id, t.team_name, t.captain_id, g.game_name
       FROM team t JOIN game g ON g.game_id = t.game_id
       WHERE t.team_id = ANY($1)`,
      [[Number(my_team_id), Number(opponent_team_id)]]
    );
    if (teamsResult.rows.length !== 2) {
      return res.status(404).json({ error: 'One or both teams not found' });
    }
    const gameIds = [...new Set(teamsResult.rows.map(t => t.game_id))];
    if (gameIds.length > 1) {
      return res.status(400).json({ error: 'Teams must play the same game' });
    }

    const matchResult = await req.db.query(
      `INSERT INTO scrim_match
         (challenger_team_id, challenged_team_id, game_id, match_type, scheduled_at, notes, status, created_by,
          best_of, confirm_mode, create_discord_channels)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7, $8, $9, $10)
       RETURNING match_id`,
      [my_team_id, opponent_team_id, gameIds[0], match_type, scheduled_at || null, notes || null, req.session.userId,
       best_of || null, confirm_mode || 'at_end', create_discord_channels !== false]
    );

    const matchId = matchResult.rows[0].match_id;

    // Notify challenged team captain via in-app, Discord DM, and email
    const challengerTeam = teamsResult.rows.find(t => t.team_id === Number(my_team_id));
    const challengedTeam = teamsResult.rows.find(t => t.team_id === Number(opponent_team_id));
    const challengedCaptainId = challengedTeam?.captain_id;
    if (challengedCaptainId) {
      const typeLabel = match_type === 'exhibition' ? 'Exhibition match' : 'Scrim';
      const notifTitle = `${typeLabel} challenge from ${challengerTeam?.team_name || 'a team'}`;
      const notifBody = `${challengerTeam?.team_name || 'A team'} has challenged your team to a ${typeLabel.toLowerCase()}. Log in to accept or decline.`;
      const matchUrl = `${process.env.PLATFORM_URL || ''}/scrims`;

      await req.db.query(
        `INSERT INTO notification (user_id, notification_type, title, body, link_url)
         VALUES ($1, 'scrim_challenge', $2, $3, $4)`,
        [challengedCaptainId, notifTitle, notifBody, matchUrl]
      );

      const botClient = req.app.locals.discordBot?.client;
      sendDiscordDMToUser(req.db, botClient, challengedCaptainId, { title: notifTitle, body: notifBody, url: matchUrl }, 'scrim_challenge');

      sendEmailIfPreferred(req.db, challengedCaptainId, 'scrim_challenge', () =>
        buildScrimChallengeEmail({
          matchType: match_type,
          challengerName: challengerTeam?.team_name || 'a team',
          challengedTeamName: challengedTeam?.team_name || null,
          gameName: challengedTeam?.game_name || '',
          scheduledAt: scheduled_at || null,
        })
      );
    }

    logger.info('scrim.invite.sent', ctx(req, {
      event: 'scrim.invite.sent',
      matchId,
      challengerTeamId: my_team_id,
      challengedTeamId: opponent_team_id,
      matchType: match_type,
    }));
    res.json({ success: true, match_id: matchId });
  } catch (error) {
    logger.error('scrim.invite.send_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to send invite' });
  }
});

/**
 * PUT /api/scrims/match/:id/respond
 * Captain (challenged team) - accept or decline a direct invite.
 */
router.put('/match/:id/respond', validate(IdParams, 'params'), validate(RespondBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { id: matchId } = req.params;
  const { response } = req.body;

  try {
    const mResult = await req.db.query(
      `SELECT match_id, challenger_team_id, challenged_team_id, game_id,
              match_type, scheduled_at, status, notes, request_id,
              created_by, created_at, create_discord_channels
       FROM scrim_match WHERE match_id = $1 AND status = 'pending'`,
      [matchId]
    );
    if (mResult.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found or not pending' });
    }

    const match = mResult.rows[0];
    const isCaptain = await requireCaptain(req.db, req.session.userId, match.challenged_team_id);
    if (!isCaptain) {
      return res.status(403).json({ error: 'Only the challenged team captain can respond' });
    }

    await req.db.query(
      'UPDATE scrim_match SET status = $1 WHERE match_id = $2',
      [response, matchId]
    );

    // Notify challenger captain of the decision
    const teamsRes = await req.db.query(
      `SELECT t.team_id, t.team_name, t.captain_id, g.game_name
       FROM team t JOIN game g ON g.game_id = t.game_id
       WHERE t.team_id = ANY($1)`,
      [[match.challenger_team_id, match.challenged_team_id]]
    );
    const challengerTeam = teamsRes.rows.find(t => t.team_id === match.challenger_team_id);
    const challengedTeam = teamsRes.rows.find(t => t.team_id === match.challenged_team_id);
    if (challengerTeam?.captain_id) {
      const typeLabel = match.match_type === 'exhibition' ? 'Exhibition match' : 'Scrim';
      const matchUrl = `${process.env.PLATFORM_URL || ''}/scrims/match/${matchId}`;
      let notifTitle, notifBody;
      if (response === 'accepted') {
        notifTitle = `${challengedTeam?.team_name || 'Your opponent'} accepted the ${typeLabel.toLowerCase()} challenge`;
        notifBody = `The match is ready. Visit the match dashboard to get started.`;
      } else {
        notifTitle = `${challengedTeam?.team_name || 'Your opponent'} declined the ${typeLabel.toLowerCase()} challenge`;
        notifBody = `Your ${typeLabel.toLowerCase()} invite was declined.`;
      }
      await req.db.query(
        `INSERT INTO notification (user_id, notification_type, title, body, link_url)
         VALUES ($1, 'scrim_challenge', $2, $3, $4)`,
        [challengerTeam.captain_id, notifTitle, notifBody, matchUrl]
      );
      const botClient = req.app.locals.discordBot?.client;
      sendDiscordDMToUser(req.db, botClient, challengerTeam.captain_id, { title: notifTitle, body: notifBody, url: matchUrl }, 'scrim_challenge');
    }

    logger.info('scrim.invite.responded', ctx(req, {
      event: 'scrim.invite.responded',
      matchId,
      response,
      challengedTeamId: match.challenged_team_id,
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('scrim.invite.respond_failed', ctx(req, { matchId, error: error.message }));
    res.status(500).json({ error: 'Failed to respond' });
  }
});

/**
 * PUT /api/scrims/match/:id/cancel
 * Captain (either team) - cancel a pending or accepted match.
 */
router.put('/match/:id/cancel', validate(IdParams, 'params'), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { id: matchId } = req.params;

  try {
    const mResult = await req.db.query(
      `SELECT match_id, challenger_team_id, challenged_team_id, game_id,
              match_type, scheduled_at, status, notes, request_id,
              created_by, created_at
       FROM scrim_match WHERE match_id = $1 AND status IN ('pending','accepted')`,
      [matchId]
    );
    if (mResult.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found or cannot be cancelled' });
    }

    const match = mResult.rows[0];
    const isChallengerCaptain = await requireCaptain(req.db, req.session.userId, match.challenger_team_id);
    const isChallengedCaptain = await requireCaptain(req.db, req.session.userId, match.challenged_team_id);

    if (!isChallengerCaptain && !isChallengedCaptain) {
      return res.status(403).json({ error: 'Only a captain of either team can cancel' });
    }

    await req.db.query(
      "UPDATE scrim_match SET status = 'cancelled' WHERE match_id = $1",
      [matchId]
    );

    logger.info('scrim.match.cancelled', ctx(req, {
      event: 'scrim.match.cancelled',
      matchId,
      challengerTeamId: match.challenger_team_id,
      challengedTeamId: match.challenged_team_id,
      prevStatus: match.status,
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('scrim.match.cancel_failed', ctx(req, { matchId, error: error.message }));
    res.status(500).json({ error: 'Failed to cancel match' });
  }
});

/**
 * POST /api/scrims/match/:id/result
 * Captain (either side) - submit a result for confirmation by the other team.
 * Match stays 'accepted'; result gets result_status='pending' until the other team confirms.
 */
router.post('/match/:id/result', validate(IdParams, 'params'), validate(ResultBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { id: matchId } = req.params;
  const { winner_team_id, score, notes } = req.body;

  try {
    const mResult = await req.db.query(
      `SELECT match_id, challenger_team_id, challenged_team_id, game_id,
              match_type, scheduled_at, status, notes, request_id,
              created_by, created_at
       FROM scrim_match WHERE match_id = $1 AND status = 'accepted'`,
      [matchId]
    );
    if (mResult.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found or not in accepted state' });
    }

    const match = mResult.rows[0];
    const isChallengerCaptain = await requireCaptain(req.db, req.session.userId, match.challenger_team_id);
    const isChallengedCaptain = await requireCaptain(req.db, req.session.userId, match.challenged_team_id);

    if (!isChallengerCaptain && !isChallengedCaptain) {
      return res.status(403).json({ error: 'Only a captain of either team can record results' });
    }

    if (winner_team_id !== null && winner_team_id !== undefined) {
      const winnerId = Number(winner_team_id);
      if (winnerId !== match.challenger_team_id && winnerId !== match.challenged_team_id) {
        return res.status(400).json({ error: 'Winner must be one of the two teams' });
      }
    }

    // Remove any previously disputed result, or reject if already pending/confirmed
    const existing = await req.db.query(
      'SELECT result_id, result_status FROM scrim_result WHERE match_id = $1',
      [matchId]
    );
    if (existing.rows.length > 0) {
      if (existing.rows[0].result_status === 'confirmed') {
        return res.status(409).json({ error: 'Result already confirmed' });
      }
      if (existing.rows[0].result_status === 'pending') {
        return res.status(409).json({ error: 'Result already submitted; waiting for confirmation' });
      }
      // disputed - allow overwrite
      await req.db.query('DELETE FROM scrim_result WHERE match_id = $1', [matchId]);
    }

    await req.db.query(
      `INSERT INTO scrim_result (match_id, winner_team_id, score, notes, recorded_by, result_status)
       VALUES ($1, $2, $3, $4, $5, 'pending')`,
      [matchId, winner_team_id || null, score || null, notes || null, req.session.userId]
    );

    logger.info('scrim.result.submitted', ctx(req, {
      event: 'scrim.result.submitted',
      matchId,
      winnerTeamId: winner_team_id ?? null,
      score: score ?? null,
    }));
    res.json({ success: true, message: 'Result submitted. Waiting for the other team to confirm.' });
  } catch (error) {
    logger.error('scrim.result.submit_failed', ctx(req, { matchId, error: error.message }));
    res.status(500).json({ error: 'Failed to record result' });
  }
});

/**
 * PUT /api/scrims/match/:id/confirm-result
 * Captain of the team that did NOT submit the result - confirm it.
 * Once confirmed, match becomes 'completed'.
 */
router.put('/match/:id/confirm-result', validate(IdParams, 'params'), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { id: matchId } = req.params;

  try {
    const mResult = await req.db.query(
      `SELECT sm.match_id, sm.match_type, sm.challenger_team_id, sm.challenged_team_id,
              sr.result_id, sr.recorded_by AS result_recorded_by, sr.result_status,
              sr.winner_team_id, sr.score,
              t1.team_name AS challenger_name, t1.captain_id AS challenger_captain_id,
              t2.team_name AS challenged_name, t2.captain_id AS challenged_captain_id,
              g.game_name
       FROM scrim_match sm
       JOIN scrim_result sr ON sr.match_id = sm.match_id
       JOIN team t1 ON t1.team_id = sm.challenger_team_id
       JOIN team t2 ON t2.team_id = sm.challenged_team_id
       LEFT JOIN game g ON g.game_id = sm.game_id
       WHERE sm.match_id = $1 AND sm.status = 'accepted' AND sr.result_status = 'pending'`,
      [matchId]
    );
    if (mResult.rows.length === 0) {
      return res.status(404).json({ error: 'No pending result found for this match' });
    }

    const match = mResult.rows[0];

    // The confirmer must be a captain of either team, but NOT the person who submitted
    if (match.result_recorded_by === req.session.userId) {
      return res.status(403).json({ error: 'You cannot confirm your own result submission' });
    }

    const isChallengerCaptain = await requireCaptain(req.db, req.session.userId, match.challenger_team_id);
    const isChallengedCaptain = await requireCaptain(req.db, req.session.userId, match.challenged_team_id);

    if (!isChallengerCaptain && !isChallengedCaptain) {
      return res.status(403).json({ error: 'Only a captain of either team can confirm' });
    }

    await req.db.query(
      `UPDATE scrim_result
       SET result_status = 'confirmed', confirmed_by = $1, confirmed_at = NOW()
       WHERE match_id = $2`,
      [req.session.userId, matchId]
    );

    await req.db.query(
      "UPDATE scrim_match SET status = 'completed' WHERE match_id = $1",
      [matchId]
    );

    // Notify both team captains of the confirmed result (in-app + Discord DM + email)
    const { match_type, challenger_name, challenged_name, winner_team_id: winnerId,
            score, challenger_captain_id, challenged_captain_id,
            challenger_team_id, challenged_team_id } = match;

    const matchUrl = `${process.env.PLATFORM_URL || ''}/scrims/match/${matchId}`;
    const botClient = req.app.locals.discordBot?.client;

    [
      { captainId: challenger_captain_id, teamId: challenger_team_id, opponentName: challenged_name },
      { captainId: challenged_captain_id, teamId: challenged_team_id, opponentName: challenger_name },
    ].forEach(({ captainId, teamId, opponentName }) => {
      if (!captainId) return;
      const isWin = winnerId == null ? null : Number(winnerId) === Number(teamId);
      const outcomeLabel = isWin === null ? 'drawn' : isWin ? 'won' : 'lost';
      const typeLabel = match_type === 'exhibition' ? 'Exhibition match' : 'Scrim';
      const notifTitle = `${typeLabel} result confirmed - you ${outcomeLabel}`;
      const notifBody = `Match vs ${opponentName}${score ? ` · ${score}` : ''} has been confirmed.`;

      req.db.query(
        `INSERT INTO notification (user_id, notification_type, title, body, link_url)
         VALUES ($1, 'scrim_result', $2, $3, $4)`,
        [captainId, notifTitle, notifBody, matchUrl]
      ).catch(() => {});
      sendDiscordDMToUser(req.db, botClient, captainId, { title: notifTitle, body: notifBody, url: matchUrl }, 'scrim_result');
      sendEmailIfPreferred(req.db, captainId, 'scrim_result', () =>
        buildScrimResultEmail({
          matchType: match_type,
          opponentName,
          gameName: match.game_name || null,
          scoreSummary: score || null,
          isWin,
          matchUrl,
        })
      );
    });

    logger.info('scrim.result.confirmed', ctx(req, {
      event: 'scrim.result.confirmed',
      matchId,
      matchType: match.match_type,
      winnerTeamId: match.winner_team_id ?? null,
      challengerTeamId: match.challenger_team_id,
      challengedTeamId: match.challenged_team_id,
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('scrim.result.confirm_failed', ctx(req, { matchId, error: error.message }));
    res.status(500).json({ error: 'Failed to confirm result' });
  }
});

/**
 * GET /api/scrims/match/:id
 * Authenticated member of either team - full match details with game history and computed score.
 */
router.get('/match/:id', validate(IdParams, 'params'), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { id: matchId } = req.params;

  try {
    const mResult = await req.db.query(
      `SELECT sm.match_id, sm.match_type, sm.scheduled_at, sm.status, sm.notes,
              sm.challenger_team_id, sm.challenged_team_id,
              sm.best_of, sm.confirm_mode, sm.create_discord_channels,
              sm.discord_category_id,
              sm.start_requested_at, sm.start_request_expires_at, sm.start_requested_by,
              t1.team_name AS challenger_name, t1.logo_url AS challenger_logo, t1.captain_id AS challenger_captain_id,
              t2.team_name AS challenged_name, t2.logo_url AS challenged_logo, t2.captain_id AS challenged_captain_id,
              u1.uni_name AS challenger_uni, u2.uni_name AS challenged_uni,
              g.game_id, g.game_name, g.image_url AS game_image_url,
              sr.result_id, sr.winner_team_id, sr.score, sr.notes AS result_notes,
              sr.result_status, sr.recorded_by AS result_recorded_by
       FROM scrim_match sm
       JOIN team t1 ON t1.team_id = sm.challenger_team_id
       JOIN team t2 ON t2.team_id = sm.challenged_team_id
       LEFT JOIN university u1 ON u1.uni_id = t1.uni_id
       LEFT JOIN university u2 ON u2.uni_id = t2.uni_id
       JOIN game g ON g.game_id = sm.game_id
       LEFT JOIN scrim_result sr ON sr.match_id = sm.match_id
       WHERE sm.match_id = $1`,
      [matchId]
    );

    if (mResult.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const match = mResult.rows[0];

    // Auth: user must be a member of either team
    const memberCheck = await req.db.query(
      `SELECT 1 FROM teamuser
       WHERE user_id = $1 AND team_id = ANY($2) AND is_active = TRUE`,
      [req.session.userId, [match.challenger_team_id, match.challenged_team_id]]
    );
    // Also allow captains (who may not be in teamuser)
    const captainCheck = await req.db.query(
      `SELECT 1 FROM team WHERE captain_id = $1 AND team_id = ANY($2)`,
      [req.session.userId, [match.challenger_team_id, match.challenged_team_id]]
    );

    if (memberCheck.rows.length === 0 && captainCheck.rows.length === 0) {
      return res.status(403).json({ error: 'You must be a member of one of the teams to view this match' });
    }

    // Fetch per-game results
    const gamesResult = await req.db.query(
      `SELECT sg.game_id, sg.game_number, sg.winner_team_id, sg.status,
              sg.submitted_at, sg.confirmed_at, sg.notes,
              sg.submitted_by, sg.confirmed_by
       FROM scrim_game sg
       WHERE sg.match_id = $1
       ORDER BY sg.game_number ASC`,
      [matchId]
    );

    const games = gamesResult.rows;

    // Compute score from confirmed games
    const confirmedGames = games.filter(g => g.status === 'confirmed');
    const challengerWins = confirmedGames.filter(g => g.winner_team_id === match.challenger_team_id).length;
    const challengedWins = confirmedGames.filter(g => g.winner_team_id === match.challenged_team_id).length;

    const winsNeeded = match.best_of ? Math.ceil(match.best_of / 2) : null;

    res.json({
      match,
      games,
      score: {
        challenger_wins: challengerWins,
        challenged_wins: challengedWins,
      },
      wins_needed: winsNeeded,
      match_complete: match.status === 'completed',
    });
  } catch (error) {
    logger.error('scrim.match.fetch_failed', ctx(req, { matchId, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch match' });
  }
});

/**
 * POST /api/scrims/match/:id/game
 * Captain (either team) - submit a per-game result.
 * For per_game confirm_mode, blocks submission if the last game is still pending confirmation.
 * Auto-completes the match if best_of winner is reached.
 */
router.post('/match/:id/game', validate(IdParams, 'params'), validate(GameResultBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { id: matchId } = req.params;
  const { winner_team_id, notes } = req.body;

  try {
    const mResult = await req.db.query(
      `SELECT match_id, challenger_team_id, challenged_team_id, best_of, confirm_mode, status
       FROM scrim_match WHERE match_id = $1 AND status = 'accepted'`,
      [matchId]
    );
    if (mResult.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found or not in progress' });
    }

    const match = mResult.rows[0];
    const isChallengerCaptain = await requireCaptain(req.db, req.session.userId, match.challenger_team_id);
    const isChallengedCaptain = await requireCaptain(req.db, req.session.userId, match.challenged_team_id);

    if (!isChallengerCaptain && !isChallengedCaptain) {
      return res.status(403).json({ error: 'Only a captain of either team can submit game results' });
    }

    if (winner_team_id !== null && winner_team_id !== undefined) {
      const wid = Number(winner_team_id);
      if (wid !== match.challenger_team_id && wid !== match.challenged_team_id) {
        return res.status(400).json({ error: 'Winner must be one of the two teams in this match' });
      }
    }

    // For per_game mode: block submission if last game is pending confirmation
    if (match.confirm_mode === 'per_game') {
      const pendingGame = await req.db.query(
        `SELECT game_id FROM scrim_game WHERE match_id = $1 AND status = 'pending' ORDER BY game_number DESC LIMIT 1`,
        [matchId]
      );
      if (pendingGame.rows.length > 0) {
        return res.status(409).json({ error: 'The previous game result must be confirmed before submitting the next' });
      }
    }

    // Auto-increment game number
    const lastGame = await req.db.query(
      'SELECT COALESCE(MAX(game_number), 0) AS last_num FROM scrim_game WHERE match_id = $1',
      [matchId]
    );
    const gameNumber = Number(lastGame.rows[0].last_num) + 1;

    const insertedGame = await req.db.query(
      `INSERT INTO scrim_game (match_id, game_number, winner_team_id, submitted_by, notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING game_id`,
      [matchId, gameNumber, winner_team_id || null, req.session.userId, notes || null]
    );

    const newGameId = insertedGame.rows[0].game_id;

    // Check if best_of winner has been reached (using confirmed games only)
    if (match.best_of) {
      const winsNeeded = Math.ceil(match.best_of / 2);
      const confirmedGames = await req.db.query(
        `SELECT winner_team_id FROM scrim_game WHERE match_id = $1 AND status = 'confirmed'`,
        [matchId]
      );
      const challengerWins = confirmedGames.rows.filter(g => g.winner_team_id === match.challenger_team_id).length;
      const challengedWins = confirmedGames.rows.filter(g => g.winner_team_id === match.challenged_team_id).length;

      if (challengerWins >= winsNeeded || challengedWins >= winsNeeded) {
        const matchWinner = challengerWins >= winsNeeded ? match.challenger_team_id : match.challenged_team_id;
        await req.db.query(
          `INSERT INTO scrim_result (match_id, winner_team_id, score, recorded_by, result_status)
           VALUES ($1, $2, $3, $4, 'confirmed')
           ON CONFLICT (match_id) DO UPDATE
           SET winner_team_id = EXCLUDED.winner_team_id, score = EXCLUDED.score,
               result_status = 'confirmed', confirmed_at = NOW()`,
          [matchId, matchWinner,
           `${challengerWins}-${challengedWins}`,
           req.session.userId]
        );
        await req.db.query(
          "UPDATE scrim_match SET status = 'completed' WHERE match_id = $1",
          [matchId]
        );
        req.app.locals.discordBot?.getFeature?.('scrimAutomation')?.deleteScrimChannels(Number(matchId));
        logger.info('scrim.match.autocompleted', ctx(req, { event: 'scrim.match.autocompleted', matchId, matchWinner }));
      }
    }

    logger.info('scrim.game.submitted', ctx(req, {
      event: 'scrim.game.submitted', matchId, gameNumber, winnerTeamId: winner_team_id ?? null,
    }));
    res.json({ success: true, game_id: newGameId, game_number: gameNumber });
  } catch (error) {
    logger.error('scrim.game.submit_failed', ctx(req, { matchId, error: error.message }));
    res.status(500).json({ error: 'Failed to submit game result' });
  }
});

/**
 * PUT /api/scrims/match/:id/game/:game_id/confirm
 * Opposing captain - confirm a pending game result.
 */
router.put('/match/:id/game/:game_id/confirm', validate(MatchGameParams, 'params'), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { id: matchId, game_id: gameId } = req.params;

  try {
    const gResult = await req.db.query(
      `SELECT sg.*, sm.challenger_team_id, sm.challenged_team_id, sm.best_of, sm.status AS match_status
       FROM scrim_game sg
       JOIN scrim_match sm ON sm.match_id = sg.match_id
       WHERE sg.game_id = $1 AND sg.match_id = $2 AND sg.status = 'pending'`,
      [gameId, matchId]
    );
    if (gResult.rows.length === 0) {
      return res.status(404).json({ error: 'Pending game result not found' });
    }

    const game = gResult.rows[0];

    if (game.submitted_by === req.session.userId) {
      return res.status(403).json({ error: 'You cannot confirm your own game submission' });
    }

    const isChallengerCaptain = await requireCaptain(req.db, req.session.userId, game.challenger_team_id);
    const isChallengedCaptain = await requireCaptain(req.db, req.session.userId, game.challenged_team_id);

    if (!isChallengerCaptain && !isChallengedCaptain) {
      return res.status(403).json({ error: 'Only a captain of either team can confirm' });
    }

    await req.db.query(
      `UPDATE scrim_game SET status = 'confirmed', confirmed_by = $1, confirmed_at = NOW()
       WHERE game_id = $2`,
      [req.session.userId, gameId]
    );

    // Check if best_of winner reached now that this game is confirmed
    if (game.best_of && game.match_status === 'accepted') {
      const winsNeeded = Math.ceil(game.best_of / 2);
      const confirmedGames = await req.db.query(
        `SELECT winner_team_id FROM scrim_game WHERE match_id = $1 AND status = 'confirmed'`,
        [matchId]
      );
      const challengerWins = confirmedGames.rows.filter(g => g.winner_team_id === game.challenger_team_id).length;
      const challengedWins = confirmedGames.rows.filter(g => g.winner_team_id === game.challenged_team_id).length;

      if (challengerWins >= winsNeeded || challengedWins >= winsNeeded) {
        const matchWinner = challengerWins >= winsNeeded ? game.challenger_team_id : game.challenged_team_id;
        await req.db.query(
          `INSERT INTO scrim_result (match_id, winner_team_id, score, recorded_by, result_status, confirmed_by, confirmed_at)
           VALUES ($1, $2, $3, $4, 'confirmed', $4, NOW())
           ON CONFLICT (match_id) DO UPDATE
           SET winner_team_id = EXCLUDED.winner_team_id, score = EXCLUDED.score,
               result_status = 'confirmed', confirmed_by = EXCLUDED.confirmed_by, confirmed_at = NOW()`,
          [matchId, matchWinner, `${challengerWins}-${challengedWins}`, req.session.userId]
        );
        await req.db.query(
          "UPDATE scrim_match SET status = 'completed' WHERE match_id = $1",
          [matchId]
        );
        req.app.locals.discordBot?.getFeature?.('scrimAutomation')?.deleteScrimChannels(Number(matchId));
      }
    }

    logger.info('scrim.game.confirmed', ctx(req, { event: 'scrim.game.confirmed', matchId, gameId }));
    res.json({ success: true });
  } catch (error) {
    logger.error('scrim.game.confirm_failed', ctx(req, { matchId, gameId, error: error.message }));
    res.status(500).json({ error: 'Failed to confirm game result' });
  }
});

/**
 * PUT /api/scrims/match/:id/game/:game_id/dispute
 * Opposing captain - dispute a pending game result (deletes it so either team can resubmit).
 */
router.put('/match/:id/game/:game_id/dispute', validate(MatchGameParams, 'params'), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { id: matchId, game_id: gameId } = req.params;

  try {
    const gResult = await req.db.query(
      `SELECT sg.*, sm.challenger_team_id, sm.challenged_team_id
       FROM scrim_game sg
       JOIN scrim_match sm ON sm.match_id = sg.match_id
       WHERE sg.game_id = $1 AND sg.match_id = $2 AND sg.status = 'pending'`,
      [gameId, matchId]
    );
    if (gResult.rows.length === 0) {
      return res.status(404).json({ error: 'Pending game result not found' });
    }

    const game = gResult.rows[0];

    if (game.submitted_by === req.session.userId) {
      return res.status(403).json({ error: 'You cannot dispute your own game submission' });
    }

    const isChallengerCaptain = await requireCaptain(req.db, req.session.userId, game.challenger_team_id);
    const isChallengedCaptain = await requireCaptain(req.db, req.session.userId, game.challenged_team_id);

    if (!isChallengerCaptain && !isChallengedCaptain) {
      return res.status(403).json({ error: 'Only a captain of either team can dispute' });
    }

    await req.db.query('DELETE FROM scrim_game WHERE game_id = $1', [gameId]);

    logger.warn('scrim.game.disputed', ctx(req, { event: 'scrim.game.disputed', matchId, gameId }));
    res.json({ success: true });
  } catch (error) {
    logger.error('scrim.game.dispute_failed', ctx(req, { matchId, gameId, error: error.message }));
    res.status(500).json({ error: 'Failed to dispute game result' });
  }
});

/**
 * PUT /api/scrims/match/:id/dispute-result
 * Captain of the team that did NOT submit - dispute and clear the pending result.
 * Either team can then resubmit.
 */
router.put('/match/:id/dispute-result', validate(IdParams, 'params'), validate(DisputeBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { id: matchId } = req.params;
  const { reason, notify_admins } = req.body;

  try {
    const mResult = await req.db.query(
      `SELECT sm.*, sr.recorded_by AS result_recorded_by, sr.result_status
       FROM scrim_match sm
       JOIN scrim_result sr ON sr.match_id = sm.match_id
       WHERE sm.match_id = $1 AND sm.status = 'accepted' AND sr.result_status = 'pending'`,
      [matchId]
    );
    if (mResult.rows.length === 0) {
      return res.status(404).json({ error: 'No pending result found' });
    }

    const match = mResult.rows[0];

    if (match.result_recorded_by === req.session.userId) {
      return res.status(403).json({ error: 'You cannot dispute your own result submission' });
    }

    const isChallengerCaptain = await requireCaptain(req.db, req.session.userId, match.challenger_team_id);
    const isChallengedCaptain = await requireCaptain(req.db, req.session.userId, match.challenged_team_id);

    if (!isChallengerCaptain && !isChallengedCaptain) {
      return res.status(403).json({ error: 'Only a captain of either team can dispute' });
    }

    // Fetch team names for notifications
    const teamNames = await req.db.query(
      `SELECT t1.team_name AS challenger_name, t2.team_name AS challenged_name
       FROM team t1, team t2
       WHERE t1.team_id = $1 AND t2.team_id = $2`,
      [match.challenger_team_id, match.challenged_team_id]
    );
    const { challenger_name, challenged_name } = teamNames.rows[0] || {};
    const baseUrl = process.env.PLATFORM_URL || '';
    const matchUrl = `${baseUrl}/scrims/match/${matchId}`;

    // Record the dispute before deleting the result
    await req.db.query(
      `INSERT INTO scrim_dispute (match_id, disputed_by, reason) VALUES ($1, $2, $3)`,
      [matchId, req.session.userId, reason || null]
    );

    // Delete the result so either side can resubmit
    await req.db.query('DELETE FROM scrim_result WHERE match_id = $1', [matchId]);

    // Notify the captain who submitted the result
    const disputerName = isChallengerCaptain ? challenger_name : challenged_name;
    const submitterNotifTitle = `Result disputed: ${challenger_name || 'Team A'} vs ${challenged_name || 'Team B'}`;
    const submitterNotifBody = reason
      ? `${disputerName} disputed your result submission. Reason: ${reason}`
      : `${disputerName} disputed your result submission. Either team can now resubmit.`;
    await req.db.query(
      `INSERT INTO notification (user_id, notification_type, title, body, link_url)
       VALUES ($1, 'scrim_challenge', $2, $3, $4)`,
      [match.result_recorded_by, submitterNotifTitle, submitterNotifBody, matchUrl]
    );
    const botClient = req.app.locals.discordBot?.client;
    sendDiscordDMToUser(req.db, botClient, match.result_recorded_by, { title: submitterNotifTitle, body: submitterNotifBody, url: matchUrl }, 'scrim_challenge');

    // Optionally notify platform admins
    if (notify_admins) {
      const adminResult = await req.db.query(`SELECT user_id FROM "User" WHERE is_platform_admin = TRUE`);
      if (adminResult.rows.length > 0) {
        const adminNotifTitle = `Result dispute: ${challenger_name || 'Team A'} vs ${challenged_name || 'Team B'}`;
        const adminNotifBody = reason
          ? `Match #${matchId} result disputed. Reason: ${reason}`
          : `Match #${matchId} result disputed. No reason given.`;
        await Promise.all(adminResult.rows.map(admin =>
          req.db.query(
            `INSERT INTO notification (user_id, notification_type, title, body, link_url)
             VALUES ($1, 'system', $2, $3, $4)`,
            [admin.user_id, adminNotifTitle, adminNotifBody, matchUrl]
          )
        ));
      }
    }

    logger.warn('scrim.result.disputed', ctx(req, {
      event: 'scrim.result.disputed',
      matchId,
      challengerTeamId: match.challenger_team_id,
      challengedTeamId: match.challenged_team_id,
      originalSubmittedBy: match.result_recorded_by,
      reason: reason || null,
      notifyAdmins: notify_admins,
    }));

    const configResult = await req.db.query(
      `SELECT value FROM platform_config WHERE key = 'support_server_invite' LIMIT 1`
    );
    const supportUrl = configResult.rows[0]?.value || null;
    res.json({ success: true, message: 'Result disputed. Either team can now resubmit.', support_url: supportUrl });
  } catch (error) {
    logger.error('scrim.result.dispute_failed', ctx(req, { matchId, error: error.message }));
    res.status(500).json({ error: 'Failed to dispute result' });
  }
});

/**
 * POST /api/scrims/match/:id/request-start
 * Either captain - sends a "ready to start" notification to the other team's captain.
 * Stores a 5-minute expiry; the other captain must confirm before it lapses.
 * The request can be re-sent after the previous one expires.
 */
router.post('/match/:id/request-start', validate(IdParams, 'params'), requireAuth, async (req, res) => {
  const { id: matchId } = req.params;

  try {
    const mResult = await req.db.query(
      `SELECT sm.match_id, sm.challenger_team_id, sm.challenged_team_id, sm.match_type,
              sm.create_discord_channels,
              sm.start_requested_at, sm.start_request_expires_at, sm.discord_category_id,
              t1.team_name AS challenger_name, t1.captain_id AS challenger_captain_id,
              t2.team_name AS challenged_name, t2.captain_id AS challenged_captain_id
       FROM scrim_match sm
       JOIN team t1 ON t1.team_id = sm.challenger_team_id
       JOIN team t2 ON t2.team_id = sm.challenged_team_id
       WHERE sm.match_id = $1 AND sm.status = 'accepted'`,
      [matchId]
    );
    if (mResult.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found or not in accepted state' });
    }

    const match = mResult.rows[0];

    // If discord channels are disabled, start is not applicable
    if (!match.create_discord_channels) {
      return res.status(400).json({ error: 'Discord channels are disabled for this match' });
    }

    // If channels already exist, no need to start again
    if (match.discord_category_id) {
      return res.status(409).json({ error: 'Discord channels have already been created for this match' });
    }

    const isChallengerCaptain = await requireCaptain(req.db, req.session.userId, match.challenger_team_id);
    const isChallengedCaptain = await requireCaptain(req.db, req.session.userId, match.challenged_team_id);

    if (!isChallengerCaptain && !isChallengedCaptain) {
      return res.status(403).json({ error: 'Only a captain of either team can request to start' });
    }

    // Block if a non-expired request already exists from either side
    if (match.start_request_expires_at && new Date(match.start_request_expires_at) > new Date()) {
      return res.status(409).json({ error: 'A start request is already pending. Wait for it to expire or the opponent to confirm.' });
    }

    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    await req.db.query(
      `UPDATE scrim_match
       SET start_requested_at = NOW(), start_request_expires_at = $1, start_requested_by = $2
       WHERE match_id = $3`,
      [expiresAt, req.session.userId, matchId]
    );

    // Notify the OTHER team's captain
    const requesterIsChallengerCaptain = isChallengerCaptain;
    const otherCaptainId = requesterIsChallengerCaptain ? match.challenged_captain_id : match.challenger_captain_id;
    const requesterTeamName = requesterIsChallengerCaptain ? match.challenger_name : match.challenged_name;
    const matchTypeLabel = match.match_type === 'exhibition' ? 'Exhibition match' : 'Scrim';
    const matchUrl = `${process.env.PLATFORM_URL || ''}/scrims/match/${matchId}`;

    if (otherCaptainId) {
      const notifTitle = `${requesterTeamName} wants to start the ${matchTypeLabel.toLowerCase()}`;
      const notifBody = `${requesterTeamName} is ready to start. Confirm within 5 minutes to create the Discord voice channels.`;

      await req.db.query(
        `INSERT INTO notification (user_id, notification_type, title, body, link_url)
         VALUES ($1, 'scrim_start_request', $2, $3, $4)`,
        [otherCaptainId, notifTitle, notifBody, matchUrl]
      );

      const botClient = req.app.locals.discordBot?.client;
      sendDiscordDMToUser(req.db, botClient, otherCaptainId, { title: notifTitle, body: notifBody, url: matchUrl }, 'scrim_start_request');
    }

    logger.info('scrim.start.requested', ctx(req, { event: 'scrim.start.requested', matchId, requestedBy: req.session.userId }));
    res.json({ success: true, expires_at: expiresAt });
  } catch (error) {
    logger.error('scrim.start.request_failed', ctx(req, { matchId, error: error.message }));
    res.status(500).json({ error: 'Failed to request match start' });
  }
});

/**
 * POST /api/scrims/match/:id/confirm-start
 * The OTHER captain (not the requester) - confirms the start request, triggering Discord channel creation.
 */
router.post('/match/:id/confirm-start', validate(IdParams, 'params'), requireAuth, async (req, res) => {
  const { id: matchId } = req.params;

  try {
    const mResult = await req.db.query(
      `SELECT sm.match_id, sm.challenger_team_id, sm.challenged_team_id, sm.match_type,
              sm.create_discord_channels, sm.discord_category_id,
              sm.start_requested_at, sm.start_request_expires_at, sm.start_requested_by,
              t1.team_name AS challenger_name, t1.uni_id AS challenger_uni_id,
              t2.team_name AS challenged_name, t2.uni_id AS challenged_uni_id,
              g.game_name
       FROM scrim_match sm
       JOIN team t1 ON t1.team_id = sm.challenger_team_id
       JOIN team t2 ON t2.team_id = sm.challenged_team_id
       JOIN game g ON g.game_id = sm.game_id
       WHERE sm.match_id = $1 AND sm.status = 'accepted'`,
      [matchId]
    );
    if (mResult.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found or not in accepted state' });
    }

    const match = mResult.rows[0];

    if (!match.start_requested_at) {
      return res.status(400).json({ error: 'No start request is pending for this match' });
    }

    if (new Date(match.start_request_expires_at) <= new Date()) {
      // Clear the expired request so the UI shows the correct state
      await req.db.query(
        `UPDATE scrim_match SET start_requested_at = NULL, start_request_expires_at = NULL, start_requested_by = NULL WHERE match_id = $1`,
        [matchId]
      );
      return res.status(410).json({ error: 'Start request has expired. The host can send a new request.' });
    }

    if (match.discord_category_id) {
      return res.status(409).json({ error: 'Discord channels have already been created' });
    }

    const isChallengerCaptain = await requireCaptain(req.db, req.session.userId, match.challenger_team_id);
    const isChallengedCaptain = await requireCaptain(req.db, req.session.userId, match.challenged_team_id);

    if (!isChallengerCaptain && !isChallengedCaptain) {
      return res.status(403).json({ error: 'Only a captain of either team can confirm start' });
    }

    // The confirmer must NOT be the requester
    if (match.start_requested_by === req.session.userId) {
      return res.status(403).json({ error: 'You cannot confirm your own start request' });
    }

    // Clear start request fields
    await req.db.query(
      `UPDATE scrim_match SET start_requested_at = NULL, start_request_expires_at = NULL, start_requested_by = NULL WHERE match_id = $1`,
      [matchId]
    );

    // Create Discord channels (fire-and-forget)
    const scrimAutomation = req.app.locals.discordBot?.getFeature?.('scrimAutomation');
    if (scrimAutomation) {
      scrimAutomation.createScrimChannels({
        matchId: Number(matchId),
        team1Id: match.challenger_team_id, team2Id: match.challenged_team_id,
        team1Name: match.challenger_name, team2Name: match.challenged_name,
        team1UniId: match.challenger_uni_id, team2UniId: match.challenged_uni_id,
        gameName: match.game_name,
      }).catch(err => logger.warn('scrim.channels.create_failed', { matchId, error: err.message }));
    }

    logger.info('scrim.start.confirmed', ctx(req, { event: 'scrim.start.confirmed', matchId, confirmedBy: req.session.userId }));
    res.json({ success: true });
  } catch (error) {
    logger.error('scrim.start.confirm_failed', ctx(req, { matchId, error: error.message }));
    res.status(500).json({ error: 'Failed to confirm match start' });
  }
});

/**
 * POST /api/scrims/match/:id/cancel-start
 * Either captain - cancels a pending start request (the requester withdraws, or opponent declines).
 * The requester can send a new request afterwards.
 */
router.post('/match/:id/cancel-start', validate(IdParams, 'params'), requireAuth, async (req, res) => {
  const { id: matchId } = req.params;

  try {
    const mResult = await req.db.query(
      `SELECT match_id, challenger_team_id, challenged_team_id, start_requested_at, start_requested_by
       FROM scrim_match WHERE match_id = $1 AND status = 'accepted'`,
      [matchId]
    );
    if (mResult.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const match = mResult.rows[0];
    if (!match.start_requested_at) {
      return res.status(400).json({ error: 'No active start request to cancel' });
    }

    const isChallengerCaptain = await requireCaptain(req.db, req.session.userId, match.challenger_team_id);
    const isChallengedCaptain = await requireCaptain(req.db, req.session.userId, match.challenged_team_id);

    if (!isChallengerCaptain && !isChallengedCaptain) {
      return res.status(403).json({ error: 'Only a captain of either team can cancel a start request' });
    }

    await req.db.query(
      `UPDATE scrim_match SET start_requested_at = NULL, start_request_expires_at = NULL, start_requested_by = NULL WHERE match_id = $1`,
      [matchId]
    );

    logger.info('scrim.start.cancelled', ctx(req, { event: 'scrim.start.cancelled', matchId, cancelledBy: req.session.userId }));
    res.json({ success: true });
  } catch (error) {
    logger.error('scrim.start.cancel_failed', ctx(req, { matchId, error: error.message }));
    res.status(500).json({ error: 'Failed to cancel start request' });
  }
});

export default router;
