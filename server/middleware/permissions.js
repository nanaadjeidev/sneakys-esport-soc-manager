/**
 * Permission Middleware
 *
 * Checks if a user has specific permissions based on their committee roles
 */

import logger from '../utils/logger.js';

/**
 * Check if user has a specific permission
 * @param {object} db - Database connection
 * @param {number} userId - User ID to check
 * @param {number} uniId - University ID context
 * @param {string} permissionType - Permission to check (e.g., 'manage_teams')
 * @param {number|null} gameId - Optional game ID for game-specific permissions
 * @param {number|null} teamId - Optional team ID for team-specific permissions
 * @returns {Promise<boolean>}
 */
export async function hasPermission(db, userId, uniId, permissionType, gameId = null, teamId = null) {
  try {
    // Presidents have full access to everything in their university.
    // Committee roles with the 'admin' permission type also have full access.
    const elevatedCheck = `
      SELECT EXISTS (
        SELECT 1
        FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        LEFT JOIN rolepermission rp ON cr.role_id = rp.role_id
        WHERE ucr.user_id = $1
          AND cr.uni_id = $2
          AND ucr.is_active = TRUE
          AND (
            cr.is_president = TRUE
            OR rp.permission_type = 'admin'
          )
      ) as is_elevated
    `;

    const elevatedResult = await db.query(elevatedCheck, [userId, uniId]);
    if (elevatedResult.rows[0].is_elevated) {
      return true;
    }

    // Check specific permission (supports game-specific and team-specific)
    const query = `
      SELECT EXISTS (
        SELECT 1
        FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        JOIN rolepermission rp ON cr.role_id = rp.role_id
        WHERE ucr.user_id = $1
          AND cr.uni_id = $2
          AND ucr.is_active = TRUE
          AND rp.permission_type = $3
          AND (
            rp.game_id IS NULL
            OR rp.game_id = $4
          )
          AND (
            rp.team_id IS NULL
            OR rp.team_id = $5
          )
      ) as has_permission
    `;

    const result = await db.query(query, [userId, uniId, permissionType, gameId, teamId]);
    return result.rows[0].has_permission;
  } catch (error) {
    logger.error('permissions.check_failed', { event: 'permissions.check_failed', userId, uniId, permissionType, error: error.message });
    return false;
  }
}

/**
 * Check if user is president of a university
 * @param {object} db - Database connection
 * @param {number} userId - User ID to check
 * @param {number} uniId - University ID
 * @returns {Promise<boolean>}
 */
export async function isPresident(db, userId, uniId) {
  try {
    const query = `
      SELECT EXISTS (
        SELECT 1
        FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        WHERE ucr.user_id = $1
          AND cr.uni_id = $2
          AND ucr.is_active = TRUE
          AND cr.is_president = TRUE
      ) as is_president
    `;

    const result = await db.query(query, [userId, uniId]);
    return result.rows[0].is_president;
  } catch (error) {
    logger.error('permissions.president_check_failed', { event: 'permissions.president_check_failed', error: error.message });
    return false;
  }
}

/**
 * Get all permissions for a user in a university
 * @param {object} db - Database connection
 * @param {number} userId - User ID
 * @param {number} uniId - University ID
 * @returns {Promise<Array>} Array of permission objects
 */
export async function getUserPermissions(db, userId, uniId) {
  try {
    const query = `
      SELECT DISTINCT
        rp.permission_type,
        rp.game_id,
        g.game_name,
        cr.role_name
      FROM usercommitteerole ucr
      JOIN committeerole cr ON ucr.role_id = cr.role_id
      JOIN rolepermission rp ON cr.role_id = rp.role_id
      LEFT JOIN game g ON rp.game_id = g.game_id
      WHERE ucr.user_id = $1
        AND cr.uni_id = $2
        AND ucr.is_active = TRUE
      ORDER BY rp.permission_type, g.game_name
    `;

    const result = await db.query(query, [userId, uniId]);
    return result.rows;
  } catch (error) {
    logger.error('permissions.fetch_failed', { event: 'permissions.fetch_failed', error: error.message });
    return [];
  }
}

/**
 * Middleware to require a specific permission
 * Usage: router.get('/path', requirePermission('manage_teams'), handler)
 */
export function requirePermission(permissionType, gameIdParam = null, teamIdParam = null) {
  return async (req, res, next) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    // Get university context from request (body, params, or query)
    const uniId = req.body.uni_id || req.params.uni_id || req.query.uni_id;
    if (!uniId) {
      return res.status(400).json({ error: 'University context required' });
    }

    // Get game ID if specified (from params or callback function)
    let gameId = null;
    if (typeof gameIdParam === 'function') {
      gameId = gameIdParam(req);
    } else {
      gameId = gameIdParam || req.body.game_id || req.params?.game_id || req.query?.game_id;
    }

    // Get team ID if specified
    let teamId = null;
    if (typeof teamIdParam === 'function') {
      teamId = teamIdParam(req);
    } else {
      teamId = teamIdParam || req.body.team_id || req.params?.team_id || req.query?.team_id;
    }

    const permitted = await hasPermission(
      req.db,
      req.session.userId,
      parseInt(uniId),
      permissionType,
      gameId ? parseInt(gameId) : null,
      teamId ? parseInt(teamId) : null
    );

    if (!permitted) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        required: permissionType,
        context: { uni_id: uniId, game_id: gameId, team_id: teamId }
      });
    }

    next();
  };
}

/**
 * Middleware to require president OR committee admin role.
 * Sets req.isCommitteeAdmin = true when the user passes via admin (not president),
 * so route handlers can apply additional hierarchy checks.
 */
export function requirePresidentOrCommitteeAdmin() {
  return async (req, res, next) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    // Platform admins bypass the check
    const adminCheck = await req.db.query(
      'SELECT is_platform_admin FROM "User" WHERE user_id = $1',
      [req.session.userId]
    );
    if (adminCheck.rows[0]?.is_platform_admin) return next();

    const uniId = req.body.uni_id || req.params.uni_id || req.query.uni_id;
    if (!uniId) {
      return res.status(400).json({ error: 'University context required' });
    }

    const presidentRole = await isPresident(req.db, req.session.userId, parseInt(uniId));
    if (presidentRole) return next();

    const adminResult = await req.db.query(
      `SELECT EXISTS (
        SELECT 1 FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        JOIN rolepermission rp ON cr.role_id = rp.role_id
        WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE AND rp.permission_type = 'admin'
      ) as has_admin`,
      [req.session.userId, parseInt(uniId)]
    );

    if (!adminResult.rows[0].has_admin) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'This action requires president or admin committee role'
      });
    }

    // Flag for route handlers to apply hierarchy and permission-type restrictions
    req.isCommitteeAdmin = true;
    next();
  };
}

/**
 * Middleware to require president role
 */
export function requirePresident() {
  return async (req, res, next) => {
    if (!req.session.userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    // Platform admins bypass the president check
    const adminCheck = await req.db.query(
      'SELECT is_platform_admin FROM "User" WHERE user_id = $1',
      [req.session.userId]
    );
    if (adminCheck.rows[0]?.is_platform_admin) return next();

    const uniId = req.body.uni_id || req.params.uni_id || req.query.uni_id;
    if (!uniId) {
      return res.status(400).json({ error: 'University context required' });
    }

    const isPresidentRole = await isPresident(req.db, req.session.userId, parseInt(uniId));

    if (!isPresidentRole) {
      return res.status(403).json({
        error: 'President role required',
        message: 'This action can only be performed by the society president'
      });
    }

    next();
  };
}
