import express from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';
import { sanitizeText } from '../utils/sanitize.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ── Team logo upload ──────────────────────────────────────────────────────────
const uploadsDir = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.join(__dirname, '../public/uploads');

const teamLogoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `team-logo-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});
const teamLogoUpload = multer({
  storage: teamLogoStorage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/\.(jpeg|jpg|png|webp)$/.test(path.extname(file.originalname).toLowerCase()) &&
        /^image\//.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only jpeg, jpg, png, or webp files are allowed'));
    }
  },
});

const router = express.Router();

const reportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many reports submitted, please try again later.' },
});

/**
 * GET /api/teams/:team_id
 * Public: team info + roster + exhibition results.
 * Members additionally receive scrim history.
 */
router.get('/:team_id', async (req, res) => {
  const teamId = parseInt(req.params.team_id, 10);
  if (isNaN(teamId)) return res.status(400).json({ error: 'Invalid team id' });

  const userId = req.session?.userId || null;

  try {
    // ── Team core info ─────────────────────────────────────────────────────
    const teamRes = await req.db.query(
      `SELECT
         t.team_id, t.team_name, t.team_type, t.team_rating, t.captain_id,
         t.nse_link, t.nuel_link, t.logo_url, t.description,
         g.game_id, g.game_name, g.image_url AS game_image_url,
         u.uni_id, u.uni_name, u.society_name, u.url_slug AS uni_slug,
         cap.display_name AS captain_name, cap.username AS captain_username, cap.avatar_url AS captain_avatar
       FROM team t
       JOIN game g ON g.game_id = t.game_id
       JOIN university u ON u.uni_id = t.uni_id
       LEFT JOIN "User" cap ON cap.user_id = t.captain_id
       WHERE t.team_id = $1`,
      [teamId]
    );
    if (!teamRes.rows[0]) return res.status(404).json({ error: 'Team not found' });
    const team = teamRes.rows[0];

    // ── Roster ─────────────────────────────────────────────────────────────
    const rosterRes = await req.db.query(
      `SELECT
         tu.user_id, mu.username, mu.display_name, mu.avatar_url,
         tu.player_role, tu.is_active,
         (tu.user_id = t.captain_id) AS is_captain,
         mu.is_premium, mu.is_deleted
       FROM teamuser tu
       JOIN "User" mu ON mu.user_id = tu.user_id
       JOIN team t ON t.team_id = tu.team_id
       WHERE tu.team_id = $1 AND tu.is_active = TRUE
       ORDER BY is_captain DESC, mu.display_name ASC`,
      [teamId]
    );

    // ── Is current user a member? ──────────────────────────────────────────
    const isMember = userId
      ? rosterRes.rows.some(r => r.user_id === userId)
      : false;

    // ── Exhibition results (confirmed, public) ─────────────────────────────
    const exhibitionRes = await req.db.query(
      `SELECT
         sm.match_id, sm.match_type, sm.scheduled_at,
         sm.challenger_team_id, sm.challenged_team_id,
         t1.team_name AS challenger_name, t2.team_name AS challenged_name,
         u1.uni_name AS challenger_uni, u2.uni_name AS challenged_uni,
         g.game_name, g.image_url AS game_image_url,
         sr.winner_team_id, sr.score, sr.notes AS result_notes
       FROM scrim_match sm
       JOIN scrim_result sr ON sr.match_id = sm.match_id
       JOIN team t1 ON t1.team_id = sm.challenger_team_id
       JOIN team t2 ON t2.team_id = sm.challenged_team_id
       JOIN university u1 ON u1.uni_id = t1.uni_id
       JOIN university u2 ON u2.uni_id = t2.uni_id
       JOIN game g ON g.game_id = sm.game_id
       WHERE sm.match_type = 'exhibition'
         AND sr.result_status = 'confirmed'
         AND (sm.challenger_team_id = $1 OR sm.challenged_team_id = $1)
       ORDER BY sm.scheduled_at DESC NULLS LAST
       LIMIT 20`,
      [teamId]
    );

    // ── Achievements (public, linked to this team) ────────────────────────
    const achievementsRes = await req.db.query(
      `SELECT
         a.achievement_id, a.competition, a.placement, a.season, a.team_name, a.link_url,
         g.game_id, g.game_name, g.image_url AS game_image_url
       FROM universityachievement a
       LEFT JOIN game g ON g.game_id = a.game_id
       WHERE a.team_id = $1 AND a.is_visible = TRUE
       ORDER BY a.display_order ASC, a.achievement_id DESC`,
      [teamId]
    );

    // ── Scrim history (members only) ───────────────────────────────────────
    let scrims = [];
    if (isMember) {
      const scrimRes = await req.db.query(
        `SELECT
           sm.match_id, sm.match_type, sm.scheduled_at, sm.status,
           sm.challenger_team_id, sm.challenged_team_id,
           t1.team_name AS challenger_name, t2.team_name AS challenged_name,
           u1.uni_name AS challenger_uni, u2.uni_name AS challenged_uni,
           g.game_name, g.image_url AS game_image_url,
           sr.winner_team_id, sr.score, sr.result_status
         FROM scrim_match sm
         JOIN team t1 ON t1.team_id = sm.challenger_team_id
         JOIN team t2 ON t2.team_id = sm.challenged_team_id
         JOIN university u1 ON u1.uni_id = t1.uni_id
         JOIN university u2 ON u2.uni_id = t2.uni_id
         JOIN game g ON g.game_id = sm.game_id
         LEFT JOIN scrim_result sr ON sr.match_id = sm.match_id
         WHERE sm.match_type = 'scrim'
           AND (sm.challenger_team_id = $1 OR sm.challenged_team_id = $1)
         ORDER BY sm.scheduled_at DESC NULLS LAST
         LIMIT 20`,
        [teamId]
      );
      scrims = scrimRes.rows;
    }

    res.json({
      team,
      roster: rosterRes.rows,
      achievements: achievementsRes.rows,
      exhibition_results: exhibitionRes.rows,
      scrim_history: scrims,
      is_member: isMember,
    });
  } catch (error) {
    logger.error('teams.fetch_failed', ctx(req, { event: 'teams.fetch_failed', teamId: req.params.team_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch team' });
  }
});

// ── Captain-only helpers ──────────────────────────────────────────────────────
async function requireCaptain(req, res) {
  if (!req.session?.userId) {
    res.status(401).json({ error: 'Not authenticated' });
    return false;
  }
  const teamId = parseInt(req.params.team_id, 10);
  if (isNaN(teamId)) {
    res.status(400).json({ error: 'Invalid team id' });
    return false;
  }
  const check = await req.db.query(
    'SELECT captain_id FROM team WHERE team_id = $1',
    [teamId]
  );
  if (!check.rows[0]) {
    res.status(404).json({ error: 'Team not found' });
    return false;
  }
  if (check.rows[0].captain_id !== req.session.userId) {
    res.status(403).json({ error: 'Only the team captain can do this' });
    return false;
  }
  return true;
}

/**
 * POST /api/teams/:team_id/logo
 * Captain only. Upload a team logo image.
 */
router.post('/:team_id/logo', (req, res, next) => {
  teamLogoUpload.single('logo')(req, res, err => {
    if (err) return res.status(400).json({ error: err.message });
    next();
  });
}, async (req, res) => {
  if (!(await requireCaptain(req, res))) return;
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const teamId = parseInt(req.params.team_id, 10);
  const url = `/public/uploads/${req.file.filename}`;
  try {
    await req.db.query('UPDATE team SET logo_url = $1 WHERE team_id = $2', [url, teamId]);
    res.json({ success: true, logo_url: url });
  } catch (err) {
    logger.error('teams.logo.save_failed', ctx(req, { event: 'teams.logo.save_failed', teamId: req.params.team_id, error: err.message }));
    res.status(500).json({ error: 'Failed to save logo' });
  }
});

/**
 * DELETE /api/teams/:team_id/logo
 * Captain only. Remove the team logo.
 */
router.delete('/:team_id/logo', async (req, res) => {
  if (!(await requireCaptain(req, res))) return;
  const teamId = parseInt(req.params.team_id, 10);
  try {
    await req.db.query('UPDATE team SET logo_url = NULL WHERE team_id = $1', [teamId]);
    res.json({ success: true });
  } catch (err) {
    logger.error('teams.logo.remove_failed', ctx(req, { event: 'teams.logo.remove_failed', teamId: req.params.team_id, error: err.message }));
    res.status(500).json({ error: 'Failed to remove logo' });
  }
});

/**
 * PUT /api/teams/:team_id/description
 * Captain only. Update the team description (max 500 chars).
 */
router.put('/:team_id/description', async (req, res) => {
  if (!(await requireCaptain(req, res))) return;
  const teamId = parseInt(req.params.team_id, 10);
  const description = req.body.description !== undefined ? sanitizeText(req.body.description) : undefined;
  if (description !== null && description !== undefined) {
    const str = String(description).trim();
    if (str.length > 500) {
      return res.status(400).json({ error: 'Description must be 500 characters or fewer' });
    }
  }
  try {
    const value = description ? String(description).trim() || null : null;
    await req.db.query('UPDATE team SET description = $1 WHERE team_id = $2', [value, teamId]);
    res.json({ success: true, description: value });
  } catch (err) {
    logger.error('teams.description.update_failed', ctx(req, { event: 'teams.description.update_failed', teamId: req.params.team_id, error: err.message }));
    res.status(500).json({ error: 'Failed to update description' });
  }
});

/**
 * POST /api/teams/:team_id/report
 * Auth required. Submit a report for a team.
 */
router.post('/:team_id/report', reportLimiter, async (req, res) => {
  if (!req.session?.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  const teamId = parseInt(req.params.team_id, 10);
  if (isNaN(teamId)) return res.status(400).json({ error: 'Invalid team id' });

  const { reason, description } = req.body;
  const VALID_REASONS = ['harassment', 'spam', 'inappropriate_content', 'impersonation', 'other'];
  if (!reason || !VALID_REASONS.includes(reason)) {
    return res.status(400).json({ error: 'Invalid reason' });
  }
  if (description && typeof description === 'string' && description.length > 1000) {
    return res.status(400).json({ error: 'Description must be 1000 characters or fewer' });
  }

  try {
    const teamCheck = await req.db.query('SELECT team_id FROM team WHERE team_id = $1', [teamId]);
    if (!teamCheck.rows.length) return res.status(404).json({ error: 'Team not found' });

    await req.db.query(
      `INSERT INTO platform_report (report_type, target_id, reported_by, reason, description)
       VALUES ('team', $1, $2, $3, $4)`,
      [teamId, req.session.userId, reason, description || null]
    );
    res.json({ success: true });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: "You've already reported this team - we're looking into it!" });
    }
    logger.error('teams.report.submit_failed', ctx(req, { event: 'teams.report.submit_failed', teamId: req.params.team_id, error: error.message }));
    res.status(500).json({ error: 'Failed to submit report' });
  }
});

export default router;
