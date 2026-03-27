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
    const { hero_title, hero_subtitle, hero_image_url, hero_focal_x, hero_focal_y, about_text, accent_color, bg_color, card_color, text_color, discord_widget_url, left_sidebar_width, right_sidebar_width, social_links, teams_visibility, show_public_member_list, hide_members_only_from_alumni, title_style, subtitle_style, committee_tab_layout } = req.body;

    // Resolve whether this uni is premium (title_style and subtitle_style are premium-only features)
    const uniRes = await req.db.query('SELECT is_premium FROM university WHERE uni_id = $1', [uni_id]);
    const isPremium = uniRes.rows[0]?.is_premium || false;

    const VALID_TITLE_STYLES = ['default', 'gradient', 'glow', 'metallic'];
    const resolvedTitleStyle = isPremium && VALID_TITLE_STYLES.includes(title_style)
      ? title_style
      : 'default';

    const VALID_SUBTITLE_STYLES = ['plain', 'underline', 'overline', 'pill', 'ruled'];
    const resolvedSubtitleStyle = isPremium && VALID_SUBTITLE_STYLES.includes(subtitle_style)
      ? subtitle_style
      : 'plain';

    const VALID_COMMITTEE_LAYOUTS = ['grid', 'list', 'cards_with_role'];
    const resolvedCommitteeTabLayout = VALID_COMMITTEE_LAYOUTS.includes(committee_tab_layout)
      ? committee_tab_layout
      : 'grid';

    const result = await req.db.query(
      `INSERT INTO universitypageconfig (uni_id, hero_title, hero_subtitle, hero_image_url, hero_focal_x, hero_focal_y, about_text, accent_color, bg_color, card_color, text_color, discord_widget_url, left_sidebar_width, right_sidebar_width, social_links, teams_visibility, show_public_member_list, hide_members_only_from_alumni, title_style, subtitle_style, committee_tab_layout)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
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
         show_public_member_list = EXCLUDED.show_public_member_list,
         hide_members_only_from_alumni = EXCLUDED.hide_members_only_from_alumni,
         title_style = EXCLUDED.title_style,
         subtitle_style = EXCLUDED.subtitle_style,
         committee_tab_layout = EXCLUDED.committee_tab_layout
       RETURNING *`,
      [uni_id, hero_title || null, hero_subtitle || null, hero_image_url || null, hero_focal_x || 50, hero_focal_y || 50, about_text || null,
        accent_color || null, bg_color || null, card_color || null, text_color || null,
        discord_widget_url || null, left_sidebar_width || 320, right_sidebar_width || 320,
        JSON.stringify(social_links || {}), JSON.stringify(teams_visibility || {}), show_public_member_list !== false,
        hide_members_only_from_alumni === true,
        resolvedTitleStyle, resolvedSubtitleStyle, resolvedCommitteeTabLayout]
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
    const result = await req.db.query(`SELECT a.*, g.game_name, g.image_url AS game_image_url FROM universityachievement a LEFT JOIN game g ON a.game_id = g.game_id WHERE a.uni_id = $1 ORDER BY a.display_order ASC`, [uni_id]);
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
  const { competition, game_id, season, placement, team_name, team_id, link_url, display_order, is_visible } = req.body;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'No permission' });
    const result = await req.db.query(
      `INSERT INTO universityachievement (uni_id, competition, game_id, season, placement, team_name, team_id, link_url, display_order, is_visible)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [uni_id, competition, game_id || null, season || null, placement, team_name || null, team_id || null, link_url || null, display_order || 0, is_visible !== false]
    );
    res.status(201).json({ achievement: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * PUT /api/committee/:uni_id/page/achievements/:achievement_id
 */
router.put('/page/achievements/:achievement_id', async (req, res) => {
  const { uni_id, achievement_id } = req.params;
  const { competition, game_id, season, placement, team_name, team_id, link_url, display_order, is_visible } = req.body;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'No permission' });
    const result = await req.db.query(
      `UPDATE universityachievement
       SET competition = $1, game_id = $2, season = $3, placement = $4,
           team_name = $5, team_id = $6, link_url = $7, display_order = $8, is_visible = $9
       WHERE achievement_id = $10 AND uni_id = $11
       RETURNING *`,
      [competition, game_id || null, season || null, placement, team_name || null, team_id || null, link_url || null, display_order || 0, is_visible !== false, achievement_id, uni_id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Achievement not found' });
    res.json({ achievement: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * DELETE /api/committee/:uni_id/page/achievements/:achievement_id
 */
router.delete('/page/achievements/:achievement_id', async (req, res) => {
  const { uni_id, achievement_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'No permission' });
    const result = await req.db.query(
      `DELETE FROM universityachievement WHERE achievement_id = $1 AND uni_id = $2`,
      [achievement_id, uni_id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Achievement not found' });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * POST /api/committee/:uni_id/page/achievements/import-nse
 * Scrape and preview achievements from an NSE university page.
 * Returns parsed achievements for user review — does NOT write to DB.
 */
router.post('/page/achievements/import-nse', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const { nse_url } = req.body;

  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'No permission' });

    if (!nse_url || typeof nse_url !== 'string') {
      return res.status(400).json({ error: 'nse_url is required' });
    }
    const urlPattern = /^https?:\/\/(www\.)?nse\.gg\/universities\/[a-z0-9-]+\/?$/i;
    if (!urlPattern.test(nse_url.trim())) {
      return res.status(400).json({ error: 'URL must be an NSE university page, e.g. https://nse.gg/universities/university-of-portsmouth/' });
    }

    // Fetch NSE page with a 10s timeout
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    let html;
    try {
      const response = await fetch(nse_url.trim(), {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; EsportsSocManager/1.0)' },
      });
      clearTimeout(timeout);
      if (!response.ok) return res.status(502).json({ error: `NSE returned HTTP ${response.status}` });
      html = await response.text();
    } catch (fetchErr) {
      clearTimeout(timeout);
      if (fetchErr.name === 'AbortError') return res.status(504).json({ error: 'NSE page timed out after 10 seconds' });
      return res.status(502).json({ error: 'Could not reach NSE website' });
    }

    // Parse achievement cards from HTML
    // Real NSE structure: div.achievement > div.achievement-details > h1.achievement-name + small.achievement-description (x2)
    const { load } = await import('cheerio');
    const $ = load(html);
    const parsed = [];

    $('.achievement').each((_, el) => {
      const placement = $(el).find('h1.achievement-name').text().trim();
      const descriptions = $(el).find('small.achievement-description');
      const gameName = descriptions.eq(0).text().trim() || null;
      const season = descriptions.eq(1).text().trim() || null;
      if (!placement) return;
      parsed.push({ placement, game_name: gameName, season, competition: 'NSE', link_url: nse_url.trim() });
    });

    if (parsed.length === 0) {
      return res.status(422).json({ error: 'No achievements found on that page. The NSE page structure may have changed.' });
    }

    // Known NSE name → canonical game name aliases
    const NSE_GAME_ALIASES = {
      'splatoon': 'splatoon 3',
      'overwatch': 'overwatch 2',
      'rainbow six siege': 'siege x',
      'rainbow six siege': 'rainbow 6 siege',
      'counter-strike: global offensive': 'Counter-Strike 2',
      'counter strike: global offensive': 'Counter-Strike 2',
      'counter-strike global offensive': 'Counter-Strike 2',
      'counter strike global offensive': 'Counter-Strike 2',
      'csgo': 'Counter-Strike 2',
      'cs:go': 'Counter-Strike 2',
      "cs2": "Counter-Strike 2",
    };

    // Fuzzy-match game names against games in the DB (case-insensitive, with alias resolution)
    const gamesResult = await req.db.query('SELECT game_id, game_name FROM game');
    const dbGames = gamesResult.rows;

    const withGameIds = parsed.map(item => {
      if (!item.game_name) return { ...item, game_id: null };
      const normalized = item.game_name.toLowerCase();
      const aliased = NSE_GAME_ALIASES[normalized] || normalized;
      const match = dbGames.find(g => g.game_name.toLowerCase() === aliased);
      return { ...item, game_id: match ? match.game_id : null };
    });

    res.json({ achievements: withGameIds, count: withGameIds.length });
  } catch (err) {
    res.status(500).json({ error: 'Import failed' });
  }
});

/**
 * POST /api/committee/:uni_id/page/achievements/bulk
 * Bulk-insert multiple achievements in a single transaction.
 */
router.post('/page/achievements/bulk', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const { achievements } = req.body;

  if (!Array.isArray(achievements) || achievements.length === 0) {
    return res.status(400).json({ error: 'achievements must be a non-empty array' });
  }
  if (achievements.length > 100) {
    return res.status(400).json({ error: 'Cannot bulk import more than 100 achievements at once' });
  }

  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'No permission' });

    const client = await req.db.connect();
    try {
      await client.query('BEGIN');

      // Fetch existing achievements for this uni to detect duplicates
      const existing = await client.query(
        `SELECT competition, placement, season FROM universityachievement WHERE uni_id = $1`,
        [uni_id]
      );
      const existingSet = new Set(
        existing.rows.map(r => `${r.competition}|${r.placement}|${r.season ?? ''}`)
      );

      const inserted = [];
      let skipped = 0;
      for (const item of achievements) {
        const { competition, game_id, season, placement, team_name, team_id, link_url, display_order, is_visible } = item;
        if (!competition || !placement) continue;

        // Skip if a matching achievement already exists
        const key = `${competition}|${placement}|${season ?? ''}`;
        if (existingSet.has(key)) { skipped++; continue; }

        const result = await client.query(
          `INSERT INTO universityachievement (uni_id, competition, game_id, season, placement, team_name, team_id, link_url, display_order, is_visible)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
          [uni_id, competition, game_id || null, season || null, placement, team_name || null, team_id || null, link_url || null, display_order || 0, is_visible !== false]
        );
        inserted.push(result.rows[0]);
        existingSet.add(key);
      }
      await client.query('COMMIT');
      res.status(201).json({ achievements: inserted, count: inserted.length, skipped });
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(500).json({ error: 'Bulk import failed' });
    } finally {
      client.release();
    }
  } catch (err) {
    res.status(500).json({ error: 'Bulk import failed' });
  }
});

