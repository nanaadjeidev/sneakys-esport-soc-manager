import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';
import { sanitizeText } from '../utils/sanitize.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// --- Schemas ---

const UsernameParams = z.object({
  username: z.string().min(1),
});

const GameIdParams = z.object({
  game_id: z.coerce.number().int().positive(),
});

const UpdateProfileBody = z.object({
  display_name: z.string().max(100).optional(),
  bio: z.string().max(750).optional().nullable(),
  social_links: z.record(z.string(), z.string().nullable()).optional(),
  real_name: z.string().max(100).optional().nullable(),
  show_real_name: z.boolean().optional(),
  graduation_year: z.coerce.number().int().min(1990).max(2100).optional().nullable(),
  course: z.string().max(150).optional().nullable(),
  banner_color: z.string().max(50).optional().nullable(),
  preferred_playstyle: z.enum(['competitive', 'casual', 'social', 'for-fun']).optional().nullable(),
  pronouns: z.string().max(50).optional().nullable(),
});

const GameProfileBody = z.object({
  game_id: z.coerce.number().int().positive(),
  rank_label: z.string().optional().nullable(),
  role_label: z.string().optional().nullable(),
  main_character_ids: z.array(z.coerce.number().int()).optional(),
  tracker_url: z.string().url().or(z.string().length(0)).optional().nullable(),
});

const FocalBody = z.object({
  focal_x: z.coerce.number().min(0).max(100),
  focal_y: z.coerce.number().min(0).max(100),
});

