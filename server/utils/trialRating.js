/**
 * Trial Rating & Recommendation Engine
 *
 * Per-role TrueSkill rating updates and information-maximizing match
 * recommendations. See ALGORITHM.md for the full mathematical derivation.
 */

import { MU_DEFAULT, SIGMA_DEFAULT, updateMatch } from './trueskill.js';

// ─── Rating Updates ──────────────────────────────────────────────────────────

/**
 * Calculate updated per-role TrueSkill ratings for all players after a round.
 *
 * @param {Object} params
 * @param {Array} params.matchHistory  - Match results from the completed round
 * @param {Array} params.currentRatings - Players with { playerId, playerName, currentRating, roleRatings }
 * @returns {{ updatedRatings: Array<{playerId: number, newRating: number, roleRatings: Object}> }}
 */
export function calculateRatingUpdates({ matchHistory, currentRatings }) {
  // Build a working map: playerId -> { [role]: { mu, sigma, matchesInRole } }
  const ratingMap = new Map();
  for (const entry of currentRatings) {
    ratingMap.set(entry.playerId, structuredClone(entry.roleRatings || {}));
  }

  // Helper: get or initialize a player's rating for a specific role
  const getRoleRating = (playerId, role) => {
    const ratings = ratingMap.get(playerId);
    if (!ratings[role]) {
      ratings[role] = { mu: MU_DEFAULT, sigma: SIGMA_DEFAULT, matchesInRole: 0 };
    }
    return ratings[role];
  };

  // Process each match sequentially (order matters if a player appears in multiple)
  for (const match of matchHistory) {
    // Normalise winner to 'teamA' or 'teamB' (handles legacy prefixed IDs like 'lobby1-teamB')
    let winnerTeam = match.winner;
    if (winnerTeam && winnerTeam.endsWith('-teamA')) winnerTeam = 'teamA';
    else if (winnerTeam && winnerTeam.endsWith('-teamB')) winnerTeam = 'teamB';
    if (winnerTeam !== 'teamA' && winnerTeam !== 'teamB') continue;
    if (!match[winnerTeam]?.players) continue;

    const loserTeam = winnerTeam === 'teamA' ? 'teamB' : 'teamA';
    if (!match[loserTeam]?.players) continue;

    const winPlayers = match[winnerTeam].players;
    const losePlayers = match[loserTeam].players;

    // Build TrueSkill input arrays using each player's role-specific rating
    const winners = winPlayers
      .filter(p => ratingMap.has(p.id))
      .map(p => {
        const rr = getRoleRating(p.id, p.role);
        return { id: p.id, mu: rr.mu, sigma: rr.sigma, role: p.role };
      });

    const losers = losePlayers
      .filter(p => ratingMap.has(p.id))
      .map(p => {
        const rr = getRoleRating(p.id, p.role);
        return { id: p.id, mu: rr.mu, sigma: rr.sigma, role: p.role };
      });

    if (winners.length === 0 || losers.length === 0) continue;

    // Run TrueSkill update
    const updated = updateMatch({ winners, losers });

    // Write results back into the role ratings map
    for (const u of updated) {
      const rr = getRoleRating(u.id, winners.find(w => w.id === u.id)?.role || losers.find(l => l.id === u.id)?.role);
      rr.mu = u.mu;
      rr.sigma = u.sigma;
      rr.matchesInRole++;
    }
  }

  // Compute overall rating for each player (precision-weighted average of role mus)
  const updatedRatings = currentRatings.map(({ playerId }) => {
    const roleRatings = ratingMap.get(playerId) || {};
    const roles = Object.values(roleRatings);

    let overallRating;
    if (roles.length === 0) {
      overallRating = MU_DEFAULT;
    } else {
      let sumWeightedMu = 0;
      let sumPrecision = 0;
      for (const { mu, sigma } of roles) {
        const precision = 1 / (sigma * sigma);
        sumWeightedMu += mu * precision;
        sumPrecision += precision;
      }
      overallRating = sumWeightedMu / sumPrecision;
    }

    return {
      playerId,
      newRating: Math.max(0, Math.min(100, Math.round(overallRating * 10) / 10)),
      roleRatings,
    };
  });

  return { updatedRatings };
}

// ─── Recommendations ─────────────────────────────────────────────────────────

