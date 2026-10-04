/**
 * Trial Helper Functions
 *
 * Shared logic for transforming trial signups into Player objects
 * and building game configuration.
 */

import logger from './logger.js';
import { calculateRatingUpdates } from './trialRating.js';

/**
 * Transform signups into Player[] format for the trials page.
 *
 * @param {object} db - Database connection
 * @param {number} trialSessionId - Trial session ID
 * @param {object} trial - Trial row with game_id, custom_fields, template_id, custom_role_config, etc.
 * @returns {Promise<Array>} Array of Player objects
 */
export async function transformSignupsToPlayers(db, trialSessionId, trial) {
  const parseJsonValue = (raw, fallback) => {
    if (raw == null) return fallback;
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        return parsed ?? fallback;
      } catch {
        return fallback;
      }
    }
    return raw;
  };

  // Get accepted and pending signups with discord ID
  const signupsResult = await db.query(
    `SELECT ts.signup_id, ts.player_name, ts.custom_responses, ts.rating, ts.initial_seeding, ts.role_ratings, ts.status, ts.pre_trial_rank,
            ts.rank_id, gr.rank_name, gr.rank_tier, gr.icon_url as rank_icon_url, gr.rank_order,
            COALESCE(u.discord_id, ts.discord_user_id) AS discord_id, ts.no_show
     FROM TrialSignup ts
     LEFT JOIN GameRank gr ON ts.rank_id = gr.rank_id
     LEFT JOIN "User" u ON ts.user_id = u.user_id
     WHERE ts.trial_session_id = $1 AND ts.status = 'accepted'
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
  const customFields = Array.isArray(parseJsonValue(trial.custom_fields, []))
    ? parseJsonValue(trial.custom_fields, [])
    : [];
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
      characterRoleMappings = parseJsonValue(templateResult.rows[0].character_role_mappings, {});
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
  const parsedCustomRoleConfig = parseJsonValue(trial.custom_role_config, {});
  const allRoles = Object.keys(
    parsedCustomRoleConfig && typeof parsedCustomRoleConfig === 'object'
      ? parsedCustomRoleConfig
      : {}
  );

  // Transform signups to Player format
  const players = signupsResult.rows.map(signup => {
    const customResp = signup.custom_responses || {};

    // Parse selected roles from role_selector fields (supports legacy string or new string[])
    let selectedRoles = [];
    for (const fieldId of roleSelectorFieldIds) {
      const roleValue = customResp[fieldId];
      if (Array.isArray(roleValue) && roleValue.length > 0) {
        selectedRoles = roleValue.filter(r => typeof r === 'string');
        break;
      } else if (roleValue && typeof roleValue === 'string') {
        selectedRoles = [roleValue]; // backward compat with old single-select data
        break;
      }
    }

    // Build roles array
    let roles = [...selectedRoles];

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
        logger.warn('trial.signup.invalid_character_ids', { signupId: signup.signup_id, trialSessionId, filtered: playerCharIds.length - mains.length });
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

    const nonFlexRoles = allRoles.filter(r => r.toLowerCase() !== 'flex');
    for (const role of allRoles) {
      let comfort = 3;
      const matchingChars = roleCharCount[role] || 0;
      comfort += Math.min(matchingChars, 5);
      // +2 per selected role (player explicitly said they play this role)
      if (selectedRoles.some(sr => sr.toLowerCase() === role.toLowerCase())) {
        comfort += 2;
      }
      roleComfort[role] = Math.min(comfort, 10);
    }
    // Flex comfort: higher the more roles the player is comfortable with
    // Selecting all non-Flex roles → max comfort (10); selecting none → base (5)
    const flexComfort = nonFlexRoles.length > 0
      ? Math.round(5 + (selectedRoles.filter(sr => sr.toLowerCase() !== 'flex').length / nonFlexRoles.length) * 5)
      : 5;
    roleComfort['Flex'] = Math.min(10, flexComfort);

    // Build game rank info
    const gameRank = signup.rank_id ? {
      rank_id: signup.rank_id,
      rank_name: signup.rank_name,
      rank_tier: signup.rank_tier,
      icon_url: signup.rank_icon_url,
      rank_order: signup.rank_order,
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
      trialRating: (() => {
        const rr = signup.role_ratings;
        if (rr && Object.keys(rr).length > 0) {
          // Compute precision-weighted average from TrueSkill role ratings
          const roles = Object.values(rr);
          let sumWeightedMu = 0, sumPrecision = 0;
          for (const { mu, sigma } of roles) {
            const precision = 1 / (sigma * sigma);
            sumWeightedMu += mu * precision;
            sumPrecision += precision;
          }
          const overall = sumPrecision > 0 ? sumWeightedMu / sumPrecision : 50;
          return Math.max(0, Math.min(100, Math.round(overall * 10) / 10));
        }
        return null; // No matches played yet
      })(),
      roleRatings: signup.role_ratings || null,
      mains: mains,
      gameRank: gameRank,
      rankOrder: signup.rank_order || null,
      discordId: signup.discord_id || null,
      initialRating: signup.initial_seeding != null ? parseFloat(signup.initial_seeding) : null,
      notPresent: signup.no_show === true,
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
  const parseRoleConfig = (raw) => {
    if (!raw) return {};
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch {
        return {};
      }
    }
    return typeof raw === 'object' ? raw : {};
  };

  const roleConfig = parseRoleConfig(trial.custom_role_config) || parseRoleConfig(trial.role_config) || {};
  const isFlexDefault = role => role.toLowerCase() === 'flex';
  const roleSlots = Object.keys(roleConfig).length > 0
    ? Object.entries(roleConfig)
      .map(([role, value]) => ({
        role: role,
        count: typeof value === 'object' && value !== null
          ? Number(value.count || 0)
          : Number(value || 0),
        strictness: typeof value === 'object' && value !== null
          ? (value.strictness ?? (isFlexDefault(role) ? 0 : 0))
          : (isFlexDefault(role) ? 0 : 0),
      }))
      .filter(slot => Number.isFinite(slot.count) && slot.count > 0)
    : [];

  // Safety fallback: avoid empty-slot games (which render as 0v0 and block assignment)
  const fallbackTeamSize = Number(trial.team_size) > 0 ? Number(trial.team_size) : 5;
  const resolvedRoleSlots = roleSlots.length > 0
    ? roleSlots
    : [{ role: 'Flex', count: fallbackTeamSize, strictness: 0 }];
  const resolvedTeamSize = resolvedRoleSlots.reduce((sum, slot) => sum + slot.count, 0) || fallbackTeamSize;

  return {
    name: trial.game_name,
    teamSize: resolvedTeamSize,
    roleSlots: resolvedRoleSlots,
    showMains: trial.supports_characters
  };
}

/**
 * Process rating updates for completed matches in a round.
 * Shared between next-round and finish-trial endpoints.
 *
 * @param {object} db - Database connection
 * @param {object} lobbyState - Current lobby_state from TrialSession
 * @param {number} trialSessionId - Trial session ID
 * @param {number} userId - User performing the action
 * @returns {Promise<{ fullHistory: Array, updatedLobbyState: object }>}
 */
export async function processRoundRatings(db, lobbyState, trialSessionId, userId, demoRatings = null) {
  const lobbies = lobbyState.lobbies || [];
  const currentRound = lobbyState.currentRound || 1;

  // Resolve character→role mapping for effective-role TrueSkill crediting.
  // Prefer session-level mapping (migration 072), fall back to template.
  const sessionResult = await db.query(
    `SELECT ts.character_role_mappings AS session_crm, tt.character_role_mappings AS template_crm
     FROM TrialSession ts
     LEFT JOIN TrialTemplate tt ON ts.template_id = tt.template_id
     WHERE ts.trial_session_id = $1`,
    [trialSessionId]
  );
  const rawCrm = sessionResult.rows[0]?.session_crm || sessionResult.rows[0]?.template_crm || {};
  // Build charId (number) → role string map
  const charIdToRole = new Map();
  for (const [role, charIds] of Object.entries(rawCrm)) {
    for (const charId of charIds) {
      charIdToRole.set(Number(charId), role);
    }
  }

  const resolveEffectiveRole = (slotRole, playedCharacter) => {
    if (!playedCharacter?.id || slotRole?.toLowerCase() === 'flex') return slotRole;
    return charIdToRole.get(Number(playedCharacter.id)) || slotRole;
  };

  // Build MatchHistoryEntry[] from current lobbies
  const timestamp = new Date().toISOString();
  const newHistoryEntries = [];
  const playerIdsInMatches = new Set();

  for (let lobbyIdx = 0; lobbyIdx < lobbies.length; lobbyIdx++) {
    const lobby = lobbies[lobbyIdx];
    for (let matchIdx = 0; matchIdx < lobby.matches.length; matchIdx++) {
      const match = lobby.matches[matchIdx];
      if (!match.winner) continue; // Skip matches with no recorded winner to avoid crediting the wrong team
      const extractPlayers = (team) =>
        (team.slots || [])
          .filter(slot => slot.player)
          .map(slot => {
            playerIdsInMatches.add(slot.player.id);
            const effectiveRole = resolveEffectiveRole(slot.role, slot.playedCharacter);
            return {
              id: slot.player.id,
              name: slot.player.name,
              role: effectiveRole,
              ratingBefore: slot.player.trialRating != null ? slot.player.trialRating : null,
              roleComfort: slot.player.roleComfort || {},
              mains: slot.player.mains || [],
              playedCharacter: slot.playedCharacter || null,
              gameRank: slot.player.gameRank
                ? { rankName: slot.player.gameRank.rank_name, rankTier: slot.player.gameRank.rank_tier ?? null }
                : null,
              opponentTeamAvgRating: null,
            };
          });

      const teamAPlayers = extractPlayers(match.teamA);
      const teamBPlayers = extractPlayers(match.teamB);

      const avgRating = (players) => {
        const rated = players.filter(p => p.ratingBefore != null);
        return rated.length > 0 ? rated.reduce((sum, p) => sum + p.ratingBefore, 0) / rated.length : null;
      };
      const teamAAvg = avgRating(teamAPlayers);
      const teamBAvg = avgRating(teamBPlayers);
      for (const p of teamAPlayers) p.opponentTeamAvgRating = teamBAvg;
      for (const p of teamBPlayers) p.opponentTeamAvgRating = teamAAvg;

      newHistoryEntries.push({
        round: currentRound,
        lobbyId: lobby.id,
        lobbyName: lobby.name,
        matchId: match.id,
        matchKey: `round${currentRound}_lobby${lobbyIdx}_match${matchIdx}`,
        winner: match.winner,
        teamA: { players: teamAPlayers },
        teamB: { players: teamBPlayers },
        timestamp,
      });
    }
  }

  // Get current ratings — from demo_players map (demo sessions) or TrialSignup (real sessions)
  const playerIds = Array.from(playerIdsInMatches);
  let currentRatingsMap = new Map();
  if (demoRatings) {
    for (const id of playerIds) {
      const p = demoRatings.get(id);
      currentRatingsMap.set(id, {
        playerId: id,
        playerName: p?.name || 'Unknown',
        currentRating: p?.rating ?? null,
        roleRatings: p?.role_ratings ?? null,
      });
    }
  } else if (playerIds.length > 0) {
    const ratingsResult = await db.query(
      `SELECT signup_id, player_name, rating, role_ratings FROM TrialSignup
       WHERE signup_id = ANY($1)`,
      [playerIds]
    );
    for (const row of ratingsResult.rows) {
      currentRatingsMap.set(row.signup_id, {
        playerId: row.signup_id,
        playerName: row.player_name,
        currentRating: row.rating != null ? parseFloat(row.rating) : null,
        roleRatings: row.role_ratings || null,
      });
    }
  }

  const existingHistory = lobbyState.matchHistory || [];
  const currentRatings = playerIds.map(id =>
    currentRatingsMap.get(id) || {
      playerId: id, playerName: 'Unknown', currentRating: null, roleRatings: null,
    }
  );

  const { updatedRatings } = calculateRatingUpdates({
    matchHistory: newHistoryEntries,
    currentRatings,
  });

  // Write updated ratings back — skip for demo sessions (caller persists via demo_players)
  if (!demoRatings) {
    for (const { playerId, newRating, roleRatings } of updatedRatings) {
      await db.query(
        'UPDATE TrialSignup SET rating = $1, role_ratings = $2 WHERE signup_id = $3',
        [newRating, JSON.stringify(roleRatings), playerId]
      );
    }
  }

  // Backfill ratingAfter into history entries
  const newRatingMap = new Map(updatedRatings.map(r => [r.playerId, r.newRating]));
  const newRoleRatingsMap = new Map(updatedRatings.map(r => [r.playerId, r.roleRatings]));

  for (const entry of newHistoryEntries) {
    for (const team of [entry.teamA, entry.teamB]) {
      for (const player of team.players) {
        player.ratingAfter = newRatingMap.get(player.id) ?? player.ratingBefore;
        const roleRatings = newRoleRatingsMap.get(player.id);
        if (roleRatings && roleRatings[player.role]) {
          player.roleRatingAfter = {
            mu: roleRatings[player.role].mu,
            sigma: roleRatings[player.role].sigma,
          };
        }
      }
    }
  }

  const fullHistory = [...existingHistory, ...newHistoryEntries];

  const updatedLobbyState = {
    ...lobbyState,
    matchHistory: fullHistory,
    lastUpdated: timestamp,
    updatedBy: userId,
  };

  await db.query(
    'UPDATE TrialSession SET lobby_state = $1 WHERE trial_session_id = $2',
    [JSON.stringify(updatedLobbyState), trialSessionId]
  );

  return { fullHistory, updatedLobbyState, updatedRatings };
}