const AccentColorBody = z.object({
  accent_color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

const FullPageBody = z.object({
  full_page: z.boolean(),
});

const SpotlightBody = z.object({
  game_id: z.coerce.number().int().positive().optional().nullable(),
  headline: z.string().max(200).optional().nullable(),
});

// ---- Profile image upload (banner + background) ----
const uploadsDir = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.join(__dirname, '../public/uploads');

const profileImageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `profile-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});
const profileImageUpload = multer({
  storage: profileImageStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/jpeg|jpg|png|webp/.test(path.extname(file.originalname).toLowerCase()) &&
        /image/.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only jpeg, jpg, png, or webp files are allowed'));
    }
  },
});

/**
 * GET /api/users/mini/:userId
 * Public minimal profile — display_name and avatar_url only.
 * Used by the /login page to show who sent an invite link.
 */
router.get('/mini/:userId', async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  if (!Number.isInteger(userId) || userId < 1) {
    return res.status(400).json({ error: 'Invalid user ID' });
  }
  try {
    const result = await req.db.query(
      `SELECT display_name, avatar_url FROM "User" WHERE user_id = $1 LIMIT 1`,
      [userId]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'User not found' });
    res.json(result.rows[0]);
  } catch {
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

/**
 * GET /api/users/me
 * Return basic profile for the authenticated user (used by AuthSuccess nudge etc.)
 */
router.get('/me', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  try {
    const result = await req.db.query(
      `SELECT u.user_id, u.username, u.display_name, u.bio, u.is_premium,
              COALESCE(
                (SELECT json_agg(json_build_object('game_id', gp.game_id, 'rank', gp.rank_label))
                 FROM user_game_profile gp WHERE gp.user_id = u.user_id),
                '[]'
              ) AS game_profiles
       FROM "User" u WHERE u.user_id = $1`,
      [req.session.userId]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Not found' });
    res.json({ user: result.rows[0] });
  } catch (error) {
    logger.error('user.me.fetch_failed', ctx(req, { event: 'user.me.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * GET /api/users/:username
 * Public profile for a user
 */
router.get('/:username', validate(UsernameParams, 'params'), async (req, res) => {
  const { username } = req.params;

  try {
    const userResult = await req.db.query(
      `SELECT u.user_id, u.username, u.display_name, u.avatar_url, u.bio,
              u.social_links, u.uni_id, u.secondary_uni_id, u.active_uni_id,
              u.is_alumni, u.verified, u.created_at,
              u.real_name, u.show_real_name, u.graduation_year, u.course,
              u.banner_color, u.preferred_playstyle, u.pronouns,
              u.is_premium, u.premium_since, u.banner_image_url, u.banner_focal_x, u.banner_focal_y,
              u.profile_bg_url, u.profile_bg_focal_x, u.profile_bg_focal_y, u.profile_bg_full_page, u.accent_color,
              u.spotlight_game_id, u.spotlight_headline,
              uni.uni_name, uni.society_name, uni.logo_url AS uni_logo, uni.url_slug AS uni_slug,
              suni.uni_name AS secondary_uni_name, suni.society_name AS secondary_society_name,
              suni.logo_url AS secondary_uni_logo, suni.url_slug AS secondary_uni_slug,
              auni.uni_name AS active_uni_name, auni.society_name AS active_society_name,
              auni.logo_url AS active_uni_logo, auni.url_slug AS active_uni_slug,
              sg.game_name AS spotlight_game_name, sg.image_url AS spotlight_game_image_url
       FROM "User" u
       LEFT JOIN University uni ON u.uni_id = uni.uni_id
       LEFT JOIN University suni ON u.secondary_uni_id = suni.uni_id
       LEFT JOIN University auni ON u.active_uni_id = auni.uni_id
       LEFT JOIN Game sg ON sg.game_id = u.spotlight_game_id
       WHERE lower(u.username) = lower($1) AND u.is_deleted = FALSE`,
      [username]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];

    // Active + past team memberships
    const teamsResult = await req.db.query(
      `SELECT t.team_id, t.team_name, t.team_type, t.team_rating,
              g.game_id, g.game_name, g.image_url AS game_image_url,
              tu.player_role, tu.joined_at, tu.is_active,
              (t.captain_id = tu.user_id) AS is_captain
       FROM TeamUser tu
       JOIN Team t ON tu.team_id = t.team_id
       JOIN Game g ON t.game_id = g.game_id
       WHERE tu.user_id = $1
       ORDER BY tu.is_active DESC, g.game_name, t.team_name`,
      [user.user_id]
    );

    // Achievements from any team the user has ever been on
    const achievementsResult = await req.db.query(
      `SELECT DISTINCT ua.achievement_id, ua.competition, ua.placement,
              ua.season, ua.team_name, ua.team_id, ua.link_url,
              g.game_id, g.game_name, g.image_url AS game_image_url
       FROM universityachievement ua
       JOIN TeamUser tu ON tu.team_id = ua.team_id AND tu.user_id = $1
       LEFT JOIN Game g ON ua.game_id = g.game_id
       WHERE ua.is_visible = TRUE
       ORDER BY ua.achievement_id DESC`,
      [user.user_id]
    );

    // Current committee roles (public - just role names)
    const committeeResult = await req.db.query(
      `SELECT cr.role_id, cr.role_name, cr.role_order
       FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND ucr.is_active = TRUE
       ORDER BY cr.role_order`,
      [user.user_id]
    );

    // Game profiles with character details
    const gameProfilesResult = await req.db.query(
      `SELECT ugp.game_id, ugp.rank_label, ugp.role_label, ugp.main_character_ids, ugp.tracker_url,
              g.game_name, g.image_url AS game_image_url,
              COALESCE(
                json_agg(
                  json_build_object(
                    'character_id', gc.character_id,
                    'character_name', gc.character_name,
                    'icon_url', gc.icon_url
                  ) ORDER BY gc.position
                ) FILTER (WHERE gc.character_id IS NOT NULL),
                '[]'
              ) AS characters
       FROM user_game_profile ugp
       JOIN Game g ON ugp.game_id = g.game_id
       LEFT JOIN LATERAL (
         SELECT gc.character_id, gc.character_name, gc.icon_url, ord.position
         FROM jsonb_array_elements(ugp.main_character_ids) WITH ORDINALITY AS ord(val, position)
         JOIN gamecharacter gc ON gc.character_id = (ord.val::text)::integer
       ) gc ON TRUE
       WHERE ugp.user_id = $1
       GROUP BY ugp.game_id, ugp.rank_label, ugp.role_label, ugp.main_character_ids, ugp.tracker_url, g.game_name, g.image_url
       ORDER BY g.game_name`,
      [user.user_id]
    );

    // Exhibition match results for teams this user is/was on
    // Free users: last 5 results; premium users: all-time
    const teamIds = teamsResult.rows.map(t => t.team_id);
    let exhibitionResults = [];
    let exhibitionResultsTruncated = false;
    if (teamIds.length > 0) {
      const limitClause = user.is_premium ? '' : 'LIMIT 5';
      const exResult = await req.db.query(
        `SELECT sm.match_id, sm.match_type, sm.scheduled_at,
                sm.challenger_team_id, sm.challenged_team_id,
                sr.winner_team_id, sr.score,
                t1.team_name AS challenger_name, t2.team_name AS challenged_name,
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
           AND (sm.challenger_team_id = ANY($1) OR sm.challenged_team_id = ANY($1))
           AND sm.status = 'completed'
         ORDER BY sm.scheduled_at DESC
         ${limitClause}`,
        [teamIds]
      );
      exhibitionResults = exResult.rows;

      // Check if results were truncated for non-premium users
      if (!user.is_premium && exhibitionResults.length === 5) {
        const totalCount = await req.db.query(
          `SELECT COUNT(*) FROM scrim_match sm
           JOIN scrim_result sr ON sr.match_id = sm.match_id AND sr.result_status = 'confirmed'
           WHERE sm.match_type = 'exhibition'
             AND (sm.challenger_team_id = ANY($1) OR sm.challenged_team_id = ANY($1))
             AND sm.status = 'completed'`,
          [teamIds]
        );
        exhibitionResultsTruncated = parseInt(totalCount.rows[0].count) > 5;
      }
    }

    res.json({
      profile: {
        user_id: user.user_id,
        username: user.username,
        display_name: user.display_name,
        avatar_url: user.avatar_url,
        bio: user.bio,
        social_links: user.social_links || {},
        real_name: user.show_real_name ? user.real_name : null,
        graduation_year: user.graduation_year,
        course: user.course,
        banner_color: user.banner_color,
        preferred_playstyle: user.preferred_playstyle,
        pronouns: user.pronouns,
        is_alumni: user.is_alumni,
        created_at: user.created_at,
        is_premium: user.is_premium,
        premium_since: user.premium_since,
        banner_image_url: user.banner_image_url,
        banner_focal_x: user.banner_focal_x ?? 50,
        banner_focal_y: user.banner_focal_y ?? 50,
        profile_bg_url: user.profile_bg_url,
        profile_bg_focal_x: user.profile_bg_focal_x ?? 50,
        profile_bg_focal_y: user.profile_bg_focal_y ?? 50,
        profile_bg_full_page: user.profile_bg_full_page ?? false,
        accent_color: user.accent_color,
        spotlight_game_id: user.spotlight_game_id,
        spotlight_game_name: user.spotlight_game_name,
        spotlight_game_image_url: user.spotlight_game_image_url,
        spotlight_headline: user.spotlight_headline,
        secondary_uni_id: user.secondary_uni_id,
        active_uni_id: user.active_uni_id,
        university: (() => {
          // If user has an active_uni_id set, use that university for display
          if (user.active_uni_id && user.active_uni_name) {
            return {
              uni_id: user.active_uni_id,
              uni_name: user.active_uni_name,
              society_name: user.active_society_name,
              logo_url: user.active_uni_logo,
              url_slug: user.active_uni_slug,
            };
          }
          return user.uni_id ? {
            uni_id: user.uni_id,
            uni_name: user.uni_name,
            society_name: user.society_name,
            logo_url: user.uni_logo,
            url_slug: user.uni_slug,
          } : null;
        })(),
        secondary_university: user.secondary_uni_id ? {
          uni_id: user.secondary_uni_id,
          uni_name: user.secondary_uni_name,
          society_name: user.secondary_society_name,
          logo_url: user.secondary_uni_logo,
          url_slug: user.secondary_uni_slug,
        } : null,
      },
      teams: teamsResult.rows,
      achievements: achievementsResult.rows,
      game_profiles: gameProfilesResult.rows,
      committee_roles: committeeResult.rows,
      exhibition_results: exhibitionResults,
      exhibition_results_truncated: exhibitionResultsTruncated,
    });
  } catch (error) {
    logger.error('user.profile.fetch_failed', ctx(req, { event: 'user.profile.fetch_failed', username, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

/**
 * GET /api/users/me/profile-private
 * Return private fields for the authenticated user (real_name, show_real_name)
 */
router.get('/me/profile-private', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  try {
    const result = await req.db.query(
      `SELECT real_name, show_real_name, graduation_year, course, banner_color, preferred_playstyle
       FROM "User" WHERE user_id = $1`,
      [req.session.userId]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Not found' });
    res.json(result.rows[0]);
  } catch (error) {
    logger.error('user.profile_private.fetch_failed', ctx(req, { event: 'user.profile_private.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * PUT /api/users/me/profile
 * Update own bio, display_name, social_links
 */
router.put('/me/profile', validate(UpdateProfileBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { display_name, social_links, real_name, show_real_name, graduation_year, course, banner_color, preferred_playstyle, pronouns } = req.body;
  const bio = req.body.bio !== undefined ? sanitizeText(req.body.bio) : undefined;

  try {
    // Check premium status for bio length enforcement
    const premiumRes = await req.db.query(
      'SELECT is_premium FROM "User" WHERE user_id = $1',
      [req.session.userId]
    );
    const isPremium = premiumRes.rows[0]?.is_premium || false;
    const maxBioLength = isPremium ? 750 : 500;

    if (bio && bio.length > maxBioLength) {
      return res.status(400).json({ error: `Bio must be ${maxBioLength} characters or fewer` });
    }

    const updates = [];
    const values = [];
    let p = 1;

    if (display_name !== undefined) {
      updates.push(`display_name = $${p++}`);
      values.push(display_name.trim());
    }
    if (bio !== undefined) {
      updates.push(`bio = $${p++}`);
      values.push(bio || null);
    }
    if (social_links !== undefined) {
      updates.push(`social_links = $${p++}`);
      values.push(JSON.stringify(social_links));
    }
    if (real_name !== undefined) {
      updates.push(`real_name = $${p++}`);
      values.push(real_name ? real_name.trim() : null);
    }
    if (show_real_name !== undefined) {
      updates.push(`show_real_name = $${p++}`);
      values.push(show_real_name);
    }
    if (graduation_year !== undefined) {
      updates.push(`graduation_year = $${p++}`);
      values.push(graduation_year);
    }
    if (course !== undefined) {
      updates.push(`course = $${p++}`);
      values.push(course ? course.trim() : null);
    }
    if (banner_color !== undefined) {
      updates.push(`banner_color = $${p++}`);
      values.push(banner_color ? banner_color.trim() : null);
    }
    if (preferred_playstyle !== undefined) {
      updates.push(`preferred_playstyle = $${p++}`);
      values.push(preferred_playstyle);
    }
    if (pronouns !== undefined) {
      updates.push(`pronouns = $${p++}`);
      values.push(pronouns ? pronouns.trim() : null);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'Nothing to update' });
    }

    values.push(req.session.userId);
    await req.db.query(
      `UPDATE "User" SET ${updates.join(', ')} WHERE user_id = $${p}`,
      values
    );

    logger.info('user.profile.updated', ctx(req, { event: 'user.profile.updated', fields: updates.map(u => u.split(' ')[0]) }));
    res.json({ success: true });
  } catch (error) {
    logger.error('user.profile.update_failed', ctx(req, { event: 'user.profile.update_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

/**
 * PUT /api/users/me/game-profile
 * Upsert a per-game profile entry
 */
router.put('/me/game-profile', validate(GameProfileBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { game_id, rank_label, role_label, main_character_ids, tracker_url } = req.body;

  try {
    await req.db.query(
      `INSERT INTO user_game_profile (user_id, game_id, rank_label, role_label, main_character_ids, tracker_url, updated_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, NOW())
       ON CONFLICT (user_id, game_id) DO UPDATE
         SET rank_label = EXCLUDED.rank_label,
             role_label = EXCLUDED.role_label,
             main_character_ids = EXCLUDED.main_character_ids,
             tracker_url = EXCLUDED.tracker_url,
             updated_at = NOW()`,
      [req.session.userId, game_id, rank_label || null, role_label || null, JSON.stringify(main_character_ids || []), tracker_url || null]
    );

    logger.info('user.game_profile.updated', ctx(req, { event: 'user.game_profile.updated', gameId: game_id }));
    res.json({ success: true });
  } catch (error) {
    logger.error('user.game_profile.update_failed', ctx(req, { event: 'user.game_profile.update_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to update game profile' });
  }
});

/**
 * DELETE /api/users/me/game-profile/:game_id
 */
router.delete('/me/game-profile/:game_id', validate(GameIdParams, 'params'), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { game_id } = req.params;

  try {
    await req.db.query(
      'DELETE FROM user_game_profile WHERE user_id = $1 AND game_id = $2',
      [req.session.userId, game_id]
    );
    logger.info('user.game_profile.removed', ctx(req, { event: 'user.game_profile.removed', gameId: req.params.game_id }));
    res.json({ success: true });
  } catch (error) {
    logger.error('user.game_profile.remove_failed', ctx(req, { event: 'user.game_profile.remove_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to remove game profile' });
  }
});

/**
 * POST /api/users/me/banner-image
 * Upload a custom banner image (premium only)
 */
router.post('/me/banner-image', (req, res, next) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  profileImageUpload.single('image')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Upload failed' });
    }
    if (!req.file) return res.status(400).json({ error: 'No image file provided' });

    try {
      const premiumRes = await req.db.query(
        'SELECT is_premium FROM "User" WHERE user_id = $1',
        [req.session.userId]
      );
      if (!premiumRes.rows[0]?.is_premium) {
        return res.status(403).json({ error: 'Premium required', premium_required: true });
      }

      const url = `/public/uploads/${req.file.filename}`;
      await req.db.query(
        'UPDATE "User" SET banner_image_url = $1 WHERE user_id = $2',
        [url, req.session.userId]
      );
      logger.info('user.banner_image.uploaded', ctx(req, { event: 'user.banner_image.uploaded' }));
      res.json({ success: true, banner_image_url: url });
    } catch (error) {
      logger.error('user.banner_image.upload_failed', ctx(req, { event: 'user.banner_image.upload_failed', error: error.message }));
      res.status(500).json({ error: 'Failed to save banner image' });
    }
  });
});

/**
 * PUT /api/users/me/banner-focal
 * Set the focal point (object-position) for the banner image (premium only)
 */
router.put('/me/banner-focal', validate(FocalBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  try {
    const premiumRes = await req.db.query('SELECT is_premium FROM "User" WHERE user_id = $1', [req.session.userId]);
    if (!premiumRes.rows[0]?.is_premium) return res.status(403).json({ error: 'Premium required', premium_required: true });
    const { focal_x, focal_y } = req.body;
    await req.db.query('UPDATE "User" SET banner_focal_x = $1, banner_focal_y = $2 WHERE user_id = $3', [focal_x, focal_y, req.session.userId]);
    res.json({ success: true, banner_focal_x: focal_x, banner_focal_y: focal_y });
  } catch (error) {
    logger.error('user.banner_focal.save_failed', ctx(req, { event: 'user.banner_focal.save_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to save focal point' });
  }
});

/**
 * PUT /api/users/me/profile-bg-focal
 * Set the focal point for the profile background image (premium only)
 */
router.put('/me/profile-bg-focal', validate(FocalBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  try {
    const premiumRes = await req.db.query('SELECT is_premium FROM "User" WHERE user_id = $1', [req.session.userId]);
    if (!premiumRes.rows[0]?.is_premium) return res.status(403).json({ error: 'Premium required', premium_required: true });
    const { focal_x, focal_y } = req.body;
    await req.db.query('UPDATE "User" SET profile_bg_focal_x = $1, profile_bg_focal_y = $2 WHERE user_id = $3', [focal_x, focal_y, req.session.userId]);
    res.json({ success: true, profile_bg_focal_x: focal_x, profile_bg_focal_y: focal_y });
  } catch (error) {
    logger.error('user.profile_bg_focal.save_failed', ctx(req, { event: 'user.profile_bg_focal.save_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to save focal point' });
  }
});

/**
 * POST /api/users/me/profile-bg
 * Upload a custom profile background image (premium only)
 */
router.post('/me/profile-bg', (req, res, next) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  profileImageUpload.single('image')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Upload failed' });
    }
    if (!req.file) return res.status(400).json({ error: 'No image file provided' });

    try {
      const premiumRes = await req.db.query(
        'SELECT is_premium FROM "User" WHERE user_id = $1',
        [req.session.userId]
      );
      if (!premiumRes.rows[0]?.is_premium) {
        return res.status(403).json({ error: 'Premium required', premium_required: true });
      }

      const url = `/public/uploads/${req.file.filename}`;
      await req.db.query(
        'UPDATE "User" SET profile_bg_url = $1 WHERE user_id = $2',
        [url, req.session.userId]
      );
      logger.info('user.profile_bg.uploaded', ctx(req, { event: 'user.profile_bg.uploaded' }));
      res.json({ success: true, profile_bg_url: url });
    } catch (error) {
      logger.error('user.profile_bg.upload_failed', ctx(req, { event: 'user.profile_bg.upload_failed', error: error.message }));
      res.status(500).json({ error: 'Failed to save profile background' });
    }
  });
});

/**
 * PUT /api/users/me/accent-color
 * Set a custom accent colour (premium only)
 * body: { accent_color: "#rrggbb" }
 */
router.put('/me/accent-color', validate(AccentColorBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  const { accent_color } = req.body;

  try {
    const premiumRes = await req.db.query(
      'SELECT is_premium FROM "User" WHERE user_id = $1',
      [req.session.userId]
    );
    if (!premiumRes.rows[0]?.is_premium) {
      return res.status(403).json({ error: 'Premium required', premium_required: true });
    }

    await req.db.query(
      'UPDATE "User" SET accent_color = $1 WHERE user_id = $2',
      [accent_color, req.session.userId]
    );
    logger.info('user.accent_color.set', ctx(req, { event: 'user.accent_color.set', accentColor: accent_color }));
    res.json({ success: true, accent_color });
  } catch (error) {
    logger.error('user.accent_color.set_failed', ctx(req, { event: 'user.accent_color.set_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to save accent colour' });
  }
});

/**
 * DELETE /api/users/me/banner-image
 * Remove the custom banner image (premium only)
 */
router.delete('/me/banner-image', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  try {
    const premiumRes = await req.db.query('SELECT is_premium FROM "User" WHERE user_id = $1', [req.session.userId]);
    if (!premiumRes.rows[0]?.is_premium) return res.status(403).json({ error: 'Premium required', premium_required: true });
    await req.db.query('UPDATE "User" SET banner_image_url = NULL WHERE user_id = $1', [req.session.userId]);
    logger.info('user.banner_image.removed', ctx(req, { event: 'user.banner_image.removed' }));
    res.json({ success: true });
  } catch (error) {
    logger.error('user.banner_image.remove_failed', ctx(req, { event: 'user.banner_image.remove_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to remove banner image' });
  }
});

/**
 * DELETE /api/users/me/profile-bg
 * Remove the custom profile background image (premium only)
 */
router.delete('/me/profile-bg', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  try {
    const premiumRes = await req.db.query('SELECT is_premium FROM "User" WHERE user_id = $1', [req.session.userId]);
    if (!premiumRes.rows[0]?.is_premium) return res.status(403).json({ error: 'Premium required', premium_required: true });
    await req.db.query('UPDATE "User" SET profile_bg_url = NULL, profile_bg_full_page = FALSE WHERE user_id = $1', [req.session.userId]);
    logger.info('user.profile_bg.removed', ctx(req, { event: 'user.profile_bg.removed' }));
    res.json({ success: true });
  } catch (error) {
    logger.error('user.profile_bg.remove_failed', ctx(req, { event: 'user.profile_bg.remove_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to remove profile background' });
  }
});

/**
 * PUT /api/users/me/profile-bg-full-page
 * Toggle whether the background image covers the full page including banner (premium only)
 * body: { full_page: boolean }
 */
router.put('/me/profile-bg-full-page', validate(FullPageBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  try {
    const premiumRes = await req.db.query('SELECT is_premium FROM "User" WHERE user_id = $1', [req.session.userId]);
    if (!premiumRes.rows[0]?.is_premium) return res.status(403).json({ error: 'Premium required', premium_required: true });
    const { full_page } = req.body;
    await req.db.query('UPDATE "User" SET profile_bg_full_page = $1 WHERE user_id = $2', [full_page, req.session.userId]);
    logger.info('user.profile_bg_full_page.set', ctx(req, { event: 'user.profile_bg_full_page.set', fullPage: full_page }));
    res.json({ success: true, profile_bg_full_page: full_page });
  } catch (error) {
    logger.error('user.profile_bg_full_page.set_failed', ctx(req, { event: 'user.profile_bg_full_page.set_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to save setting' });
  }
});

/**
 * PUT /api/users/me/spotlight
 * Set or clear the game spotlight (premium only)
 * body: { game_id: number | null, headline: string }
 */
router.put('/me/spotlight', validate(SpotlightBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const premiumRes = await req.db.query(
      'SELECT is_premium FROM "User" WHERE user_id = $1',
      [req.session.userId]
    );
    if (!premiumRes.rows[0]?.is_premium) {
      return res.status(403).json({ error: 'Premium required', premium_required: true });
    }

    const { game_id, headline } = req.body;

    // Validate game exists if provided
    if (game_id) {
      const gRes = await req.db.query('SELECT game_id FROM Game WHERE game_id = $1', [game_id]);
      if (!gRes.rows.length) return res.status(400).json({ error: 'Invalid game_id' });
    }

    await req.db.query(
      'UPDATE "User" SET spotlight_game_id = $1, spotlight_headline = $2 WHERE user_id = $3',
      [game_id, headline || null, req.session.userId]
    );

    logger.info('user.spotlight.updated', ctx(req, { event: 'user.spotlight.updated', gameId: game_id }));
    res.json({ success: true });
  } catch (error) {
    logger.error('user.spotlight.update_failed', ctx(req, { event: 'user.spotlight.update_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to update spotlight' });
  }
});

/**
 * DELETE /api/users/me
 * Soft-delete the authenticated user's account.
 * Scrubs all PII but retains the row (username preserved) so team history stays intact.
 */
router.delete('/me', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const userId = req.session.userId;
  try {
    // Scrub PII and mark deleted
    await req.db.query(
      `UPDATE "User" SET
         is_deleted          = TRUE,
         deleted_at          = NOW(),
         university_email    = NULL,
         personal_email      = NULL,
         discord_id          = NULL,
         discord_access_token      = NULL,
         discord_refresh_token     = NULL,
         discord_token_expires_at  = NULL,
         bio                 = NULL,
         social_links        = NULL,
         real_name           = NULL,
         avatar_url          = NULL,
         banner_image_url    = NULL,
         profile_bg_url      = NULL,
         banner_color        = NULL,
         accent_color        = NULL,
         spotlight_game_id   = NULL,
         spotlight_headline  = NULL,
         preferred_playstyle = NULL,
         pronouns            = NULL,
         course              = NULL,
         graduation_year     = NULL,
         hide_from_member_list = TRUE
       WHERE user_id = $1`,
      [userId]
    );

    // Deactivate all team memberships
    await req.db.query(
      `UPDATE teamuser SET is_active = FALSE, left_at = NOW() WHERE user_id = $1 AND is_active = TRUE`,
      [userId]
    );

    // Deactivate all committee roles
    await req.db.query(
      `UPDATE usercommitteerole SET is_active = FALSE WHERE user_id = $1 AND is_active = TRUE`,
      [userId]
    );

    logger.info('user.account.deleted', ctx(req, { event: 'user.account.deleted', userId }));

    // Destroy session
    req.session.destroy(() => {
      res.clearCookie('connect.sid');
      res.json({ success: true });
    });
  } catch (error) {
    logger.error('user.account.delete_failed', ctx(req, { event: 'user.account.delete_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to delete account' });
  }
});

export default router;