/**
 * Generate information-maximizing team recommendations for the next round.
 *
 * @param {Object} params
 * @param {Array} params.players      - All players with roleRatings, roleComfort, etc.
 * @param {Array} params.matchHistory - Full match history
 * @param {Object} params.gameConfig  - { teamSize, roleSlots, ... }
 * @param {number} params.lobbyCount  - Number of lobbies
 * @param {number} params.currentRound - Next round number
 * @returns {{ lobbies: Array }}
 */
export function generateRecommendations({ players, matchHistory, gameConfig, lobbyCount, currentRound }) {
  const roleSlots = gameConfig.roleSlots || [{ role: 'Flex', count: gameConfig.teamSize }];
  const teamSize = roleSlots.reduce((sum, s) => sum + s.count, 0);
  const playersPerLobby = teamSize * 2;
  const totalSlots = lobbyCount * playersPerLobby;

  // Expand role slots into individual slot descriptors (for both teams)
  const slotTemplate = roleSlots.flatMap(({ role, count }) =>
    Array.from({ length: count }, () => role),
  );

  // ── Phase 1: Compute per-player information scores ──
  const allRoles = roleSlots.map(s => s.role);

  const enriched = players.map(player => {
    const roleRatings = player.roleRatings || {};
    const roleComfort = player.roleComfort || {};

    // Score each role by how much info we'd gain from testing it
    const roleScores = allRoles.map(role => {
      const rr = roleRatings[role];
      const sigma = rr ? rr.sigma : SIGMA_DEFAULT;
      const comfort = roleComfort[role] ?? 3;
      // Higher sigma + decent comfort = most informative test
      const infoScore = sigma * (0.3 + 0.7 * comfort / 10);
      const mu = rr ? rr.mu : MU_DEFAULT;
      return { role, sigma, comfort, infoScore, mu };
    });

    roleScores.sort((a, b) => b.infoScore - a.infoScore);

    // Overall info need = max infoScore across roles
    const maxInfoNeed = roleScores[0]?.infoScore ?? SIGMA_DEFAULT;

    return { ...player, _roleScores: roleScores, _infoNeed: maxInfoNeed };
  });

  // ── Phase 2: Distribute players to lobbies ──
  // Sort by info need descending — most uncertain players get priority
  enriched.sort((a, b) => b._infoNeed - a._infoNeed);

  const lobbyBuckets = Array.from({ length: lobbyCount }, () => []);
  for (let i = 0; i < Math.min(enriched.length, totalSlots); i++) {
    lobbyBuckets[i % lobbyCount].push(enriched[i]);
  }

  // ── Build last-round opponent/teammate sets for avoidance ──
  const lastRound = matchHistory.filter(e => e.round === currentRound - 1);
  const recentOpponents = buildRecentOpponentMap(lastRound);

  // ── Phase 3-5: For each lobby, assign roles, balance teams, build structure ──
  const lobbies = lobbyBuckets.map((lobbyPlayers, lobbyIdx) => {
    const { teamA, teamB } = assignAndBalance(lobbyPlayers, slotTemplate, allRoles, recentOpponents);

    let slotCounter = 0;
    const makeSlots = (teamPrefix, assignments) =>
      roleSlots.flatMap(({ role, count }) =>
        Array.from({ length: count }, () => {
          const slotId = `${teamPrefix}-slot-${slotCounter++}`;
          const assignment = assignments.find(a => a.role === role && !a._placed);
          if (assignment) assignment._placed = true;
          return {
            slotId,
            role,
            player: assignment ? stripInternal(assignment.player) : null,
          };
        }),
      );

    return {
      id: lobbyIdx + 1,
      name: `Lobby ${String.fromCharCode(65 + lobbyIdx)}`,
      matches: [
        {
          id: 1,
          name: 'Match 1',
          teamA: {
            id: 'teamA',
            name: 'Team A',
            slots: makeSlots('teamA', teamA),
          },
          teamB: {
            id: 'teamB',
            name: 'Team B',
            slots: makeSlots('teamB', teamB),
          },
          status: 'pending',
        },
      ],
    };
  });

  return { lobbies };
}

// ─── Internal Helpers ────────────────────────────────────────────────────────

/**
 * Assign roles and balance teams within a single lobby.
 *
 * Phase 3: Greedy role assignment by descending infoScore.
 * Phase 4: Serpentine draft into teams, then iterative swap balancing.
 */
