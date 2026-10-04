/**
 * Committee Demo Trial Routes
 *
 * Create and list server-side demo sessions.
 * Demo sessions are real TrialSession rows (is_demo=TRUE) with synthetic
 * generated players stored in demo_players JSONB. They share all live-session
 * infrastructure with real trials and auto-expire after 24 hours.
 *
 * Mounted via server/routes/committee.js under /:uni_id/trials/demo
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { getUserPermissions, hasPermission } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';

const router = express.Router({ mergeParams: true });

const UniIdParams = z.object({ uni_id: z.coerce.number().int().positive() });

const CreateDemoBody = z.object({
  game_id: z.coerce.number().int().positive(),
  player_count: z.coerce.number().int().min(4).max(32),
  title: z.string().min(1).max(200).optional(),
  template_id: z.coerce.number().int().positive().optional().nullable(),
});

// --- Synthetic player generation ---

const PLAYER_NAMES = [
  'Alex Morgan', 'Jordan Lee', 'Sam Rivera', 'Casey Park', 'Riley Thompson',
  'Taylor Kim', 'Morgan Chen', 'Jamie Wilson', 'Avery Davis', 'Quinn Martinez',
  'Blake Johnson', 'Drew Williams', 'Logan Brown', 'Skyler Jones', 'Reese Garcia',
  'Cameron Taylor', 'Hayden Anderson', 'Parker Thomas', 'Sydney Jackson', 'Devon White',
  'Emery Harris', 'Finley Walker', 'Hadley Young', 'Indigo Allen', 'Juniper Scott',
  'Kendall Hill', 'Lennox Green', 'Marlowe Adams', 'Nolan Baker', 'Oakley Nelson',
  'Perry Carter', 'Rowan Turner', 'Sterling Phillips', 'Tatum Evans', 'Vesper Stewart',
  'Waverly Cox', 'Xander Ward', 'Yael Torres', 'Zara Flores', 'Aspen Gray',
  'Birch Reed', 'Cedar Cole', 'Dune Brooks', 'Echo Lane', 'Fern Marsh',
  'Gale Ford', 'Harbor Wren', 'Iris Stone', 'Jett Hale', 'Ky Morrow',
];

const RANK_TIERS = [
  { label: 'Bronze 3', order: 1 },
  { label: 'Bronze 2', order: 2 },
  { label: 'Bronze 1', order: 3 },
  { label: 'Silver 3', order: 4 },
  { label: 'Silver 2', order: 5 },
  { label: 'Silver 1', order: 6 },
  { label: 'Gold 3', order: 7 },
  { label: 'Gold 2', order: 8 },
  { label: 'Gold 1', order: 9 },
  { label: 'Platinum 3', order: 10 },
  { label: 'Platinum 2', order: 11 },
  { label: 'Platinum 1', order: 12 },
  { label: 'Diamond 3', order: 13 },
  { label: 'Diamond 2', order: 14 },
  { label: 'Diamond 1', order: 15 },
  { label: 'Master', order: 16 },
];

function generateDemoPlayers(count, roles) {
  // Shuffle name pool deterministically enough for demo purposes
  const shuffled = [...PLAYER_NAMES].sort(() => Math.random() - 0.5);
  const names = shuffled.slice(0, count);

  // Distribute ranks with a roughly bell-curve bias towards mid-tiers
  const tierCount = RANK_TIERS.length;
  const rankForIndex = (i) => {
    // Map i (0..count-1) to a tier index with bias towards the middle
    const normalized = i / Math.max(count - 1, 1); // 0..1
    // Parabola peak at 0.5 maps to mid-high tiers; endpoints map to extremes
    const biased = 0.15 + normalized * 0.7; // concentrate between 15%–85%
    return RANK_TIERS[Math.floor(biased * tierCount)] || RANK_TIERS[tierCount - 1];
  };

  // Sort players by rank so the list looks natural in the pre-trial page
  const players = names.map((name, i) => {
    const role = roles.length > 0 ? roles[i % roles.length] : null;
    const tier = rankForIndex(i);
    return {
      id: i + 1,
      name,
      rank: tier.label,
      rank_order: tier.order,
      roles: role ? [role] : [],
    };
  });

  return players.sort((a, b) => b.rank_order - a.rank_order);
}

/**
 * POST /:uni_id/trials/demo
 * Create a new server-side demo trial session with synthetic players.
 */
