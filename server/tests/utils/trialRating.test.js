import { describe, it, expect } from 'vitest';
import { calculateRatingUpdates, generateRecommendations, generateFinalTeams } from '../../utils/trialRating.js';

describe('trialRating', () => {
  it('calculates rating updates from match history', () => {
    const matchHistory = [
      {
        winner: 'teamA',
        teamA: { players: [{ id: 1, role: 'DPS' }] },
        teamB: { players: [{ id: 2, role: 'DPS' }] }
      }
    ];
    const currentRatings = [
      { playerId: 1, roleRatings: {} },
      { playerId: 2, roleRatings: {} }
    ];
    const { updatedRatings } = calculateRatingUpdates({ matchHistory, currentRatings });
    expect(updatedRatings.length).toBe(2);
    const p1 = updatedRatings.find(p => p.playerId === 1);
    const p2 = updatedRatings.find(p => p.playerId === 2);
    expect(p1.newRating).toBeGreaterThan(0);
    expect(p2.newRating).toBeGreaterThan(0);
  });

  it('generates recommendations with lobbies and slots', () => {
    const players = [
      { id: 1, name: 'A', roleRatings: {}, roleComfort: { Flex: 5 } },
      { id: 2, name: 'B', roleRatings: {}, roleComfort: { Flex: 5 } },
      { id: 3, name: 'C', roleRatings: {}, roleComfort: { Flex: 5 } },
      { id: 4, name: 'D', roleRatings: {}, roleComfort: { Flex: 5 } },
      { id: 5, name: 'E', roleRatings: {}, roleComfort: { Flex: 5 } },
      { id: 6, name: 'F', roleRatings: {}, roleComfort: { Flex: 5 } },
      { id: 7, name: 'G', roleRatings: {}, roleComfort: { Flex: 5 } },
      { id: 8, name: 'H', roleRatings: {}, roleComfort: { Flex: 5 } }
    ];
    const gameConfig = { teamSize: 4, roleSlots: [{ role: 'Flex', count: 4 }] };
    const { lobbies } = generateRecommendations({
      players,
      matchHistory: [],
      gameConfig,
      lobbyCount: 1,
      currentRound: 1,
      maxRounds: 3
    });
    expect(lobbies.length).toBe(1);
    expect(lobbies[0].matches[0].teamA.slots.length).toBe(4);
  });

  it('generates final teams with size', () => {
    const players = [
      { id: 1, display_name: 'A', trial_rating: 60 },
      { id: 2, display_name: 'B', trial_rating: 55 },
      { id: 3, display_name: 'C', trial_rating: 50 },
      { id: 4, display_name: 'D', trial_rating: 45 },
      { id: 5, display_name: 'E', trial_rating: 40 },
      { id: 6, display_name: 'F', trial_rating: 35 },
      { id: 7, display_name: 'G', trial_rating: 30 },
      { id: 8, display_name: 'H', trial_rating: 25 }
    ];
    const result = generateFinalTeams({ players, teamSize: 4 });
    expect(result.teams.length).toBe(2);
    expect(result.teams[0].players.length).toBe(4);
  });
});
