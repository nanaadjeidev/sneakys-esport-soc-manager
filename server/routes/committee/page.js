/**
 * Committee Page Routes
 *
 * Page builder: config, sections, achievements, events (page-scoped), articles, image upload
 * Mounted via server/routes/committee.js
 */

import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { requirePermission, hasPermission } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { logCommitteeAction, ACTION_TYPES, TARGET_TYPES } from '../../utils/auditLog.js';
import { sanitizeText } from '../../utils/sanitize.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.join(__dirname, '../../public/uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `img-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});
const imageUpload = multer({
  storage: imageStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/jpeg|jpg|png|gif|webp/.test(path.extname(file.originalname).toLowerCase()) &&
        /image/.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});

const router = express.Router({ mergeParams: true });

// --- Schemas ---
const UniIdParams = z.object({ uni_id: z.coerce.number().int().positive() });

/**
 * Slugify a string for use as article slug
 */
function slugify(text, max = 100) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, max);
}

/**
 * GET /api/committee/:uni_id/page/config
 */
router.get('/page/config', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    // Any active committee member can read page config (needed to check is_premium)
    const memberCheck = await req.db.query(
      `SELECT 1 FROM UserCommitteeRole ucr
       JOIN CommitteeRole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE`,
      [req.session.userId, uni_id]
    );
    if (memberCheck.rows.length === 0) return res.status(403).json({ error: 'Insufficient permissions' });
    const cfgRes = await req.db.query(`SELECT * FROM universitypageconfig WHERE uni_id = $1`, [uni_id]);
    const uniRes = await req.db.query(`SELECT is_premium FROM University WHERE uni_id = $1`, [uni_id]);
    res.json({ config: cfgRes.rows[0] || null, is_premium: uniRes.rows[0]?.is_premium || false });
  } catch (error) {
    logger.error('committee.page.fetch_config_failed', ctx(req, { event: 'committee.page.fetch_config_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * PUT /api/committee/:uni_id/page/config
 */
router.put('/page/config', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const { hero_title, hero_subtitle, hero_image_url, hero_focal_x, hero_focal_y, about_text, accent_color, bg_color, card_color, text_color, discord_widget_url, left_sidebar_width, right_sidebar_width, social_links, teams_visibility, show_public_member_list } = req.body;
    const result = await req.db.query(
      `INSERT INTO universitypageconfig (uni_id, hero_title, hero_subtitle, hero_image_url, hero_focal_x, hero_focal_y, about_text, accent_color, bg_color, card_color, text_color, discord_widget_url, left_sidebar_width, right_sidebar_width, social_links, teams_visibility, show_public_member_list)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
       ON CONFLICT (uni_id) DO UPDATE SET
         hero_title = EXCLUDED.hero_title, hero_subtitle = EXCLUDED.hero_subtitle,
         hero_image_url = EXCLUDED.hero_image_url, hero_focal_x = EXCLUDED.hero_focal_x,
         hero_focal_y = EXCLUDED.hero_focal_y, about_text = EXCLUDED.about_text,
         accent_color = EXCLUDED.accent_color, bg_color = EXCLUDED.bg_color,
         card_color = EXCLUDED.card_color, text_color = EXCLUDED.text_color,
         discord_widget_url = EXCLUDED.discord_widget_url,
         left_sidebar_width = EXCLUDED.left_sidebar_width,
         right_sidebar_width = EXCLUDED.right_sidebar_width,
         social_links = EXCLUDED.social_links, teams_visibility = EXCLUDED.teams_visibility,
         show_public_member_list = EXCLUDED.show_public_member_list
       RETURNING *`,
      [uni_id, hero_title || null, hero_subtitle || null, hero_image_url || null, hero_focal_x || 50, hero_focal_y || 50, about_text || null,
       accent_color || null, bg_color || null, card_color || null, text_color || null,
       discord_widget_url || null, left_sidebar_width || 320, right_sidebar_width || 320,
       JSON.stringify(social_links || {}), JSON.stringify(teams_visibility || {}), show_public_member_list !== false]
    );
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId, ACTION_TYPES.UPDATE_PAGE_CONFIG, TARGET_TYPES.PAGE_CONFIG, parseInt(uni_id), {});
    res.json({ config: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * GET /api/committee/:uni_id/page/sections
 */
router.get('/page/sections', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const result = await req.db.query(`SELECT * FROM universitypagesection WHERE uni_id = $1 ORDER BY position ASC`, [uni_id]);
    res.json({ sections: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * PUT /api/committee/:uni_id/page/sections
 */
router.put('/page/sections', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const { sections } = req.body;
  const client = await req.db.connect();
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'No permission' });
    await client.query('BEGIN');
    await client.query(`DELETE FROM universitypagesection WHERE uni_id = $1`, [uni_id]);
    const inserted = [];
    for (let i = 0; i < sections.length; i++) {
      const s = sections[i];
      const r = await client.query(`INSERT INTO universitypagesection (uni_id, section_type, position, is_visible, config) VALUES ($1, $2, $3, $4, $5) RETURNING *`, [uni_id, s.section_type, i, s.is_visible !== false, JSON.stringify(s.config || {})]);
      inserted.push(r.rows[0]);
    }
    await client.query('COMMIT');
    res.json({ sections: inserted });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Failed' });
  } finally {
    client.release();
  }
});

/**
 * GET /api/committee/:uni_id/page/achievements
 */
router.get('/page/achievements', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const result = await req.db.query(`SELECT a.*, g.game_name FROM universityachievement a LEFT JOIN game g ON a.game_id = g.game_id WHERE a.uni_id = $1 ORDER BY a.display_order ASC`, [uni_id]);
    res.json({ achievements: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * POST /api/committee/:uni_id/page/achievements
 */
router.post('/page/achievements', async (req, res) => {
  const { uni_id } = req.params;
  const { competition, game_id, season, placement, team_name, link_url, display_order } = req.body;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'No permission' });
    const result = await req.db.query(`INSERT INTO universityachievement (uni_id, competition, game_id, season, placement, team_name, link_url, display_order) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`, [uni_id, competition, game_id || null, season || null, placement, team_name || null, link_url || null, display_order || 0]);
    res.status(201).json({ achievement: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * GET /api/committee/:uni_id/page/articles
 */
router.get('/page/articles', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const result = await req.db.query(`SELECT a.*, u.display_name AS author_name FROM universityarticle a LEFT JOIN "User" u ON a.author_id = u.user_id WHERE a.uni_id = $1 ORDER BY a.created_at DESC`, [uni_id]);
    res.json({ articles: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * POST /api/committee/:uni_id/page/articles
 */
router.post('/page/articles', async (req, res) => {
  const { uni_id } = req.params;
  const { title, content, is_published } = req.body;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'No permission' });
    const slug = slugify(title);
    const result = await req.db.query(`INSERT INTO universityarticle (uni_id, title, slug, content, author_id, is_published, published_at) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`, [uni_id, title, slug, sanitizeText(content), req.session.userId, is_published || false, is_published ? new Date() : null]);
    res.status(201).json({ article: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * POST /api/committee/:uni_id/page/upload-image
 */
router.post('/page/upload-image', (req, res) => {
  const { uni_id } = req.params;
  imageUpload.single('image')(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'No file' });
    try {
      const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
      if (!allowed) return res.status(403).json({ error: 'No permission' });
      res.json({ url: `/public/uploads/${req.file.filename}` });
    } catch (error) {
      res.status(500).json({ error: 'Upload failed' });
    }
  });
});

export default router;