/**
 * POST /api/committee/:uni_id/page/achievements/bulk-delete
 * Delete multiple achievements by ID in a single transaction.
 */
router.post('/page/achievements/bulk-delete', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const { ids } = req.body;

  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ error: 'ids must be a non-empty array' });
  }
  if (ids.length > 200) {
    return res.status(400).json({ error: 'Cannot delete more than 200 achievements at once' });
  }

  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'No permission' });

    const result = await req.db.query(
      `DELETE FROM universityachievement WHERE uni_id = $1 AND achievement_id = ANY($2::int[])`,
      [uni_id, ids]
    );
    res.json({ deleted: result.rowCount });
  } catch (err) {
    res.status(500).json({ error: 'Bulk delete failed' });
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
 * GET /api/committee/:uni_id/page/articles/:id
 */
router.get('/page/articles/:id', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const result = await req.db.query(
      `SELECT a.*, u.display_name AS author_name
       FROM universityarticle a
       LEFT JOIN "User" u ON a.author_id = u.user_id
       WHERE a.article_id = $1 AND a.uni_id = $2`,
      [id, uni_id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Article not found' });
    res.json({ article: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * PUT /api/committee/:uni_id/page/articles/:id
 */
router.put('/page/articles/:id', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  const { title, content, is_published, cover_image_url } = req.body;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'No permission' });

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Title is required' });
    }

    const slug = slugify(title.trim());
    const result = await req.db.query(
      `UPDATE universityarticle
       SET title = $1, slug = $2, content = $3, is_published = $4,
           published_at = CASE WHEN $4 AND published_at IS NULL THEN NOW() ELSE published_at END,
           cover_image_url = $5, updated_at = NOW()
       WHERE article_id = $6 AND uni_id = $7
       RETURNING *`,
      [title.trim(), slug, sanitizeText(content), is_published || false, cover_image_url || null, id, uni_id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Article not found' });
    res.json({ success: true, article: result.rows[0] });
  } catch (error) {
    logger.error('committee.page.article_update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update article' });
  }
});

/**
 * PATCH /api/committee/:uni_id/page/articles/:id/publish
 */
router.patch('/page/articles/:id/publish', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  const { is_published } = req.body;
  if (typeof is_published !== 'boolean') {
    return res.status(400).json({ error: 'is_published must be a boolean' });
  }
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'No permission' });

    const result = await req.db.query(
      `UPDATE universityarticle
       SET is_published = $1,
           published_at = CASE WHEN $1 AND published_at IS NULL THEN NOW() ELSE published_at END,
           updated_at = NOW()
       WHERE article_id = $2 AND uni_id = $3
       RETURNING *`,
      [is_published, id, uni_id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Article not found' });
    res.json({ success: true });
  } catch (error) {
    logger.error('committee.page.article_publish_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update article' });
  }
});

