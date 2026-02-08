/**
 * Trial Helper Functions
 *
 * Shared logic for transforming trial signups into Player objects
 * and building game configuration.
 */

/**
 * Transform signups into Player[] format for the trials page.
 *
 * @param {object} db - Database connection
 * @param {number} trialSessionId - Trial session ID
 * @param {object} trial - Trial row with game_id, custom_fields, template_id, custom_role_config, etc.
 * @returns {Promise<Array>} Array of Player objects
 */
export async function transformSignupsToPlayers(db, trialSessionId, trial) {
  // Get accepted and pending signups
  const signupsResult = await db.query(
    `SELECT ts.signup_id, ts.player_name, ts.custom_responses, ts.rating, ts.role_ratings, ts.status, ts.pre_trial_rank,
            ts.rank_id, gr.rank_name, gr.rank_tier, gr.icon_url as rank_icon_url
     FROM TrialSignup ts
     LEFT JOIN GameRank gr ON ts.rank_id = gr.rank_id
     WHERE ts.trial_session_id = $1 AND ts.status IN ('accepted', 'pending')
     ORDER BY
       CASE WHEN ts.pre_trial_rank IS NOT NULL THEN 0 ELSE 1 END,
       ts.pre_trial_rank NULLS LAST,
       ts.rating DESC NULLS LAST,
       ts.signed_up_at ASC`,
    [trialSessionId]
  );

  // Get all characters for this game
  const validCharsResult = await db.query(
    `SELECT character_id, character_name, icon_url, icon_main_url
     FROM GameCharacter WHERE game_id = $1 AND is_active = TRUE`,
    [trial.game_id]
  );
  const validCharIds = new Set(validCharsResult.rows.map(row => row.character_id));
  const charMap = new Map(validCharsResult.rows.map(row => [row.character_id, row]));

  // Get field IDs from custom_fields
  const customFields = trial.custom_fields || [];
  const roleSelectorFieldIds = customFields
    .filter(f => f.type === 'role_selector')
    .map(f => f.field_id);
  const characterSelectorFieldIds = customFields
    .filter(f => f.type === 'multiselect_characters')
    .map(f => f.field_id);

  // Get character role mappings from template if available
  let characterRoleMappings = {};
  if (trial.template_id) {
    const templateResult = await db.query(
      'SELECT character_role_mappings FROM TrialTemplate WHERE template_id = $1',
      [trial.template_id]
    );
    if (templateResult.rows.length > 0 && templateResult.rows[0].character_role_mappings) {
      characterRoleMappings = templateResult.rows[0].character_role_mappings;
    }
  }

  // Build reverse mapping: character_id -> [roles]
  const charIdToRoles = new Map();
  for (const [role, charIds] of Object.entries(characterRoleMappings)) {
    for (const charId of charIds) {
      if (!charIdToRoles.has(charId)) {
        charIdToRoles.set(charId, []);
      }
      charIdToRoles.get(charId).push(role);
    }
  }

  // Get all available roles from role config
  const allRoles = Object.keys(trial.custom_role_config || {});

  // Transform signups to Player format
  const players = signupsResult.rows.map(signup => {
    const customResp = signup.custom_responses || {};

    // Parse selected role from role_selector fields
    let selectedRole = null;
    for (const fieldId of roleSelectorFieldIds) {
      const roleValue = customResp[fieldId];
      if (roleValue && typeof roleValue === 'string') {
        selectedRole = roleValue;
        break;
      }
    }

    // Build roles array
    let roles = selectedRole ? [selectedRole] : [];

    // Fall back to legacy roles_positions
    if (roles.length === 0 && customResp.roles_positions) {
      const legacyRoles = typeof customResp.roles_positions === 'string'
        ? customResp.roles_positions.split(',').map(r => r.trim())
        : Array.isArray(customResp.roles_positions)
          ? customResp.roles_positions.filter(r => typeof r === 'string')
          : [];
      roles = legacyRoles;
    }

    roles = roles.filter(r => typeof r === 'string' && r.trim() !== '');

    // Get mains from character selection
    let mains = [];
    let playerCharIds = [];

    for (const fieldId of characterSelectorFieldIds) {
      const charSelection = customResp[fieldId];
      if (charSelection?.character_ids && Array.isArray(charSelection.character_ids)) {
        playerCharIds = charSelection.character_ids;
        break;
      }
    }

    // Fall back to legacy main_characters field
    if (playerCharIds.length === 0 && customResp.main_characters?.character_ids) {
      playerCharIds = customResp.main_characters.character_ids;
    }

    // Build mains array with full details
    if (playerCharIds.length > 0) {
      mains = playerCharIds
        .filter(charId => validCharIds.has(parseInt(charId)))
        .map(charId => {
          const char = charMap.get(parseInt(charId));
          return {
            id: String(charId),
            name: char?.character_name || 'Unknown',
            icon: char?.icon_url || '',
            icon_main: char?.icon_main_url || ''
          };
        });

      if (mains.length < playerCharIds.length) {
        console.warn(`Filtered out ${playerCharIds.length - mains.length} invalid character IDs for signup ${signup.signup_id} in trial ${trialSessionId}`);
      }
    }

    // Calculate roleComfort
    const roleComfort = {};
    const roleCharCount = {};
    for (const charId of playerCharIds) {
      const charRoles = charIdToRoles.get(charId) || charIdToRoles.get(parseInt(charId)) || [];
      for (const role of charRoles) {
        roleCharCount[role] = (roleCharCount[role] || 0) + 1;
      }
    }

    for (const role of allRoles) {
      let comfort = 3;
      const matchingChars = roleCharCount[role] || 0;
      comfort += Math.min(matchingChars, 5);
      if (selectedRole && selectedRole.toLowerCase() === role.toLowerCase()) {
        comfort += 2;
      }
      roleComfort[role] = Math.min(comfort, 10);
    }
    roleComfort['Flex'] = 5;

    // Build game rank info
    const gameRank = signup.rank_id ? {
      rank_id: signup.rank_id,
      rank_name: signup.rank_name,
      rank_tier: signup.rank_tier,
      icon_url: signup.rank_icon_url,
      display_name: signup.rank_tier
        ? `${signup.rank_name} ${signup.rank_tier}`
        : signup.rank_name
    } : null;

    return {
      id: signup.signup_id,
      name: customResp.in_game_name || signup.player_name,
      rank: customResp.current_rank || 'Unranked',
      roles: roles,
      availability: customResp.availability || 'Not specified',
      roleComfort: roleComfort,
      trialRating: signup.rating != null ? parseFloat(signup.rating) : null,
      roleRatings: signup.role_ratings || null,
      mains: mains,
      gameRank: gameRank
    };
  });

  return players;
}

/**
 * Build game config from trial data.
 *
 * @param {object} trial - Trial row with custom_role_config, role_config, game_name, team_size, supports_characters
 * @returns {object} GameConfig object
 */
export function buildGameConfig(trial) {
  const roleConfig = trial.custom_role_config || trial.role_config || {};
  const roleSlots = Object.keys(roleConfig).length > 0
    ? Object.entries(roleConfig)
        .map(([role, value]) => ({
          role: role,
          count: typeof value === 'object' && value !== null ? (value.count || 0) : (value || 0)
        }))
        .filter(slot => slot.count > 0)
    : [{ role: 'Flex', count: trial.team_size }];

  return {
    name: trial.game_name,
    teamSize: trial.team_size,
    roleSlots: roleSlots,
    showMains: trial.supports_characters
  };
}