router.post('/', validate(UniIdParams, 'params'), validate(CreateDemoBody), async (req, res) => {
  const { uni_id } = req.params;
  const { game_id, player_count, title, template_id } = req.body;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const permissions = await getUserPermissions(req.db, req.session.userId, parseInt(uni_id));
    if (!permissions || permissions.length === 0) {
      return res.status(403).json({ error: 'Committee membership required' });
    }

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', parseInt(game_id));
    if (!canManage) {
      return res.status(403).json({ error: 'You need manage_teams permission for this game to run a demo' });
    }

    const gameRes = await req.db.query(
      'SELECT game_name, team_size, role_config FROM Game WHERE game_id = $1',
      [game_id]
    );
    if (gameRes.rows.length === 0) return res.status(400).json({ error: 'Invalid game' });
    const game = gameRes.rows[0];

    const parseRoleConfig = (raw) => {
      if (!raw) return {};
      if (typeof raw === 'string') { try { return JSON.parse(raw); } catch { return {}; } }
      return raw;
    };

    // If a template is provided, use its custom_role_config for role distribution
    // (it may define different counts than the game default, e.g. {Tank:1, DPS:2, Support:2})
    let roleConfig = parseRoleConfig(game.role_config);
    if (template_id) {
      const tmplRes = await req.db.query(
        'SELECT custom_role_config FROM TrialTemplate WHERE template_id = $1',
        [template_id]
      );
      if (tmplRes.rows.length > 0 && tmplRes.rows[0].custom_role_config) {
        const tmplRoles = parseRoleConfig(tmplRes.rows[0].custom_role_config);
        if (Object.keys(tmplRoles).length > 0) roleConfig = tmplRoles;
      }
    }

    // Build a weighted role list based on counts so distribution is proportional
    // e.g. {Tank:1, DPS:2, Support:2} → [Tank, DPS, DPS, Support, Support]
    const roleCounts = roleConfig;
    const weightedRoles = [];
    for (const [role, count] of Object.entries(roleCounts)) {
      const n = typeof count === 'number' ? count : (count?.count ?? 1);
      for (let i = 0; i < n; i++) weightedRoles.push(role);
    }
    const roles = weightedRoles.length > 0 ? weightedRoles : Object.keys(roleConfig);

    const demoPlayers = generateDemoPlayers(player_count, roles);
    const sessionTitle = (title?.trim()) || `${game.game_name} Demo Session`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const result = await req.db.query(
      `INSERT INTO TrialSession
         (uni_id, game_id, title, description, status, created_by, custom_fields, auto_accept,
          is_demo, demo_expires_at, demo_players, template_id)
       VALUES ($1, $2, $3, $4, 'open', $5, '[]'::jsonb, FALSE, TRUE, $6, $7, $8)
       RETURNING trial_session_id`,
      [uni_id, game_id, sessionTitle, 'Demo session for practising trial management.', req.session.userId, expiresAt, JSON.stringify(demoPlayers), template_id || null]
    );

    const { trial_session_id } = result.rows[0];
    logger.info('committee.demo.created', ctx(req, { event: 'committee.demo.created', uniId: uni_id, trialId: trial_session_id, gameId: game_id, playerCount: player_count }));

    res.status(201).json({ trial_session_id, message: 'Demo session created' });
  } catch (error) {
    logger.error('committee.demo.create_failed', ctx(req, { event: 'committee.demo.create_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to create demo session' });
  }
});

/**
 * GET /:uni_id/trials/demo
 * List active (non-expired) demo sessions for this university.
 */
router.get('/', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const permissions = await getUserPermissions(req.db, req.session.userId, parseInt(uni_id));
    if (!permissions || permissions.length === 0) {
      return res.status(403).json({ error: 'Committee membership required' });
    }

    const result = await req.db.query(
      `SELECT ts.trial_session_id, ts.title, ts.game_id, g.game_name, ts.status,
              ts.created_at, ts.demo_expires_at,
              jsonb_array_length(COALESCE(ts.demo_players, '[]'::jsonb)) AS player_count
       FROM TrialSession ts
       JOIN Game g ON ts.game_id = g.game_id
       WHERE ts.uni_id = $1
         AND ts.is_demo = TRUE
         AND (ts.demo_expires_at IS NULL OR ts.demo_expires_at > NOW())
       ORDER BY ts.created_at DESC`,
      [uni_id]
    );

    res.json({ demos: result.rows });
  } catch (error) {
    logger.error('committee.demo.list_failed', ctx(req, { event: 'committee.demo.list_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch demo sessions' });
  }
});

export default router;