/**
 * DELETE /api/committee/:uni_id/page/articles/:id
 */
router.delete('/page/articles/:id', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'No permission' });

    const result = await req.db.query(
      `DELETE FROM universityarticle WHERE article_id = $1 AND uni_id = $2 RETURNING article_id`,
      [id, uni_id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Article not found' });
    res.json({ success: true });
  } catch (error) {
    logger.error('committee.page.article_delete_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to delete article' });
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

// ─── Contact Info ────────────────────────────────────────────────────────────

const ContactInfoSchema = z.object({
  email: z.string().max(255).optional().nullable(),
  discord_invite: z.string().max(500).optional().nullable(),
  discord_username: z.string().max(100).optional().nullable(),
  website: z.string().max(500).optional().nullable(),
  other: z.string().max(500).optional().nullable(),
});

/**
 * GET /api/committee/:uni_id/page/contact
 * Returns the contact_info for the university (president/admin only).
 */
router.get('/page/contact', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const memberCheck = await req.db.query(
      `SELECT 1 FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE`,
      [req.session.userId, uni_id]
    );
    if (!memberCheck.rowCount) return res.status(403).json({ error: 'Insufficient permissions' });
    const r = await req.db.query(
      'SELECT contact_info FROM universitypageconfig WHERE uni_id = $1',
      [uni_id]
    );
    res.json({ contact_info: r.rows[0]?.contact_info || {} });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch contact info' });
  }
});

