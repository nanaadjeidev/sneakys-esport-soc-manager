/**
 * Admin Authentication Middleware
 *
 * Protects admin routes by verifying:
 * 1. User is authenticated (has valid session)
 * 2. User has platform admin privileges
 */

import logger from '../utils/logger.js';

/**
 * Middleware to require platform admin access
 * Checks session authentication and admin status from database
 *
 * @param {Request} req - Express request object
 * @param {Response} res - Express response object
 * @param {NextFunction} next - Express next function
 */
export const requirePlatformAdmin = async (req, res, next) => {
  try {
    // Check if user is authenticated
    if (!req.session || !req.session.userId) {
      return res.status(401).json({
        error: 'Not authenticated',
        message: 'You must be logged in to access this resource'
      });
    }

    // Query database to verify admin status
    // We check the database on every request for security (don't trust session data alone)
    const result = await req.db.query(
      'SELECT user_id, username, is_platform_admin FROM "User" WHERE user_id = $1',
      [req.session.userId]
    );

    // User not found or not an admin
    if (result.rows.length === 0) {
      return res.status(401).json({
        error: 'User not found',
        message: 'Your session is invalid'
      });
    }

    if (!result.rows[0].is_platform_admin) {
      return res.status(403).json({
        error: 'Unauthorised',
        message: 'Platform admin access required'
      });
    }

    // Attach admin info to request for downstream use
    req.adminUser = {
      userId: result.rows[0].user_id,
      username: result.rows[0].username
    };
    req.isAdmin = true;

    // Continue to the route handler
    next();
  } catch (error) {
    logger.error('admin.auth.check_failed', { event: 'admin.auth.check_failed', userId: req.session?.userId, error: error.message });
    return res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to verify admin access'
    });
  }
};

/**
 * Helper function to create audit log entries
 * Call this from admin routes to log actions
 *
 * @param {Object} db - Database pool
 * @param {Object} params - Audit log parameters
 * @param {number} params.adminUserId - ID of admin performing action
 * @param {string} params.actionType - Type of action (e.g., 'add_university')
 * @param {number} [params.targetUserId] - ID of user being acted upon (optional)
 * @param {number} [params.targetUniId] - ID of university being acted upon (optional)
 * @param {Object} [params.actionDetails] - Additional details as JSON (optional)
 * @param {string} [params.ipAddress] - IP address of request (optional)
 */
export const createAuditLog = async (db, params) => {
  const {
    adminUserId,
    actionType,
    targetUserId = null,
    targetUniId = null,
    actionDetails = null,
    ipAddress = null
  } = params;

  try {
    await db.query(
      `INSERT INTO AdminAuditLog (
        admin_user_id,
        action_type,
        target_user_id,
        target_uni_id,
        action_details,
        ip_address
      ) VALUES ($1, $2, $3, $4, $5, $6)`,
      [adminUserId, actionType, targetUserId, targetUniId, actionDetails, ipAddress]
    );
  } catch (error) {
    // Log the error but don't fail the request
    logger.error('admin.audit_log.write_failed', { event: 'admin.audit_log.write_failed', adminUserId, actionType, error: error.message });
  }
};
