import express from 'express';

const router = express.Router();

/**
 * GET /api/users/:username
 * Public profile for a user
 */
router.get('/:username', async (req, res) => {
  const { username } = req.params;

  try {
    const userResult = await req.db.query(
      `SELECT u.user_id, u.username, u.display_name, u.avatar_url, u.bio,
              u.social_links, u.uni_id, u.is_alumni, u.verified, u.created_at,
              u.real_name, u.show_real_name, u.graduation_year, u.course,
              u.banner_color, u.preferred_playstyle, u.pronouns,
              uni.uni_name, uni.society_name, uni.logo_url AS uni_logo, uni.url_slug AS uni_slug
       FROM "User" u
       LEFT JOIN University uni ON u.uni_id = uni.uni_id
       WHERE lower(u.username) = lower($1)`,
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

    // Current committee roles (public — just role names)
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
      `SELECT ugp.game_id, ugp.rank_label, ugp.role_label, ugp.main_character_ids,
              g.game_name, g.image_url AS game_image_url,
              COALESCE(
                json_agg(
                  json_build_object(
                    'character_id', gc.character_id,
                    'character_name', gc.character_name,
                    'icon_url', gc.icon_url
                  ) ORDER BY gc.display_order, gc.character_name
                ) FILTER (WHERE gc.character_id IS NOT NULL),
                '[]'
              ) AS characters
       FROM user_game_profile ugp
       JOIN Game g ON ugp.game_id = g.game_id
       LEFT JOIN LATERAL (
         SELECT gc.character_id, gc.character_name, gc.icon_url, gc.display_order
         FROM gamecharacter gc
         WHERE gc.character_id = ANY(
           SELECT (elem::text)::integer
           FROM jsonb_array_elements(ugp.main_character_ids) AS elem
         )
       ) gc ON TRUE
       WHERE ugp.user_id = $1
       GROUP BY ugp.game_id, ugp.rank_label, ugp.role_label, ugp.main_character_ids, g.game_name, g.image_url
       ORDER BY g.game_name`,
      [user.user_id]
    );

    // Exhibition match results for teams this user is/was on
    const teamIds = teamsResult.rows.map(t => t.team_id);
    let exhibitionResults = [];
    if (teamIds.length > 0) {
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
         ORDER BY sm.scheduled_at DESC`,
        [teamIds]
      );
      exhibitionResults = exResult.rows;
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
        is_alumni: user.is_alumni,
        created_at: user.created_at,
        university: user.uni_id ? {
          uni_id: user.uni_id,
          uni_name: user.uni_name,
          society_name: user.society_name,
          logo_url: user.uni_logo,
          url_slug: user.uni_slug,
        } : null,
      },
      teams: teamsResult.rows,
      achievements: achievementsResult.rows,
      game_profiles: gameProfilesResult.rows,
      committee_roles: committeeResult.rows,
      exhibition_results: exhibitionResults,
    });
  } catch (error) {
    console.error('Error fetching user profile:', error);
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
    console.error('Error fetching private profile:', error);
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * PUT /api/users/me/profile
 * Update own bio, display_name, social_links
 */
router.put('/me/profile', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { display_name, bio, social_links, real_name, show_real_name, graduation_year, course, banner_color, preferred_playstyle, pronouns } = req.body;

  try {
    const updates = [];
    const values = [];
    let p = 1;

    if (display_name !== undefined) {
      updates.push(`display_name = $${p++}`);
      values.push(String(display_name).trim().slice(0, 100));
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
      values.push(real_name ? String(real_name).trim().slice(0, 100) : null);
    }
    if (show_real_name !== undefined) {
      updates.push(`show_real_name = $${p++}`);
      values.push(Boolean(show_real_name));
    }
    if (graduation_year !== undefined) {
      const yr = graduation_year ? parseInt(graduation_year, 10) : null;
      updates.push(`graduation_year = $${p++}`);
      values.push(yr && yr > 1990 && yr < 2100 ? yr : null);
    }
    if (course !== undefined) {
      updates.push(`course = $${p++}`);
      values.push(course ? String(course).trim().slice(0, 150) : null);
    }
    if (banner_color !== undefined) {
      updates.push(`banner_color = $${p++}`);
      values.push(banner_color ? String(banner_color).trim().slice(0, 50) : null);
    }
    if (preferred_playstyle !== undefined) {
      const valid = ['competitive', 'casual', 'social', 'for-fun'];
      updates.push(`preferred_playstyle = $${p++}`);
      values.push(valid.includes(preferred_playstyle) ? preferred_playstyle : null);
    }
    if (pronouns !== undefined) {
      updates.push(`pronouns = $${p++}`);
      values.push(pronouns ? String(pronouns).trim().slice(0, 50) : null);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'Nothing to update' });
    }

    values.push(req.session.userId);
    await req.db.query(
      `UPDATE "User" SET ${updates.join(', ')} WHERE user_id = $${p}`,
      values
    );

    res.json({ success: true });
  } catch (error) {
    console.error('Error updating profile:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

/**
 * PUT /api/users/me/game-profile
 * Upsert a per-game profile entry
 */
router.put('/me/game-profile', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { game_id, rank_label, role_label, main_character_ids } = req.body;

  if (!game_id) {
    return res.status(400).json({ error: 'game_id is required' });
  }

  try {
    await req.db.query(
      `INSERT INTO user_game_profile (user_id, game_id, rank_label, role_label, main_character_ids, updated_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, NOW())
       ON CONFLICT (user_id, game_id) DO UPDATE
         SET rank_label = EXCLUDED.rank_label,
             role_label = EXCLUDED.role_label,
             main_character_ids = EXCLUDED.main_character_ids,
             updated_at = NOW()`,
      [req.session.userId, game_id, rank_label || null, role_label || null, JSON.stringify(main_character_ids || [])]
    );

    res.json({ success: true });
  } catch (error) {
    console.error('Error updating game profile:', error);
    res.status(500).json({ error: 'Failed to update game profile' });
  }
});

/**
 * DELETE /api/users/me/game-profile/:game_id
 */
router.delete('/me/game-profile/:game_id', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    await req.db.query(
      'DELETE FROM user_game_profile WHERE user_id = $1 AND game_id = $2',
      [req.session.userId, req.params.game_id]
    );
    res.json({ success: true });
  } catch (error) {
    console.error('Error removing game profile:', error);
    res.status(500).json({ error: 'Failed to remove game profile' });
  }
});

export default router;