function assignAndBalance(lobbyPlayers, slotTemplate, _allRoles, _recentOpponents) {
  // Build all (player, role) candidates scored by info gain
  const candidates = [];
  for (const player of lobbyPlayers) {
    for (const rs of player._roleScores) {
      candidates.push({ player, role: rs.role, infoScore: rs.infoScore, mu: rs.mu });
    }
  }
  candidates.sort((a, b) => b.infoScore - a.infoScore);

  // Count available slots per role (for one team — we need 2x, one per team)
  const slotsNeeded = {};
  for (const role of slotTemplate) {
    slotsNeeded[role] = (slotsNeeded[role] || 0) + 2; // 2 teams
  }

  // Greedy assignment: pick highest-scoring unassigned (player, role) pair
  const assigned = []; // { player, role, mu }
  const assignedPlayerIds = new Set();
  const slotsFilled = {};

  for (const { player, role, mu } of candidates) {
    if (assignedPlayerIds.has(player.id)) continue;
    const filled = slotsFilled[role] || 0;
    if (filled >= (slotsNeeded[role] || 0)) continue;

    assigned.push({ player, role, mu });
    assignedPlayerIds.add(player.id);
    slotsFilled[role] = filled + 1;

    if (assigned.length >= lobbyPlayers.length) break;
  }

  // ── Phase 4: Split into teams using serpentine draft ──
  // Sort assigned by mu descending for the draft
  assigned.sort((a, b) => b.mu - a.mu);

  const teamA = [];
  const teamB = [];
  let teamASum = 0;
  let teamBSum = 0;

  for (const entry of assigned) {
    // Place on the weaker team
    if (teamA.length < slotTemplate.length && (teamASum <= teamBSum || teamB.length >= slotTemplate.length)) {
      teamA.push({ ...entry, _placed: false });
      teamASum += entry.mu;
    } else if (teamB.length < slotTemplate.length) {
      teamB.push({ ...entry, _placed: false });
      teamBSum += entry.mu;
    } else {
      teamA.push({ ...entry, _placed: false });
      teamASum += entry.mu;
    }
  }

  // ── Iterative swap balancing ──
  for (let iter = 0; iter < 20; iter++) {
    let improved = false;
    const currentDiff = Math.abs(avgMu(teamA) - avgMu(teamB));

    for (let ai = 0; ai < teamA.length; ai++) {
      for (let bi = 0; bi < teamB.length; bi++) {
        if (teamA[ai].role !== teamB[bi].role) continue;

        const newTeamASum = teamA.reduce((s, e, i) => s + (i === ai ? teamB[bi].mu : e.mu), 0);
        const newTeamBSum = teamB.reduce((s, e, i) => s + (i === bi ? teamA[ai].mu : e.mu), 0);
        const newDiff = Math.abs(
          (teamA.length > 0 ? newTeamASum / teamA.length : 0) -
          (teamB.length > 0 ? newTeamBSum / teamB.length : 0),
        );

        if (newDiff < currentDiff - 0.5) {
          const tmp = teamA[ai];
          teamA[ai] = { ...teamB[bi], _placed: false };
          teamB[bi] = { ...tmp, _placed: false };
          improved = true;
          break;
        }
      }
      if (improved) break;
    }
    if (!improved) break;
  }

  return { teamA, teamB };
}

/** Compute average mu for a team assignment array. */
function avgMu(team) {
  if (team.length === 0) return 0;
  return team.reduce((sum, e) => sum + e.mu, 0) / team.length;
}

/** Build a map of playerId -> Set<opponentId> from the last round's history. */
function buildRecentOpponentMap(lastRoundEntries) {
  const map = new Map();
  for (const entry of lastRoundEntries) {
    const teamAIds = entry.teamA.players.map(p => p.id);
    const teamBIds = entry.teamB.players.map(p => p.id);
    for (const pid of teamAIds) {
      if (!map.has(pid)) map.set(pid, new Set());
      for (const oid of teamBIds) map.get(pid).add(oid);
    }
    for (const pid of teamBIds) {
      if (!map.has(pid)) map.set(pid, new Set());
      for (const oid of teamAIds) map.get(pid).add(oid);
    }
  }
  return map;
}

/** Strip internal enrichment fields before placing a player in a slot. */
function stripInternal(player) {
  const { _roleScores, _infoNeed, ...clean } = player;
  return clean;
}