/**
 * PUT /api/committee/:uni_id/page/contact
 * Updates contact_info — requires manage_teams permission (same as page config).
 */
router.put('/page/contact', validate(ContactInfoSchema), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });

    const { email, discord_invite, discord_username, website, other } = req.body;
    const contactInfo = {
      email: email?.trim() || null,
      discord_invite: discord_invite?.trim() || null,
      discord_username: discord_username?.trim() || null,
      website: website?.trim() || null,
      other: other?.trim() || null,
    };
    // Strip null values
    Object.keys(contactInfo).forEach(k => { if (!contactInfo[k]) delete contactInfo[k]; });

    await req.db.query(
      `INSERT INTO universitypageconfig (uni_id, contact_info)
       VALUES ($1, $2)
       ON CONFLICT (uni_id) DO UPDATE SET contact_info = EXCLUDED.contact_info`,
      [uni_id, JSON.stringify(contactInfo)]
    );
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId, ACTION_TYPES.UPDATE_PAGE_CONFIG, TARGET_TYPES.PAGE_CONFIG, parseInt(uni_id), { updated: 'contact_info' });
    res.json({ contact_info: contactInfo });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update contact info' });
  }
});

/**
 * GET /api/committee/:uni_id/page/walkthrough-status
 * Returns whether the setup walkthrough has been completed for this university.
 * Presidents only.
 */
router.get('/page/walkthrough-status', requirePermission('admin'), async (req, res) => {
  const uni_id = req.params.uni_id;
  try {
    const result = await req.db.query(
      'SELECT setup_walkthrough_completed FROM University WHERE uni_id = $1',
      [uni_id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'University not found' });
    res.json({ completed: result.rows[0].setup_walkthrough_completed === true });
  } catch (error) {
    logger.error('committee.walkthrough.status_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to fetch walkthrough status' });
  }
});

/**
 * POST /api/committee/:uni_id/page/walkthrough-complete
 * Marks the setup walkthrough as completed for this university.
 * Presidents only.
 */
router.post('/page/walkthrough-complete', requirePermission('admin'), async (req, res) => {
  const uni_id = req.params.uni_id;
  try {
    await req.db.query(
      'UPDATE University SET setup_walkthrough_completed = TRUE WHERE uni_id = $1',
      [uni_id]
    );
    res.json({ success: true });
  } catch (error) {
    logger.error('committee.walkthrough.complete_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to mark walkthrough complete' });
  }
});

export default router;
