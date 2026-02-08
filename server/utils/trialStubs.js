/**
 * Trial Rating & Recommendation Stubs
 *
 * These are placeholder functions for the trial round loop.
 * Replace the implementations with your own algorithms.
 */

/**
 * Calculate updated ratings for players after a round of matches.
 *
 * @param {Object} params
 * @param {Array<{round: number, lobbyId: number, lobbyName: string, matchId: number,
 *   winner: 'teamA'|'teamB',
 *   teamA: {players: Array<{id: number, name: string, role: string, ratingBefore: number|null}>},
 *   teamB: {players: Array<{id: number, name: string, role: string, ratingBefore: number|null}>},
 *   timestamp: string}>} params.matchHistory - Match results from the completed round
 * @param {Array<{playerId: number, playerName: string, currentRating: number|null}>} params.currentRatings
 *   - All players with their current ratings
 *
 * @returns {{ updatedRatings: Array<{playerId: number, newRating: number}> }}
 *
 * Implementation ideas:
 * - Elo-style system: winners gain rating, losers lose rating
 * - Factor in opponent strength (average rating of opposing team)
 * - Weight by role performance if you have per-player stats
 * - Handle unrated players (null ratings) with a default starting value
 * - Consider diminishing returns for players with many matches
 */
export function calculateRatingUpdates({ matchHistory, currentRatings }) {
  // STUB: Returns current ratings unchanged (null ratings default to 5.0)
  return {
    updatedRatings: currentRatings.map(({ playerId, currentRating }) => ({
      playerId,
      newRating: currentRating != null ? currentRating : 5.0,
    })),
  };
}

/**
 * Generate recommended team assignments for the next round.
 *
 * @param {Object} params
 * @param {Array<{id: number, name: string, rank: string, roles: string[],
 *   roleComfort: Record<string, number>, trialRating: number|null,
 *   mains?: Array<{id: string, name: string, icon: string}>,
 *   gameRank?: object}>} params.players - All available players with updated ratings
 * @param {Array} params.matchHistory - Full match history across all rounds
 * @param {{name: string, teamSize: number, roleSlots?: Array<{role: string, count: number}>,
 *   showMains?: boolean}} params.gameConfig - Game configuration
 * @param {number} params.lobbyCount - Number of lobbies to fill
 * @param {number} params.currentRound - The new round number
 *
 * @returns {{ lobbies: Array }} - Fully formed lobby structures with player assignments
 *
 * Implementation ideas:
 * - Balance teams by average rating
 * - Assign players to their preferred/comfortable roles
 * - Avoid repeat matchups from previous rounds
 * - Separate players who were on the same team last round
 * - Handle odd player counts (some lobbies may have fewer players)
 * - Consider role comfort scores when assigning roles
 */
export function generateRecommendations({ players, matchHistory, gameConfig, lobbyCount, currentRound }) {
  // STUB: Returns empty lobbies — organiser assigns players manually
  const lobbies = [];
  for (let i = 0; i < lobbyCount; i++) {
    const roleSlots = gameConfig.roleSlots || [{ role: 'Flex', count: gameConfig.teamSize }];
    let slotCounter = 0;

    const makeSlots = (teamPrefix) =>
      roleSlots.flatMap(({ role, count }) =>
        Array.from({ length: count }, () => ({
          slotId: `${teamPrefix}-slot-${slotCounter++}`,
          role,
          player: null,
        }))
      );

    lobbies.push({
      id: i + 1,
      name: `Lobby ${String.fromCharCode(65 + i)}`,
      matches: [
        {
          id: 1,
          name: 'Match 1',
          teamA: { id: `lobby${i + 1}-teamA`, name: 'Team A', slots: makeSlots('teamA') },
          teamB: { id: `lobby${i + 1}-teamB`, name: 'Team B', slots: makeSlots('teamB') },
          status: 'pending',
        },
      ],
    });
  }

  return { lobbies };
}
