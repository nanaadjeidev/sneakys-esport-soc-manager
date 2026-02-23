/**
 * Audit Log Utility
 * Functions for logging committee administrative actions
 */

/**
 * Log a committee action
 * @param {object} db - Database connection
 * @param {number} uniId - University ID
 * @param {number} userId - User who performed the action
 * @param {string} actionType - Type of action (e.g., 'add_member', 'remove_member')
 * @param {string} targetType - Type of target (e.g., 'user', 'role', 'team')
 * @param {number} targetId - ID of the affected entity
 * @param {object} details - Additional context as JSON object
 * @returns {Promise<void>}
 */
export async function logCommitteeAction(db, uniId, userId, actionType, targetType = null, targetId = null, details = {}) {
  try {
    await db.query(
      `INSERT INTO committeeauditlog (uni_id, user_id, action_type, target_type, target_id, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [uniId, userId, actionType, targetType, targetId, JSON.stringify(details)]
    );
  } catch (error) {
    console.error('Error logging committee action:', error);
    console.error('Failed parameters:', { uniId, userId, actionType, targetType, targetId, details });
    // Don't throw - we don't want audit log failures to break the actual action
  }
}

/**
 * Action type constants
 */
export const ACTION_TYPES = {
  // Member management
  ADD_MEMBER: 'add_member',
  REMOVE_MEMBER: 'remove_member',

  // Role management
  CREATE_ROLE: 'create_role',
  DELETE_ROLE: 'delete_role',
  ASSIGN_ROLE: 'assign_role',
  REMOVE_ROLE_ASSIGNMENT: 'remove_role_assignment',

  // Permission management
  ADD_PERMISSION: 'add_permission',
  REMOVE_PERMISSION: 'remove_permission',

  // Team management
  CREATE_TEAM: 'create_team',
  UPDATE_TEAM: 'update_team',
  DELETE_TEAM: 'delete_team',
  ADD_PLAYER: 'add_player',
  REMOVE_PLAYER: 'remove_player',
  SET_CAPTAIN: 'set_captain',
  UPDATE_PLAYER_ROLE: 'update_player_role',

  // Task management
  CREATE_TASK: 'create_task',
  UPDATE_TASK: 'update_task',
  DELETE_TASK: 'delete_task',
  ASSIGN_TASK: 'assign_task',

  // Trials management
  CREATE_TRIAL: 'create_trial',
  START_TRIAL: 'start_trial',
  CLOSE_TRIAL: 'close_trial',
  DELETE_TRIAL: 'delete_trial',
  EVALUATE_SIGNUP: 'evaluate_signup',
  UPDATE_SIGNUP_STATUS: 'update_signup_status',
  DELETE_SIGNUP: 'delete_signup',
  ADD_SIGNUP_COMMENT: 'add_signup_comment',
  SAVE_TRIAL_TEAMS: 'save_trial_teams',

  // Public page management
  UPDATE_PAGE_CONFIG: 'update_page_config',
  UPDATE_PAGE_SECTIONS: 'update_page_sections',
  CREATE_ACHIEVEMENT: 'create_achievement',
  UPDATE_ACHIEVEMENT: 'update_achievement',
  DELETE_ACHIEVEMENT: 'delete_achievement',
  CREATE_EVENT: 'create_event',
  UPDATE_EVENT: 'update_event',
  DELETE_EVENT: 'delete_event',
  CREATE_ARTICLE: 'create_article',
  UPDATE_ARTICLE: 'update_article',
  DELETE_ARTICLE: 'delete_article',
  PUBLISH_ARTICLE: 'publish_article',

  // President management
  PRESIDENT_HANDOVER: 'president_handover',
};

/**
 * Target type constants
 */
export const TARGET_TYPES = {
  USER: 'user',
  ROLE: 'role',
  PERMISSION: 'permission',
  TEAM: 'team',
  TASK: 'task',
  TRIAL: 'trial',
  SIGNUP: 'signup',
  PAGE_CONFIG: 'page_config',
  PAGE_SECTION: 'page_section',
  ACHIEVEMENT: 'achievement',
  EVENT: 'event',
  ARTICLE: 'article',
};
