import React, { useState } from 'react';
import { getPlayersFromTeam } from '../utils/matchUtils';
import { TeamSection } from './TeamSection';
import { PlayerCard } from './PlayerCard';
import { ManualAdjustModal } from './ManualAdjustModal';
import { ContextMenu, type ContextMenuAction } from './ContextMenu';
import type {
  Player,
  Lobby,
  Match,
  GameConfig,
  GameConfigs,
  PlayerNotes,
  CollapsedLobbies
} from '../types';

const TrialsPage: React.FC = () => {
  const [currentRound, setCurrentRound] = useState<number>(1);
  const [playerFilterRole, setPlayerFilterRole] = useState<string>('all');
  const [playerFilterRank, setPlayerFilterRank] = useState<string>('all');
  const [playerFilterAvailability, setPlayerFilterAvailability] = useState<string>('all');
  const [playerNotes, setPlayerNotes] = useState<PlayerNotes>({});
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [collapsedLobbies, setCollapsedLobbies] = useState<CollapsedLobbies>({});
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    lobbyIndex: number | null;
    matchIndex: number | null;
  }>({
    isOpen: false,
    lobbyIndex: null,
    matchIndex: null
  });
  const [contextMenu, setContextMenu] = useState<{
    isOpen: boolean;
    x: number;
    y: number;
    player: Player | null;
  }>({
    isOpen: false,
    x: 0,
    y: 0,
    player: null
  });

  // Current game being played (would come from previous page)
  const currentGame: string = 'overwatch';

  // Game configurations
  const gameConfigs: GameConfigs = {
    'splatoon': {
      name: 'Splatoon',
      teamSize: 4,
      roleSlots: [
        { role: 'Flex', count: 4 }
      ]
    },
    'league': {
      name: 'League of Legends',
      teamSize: 5,
      roleSlots: [
        { role: 'Top', count: 1 },
        { role: 'Jungle', count: 1 },
        { role: 'Mid', count: 1 },
        { role: 'ADC', count: 1 },
        { role: 'Support', count: 1 }
      ]
    },
    'overwatch': {
      name: 'Overwatch',
      teamSize: 5,
      roleSlots: [
        { role: 'Tank', count: 1 },
        { role: 'Damage', count: 2, displayName: 'DPS' },
        { role: 'Support', count: 2 }
      ]
    },
    'siege': {
      name: 'Rainbow Six Siege',
      teamSize: 5,
      roleSlots: [
        { role: 'Flex', count: 5 }
      ]
    },
    'rocketleague': {
      name: 'Rocket League',
      teamSize: 3,
      roleSlots: [
        { role: 'Flex', count: 3 }
      ]
    },
    'csgo': {
      name: 'CS:GO',
      teamSize: 5,
      roleSlots: [
        { role: 'Entry', count: 1 },
        { role: 'AWP', count: 1 },
        { role: 'Support', count: 1 },
        { role: 'Lurker', count: 1 },
        { role: 'IGL', count: 1, displayName: 'IGL/Support' }
      ]
    },
    'valorant': {
      name: 'Valorant',
      teamSize: 5,
      roleSlots: [
        { role: 'Duelist', count: 2 },
        { role: 'Controller', count: 1 },
        { role: 'Initiator', count: 1 },
        { role: 'Sentinel', count: 1 }
      ]
    }
  };

  const gameConfig: GameConfig = gameConfigs[currentGame];

  // Lobbies with matches in new slot-based format
  const [lobbies, setLobbies] = useState<Lobby[]>([
    {
      id: 1,
      name: 'Lobby Alpha',
      matches: [
        {
          id: 1,
          name: 'Match 1',
          teamA: {
            id: 'teamA',
            name: 'Team A',
            slots: [
              { slotId: 'teamA-Tank-0', role: 'Tank', player: { id: 1, name: 'ShieldHero', rank: 'Diamond', roles: ['Tank'], availability: 'Weekends', roleComfort: { Tank: 8, Damage: 8, Support: 4 }, trialRating: 8.5 } }, // Tied Tank/Damage
              { slotId: 'teamA-Damage-0', role: 'Damage', player: { id: 2, name: 'DeadEye', rank: 'Diamond', roles: ['Damage'], availability: 'Flexible', roleComfort: { Tank: 2, Damage: 6, Support: 3 }, trialRating: 6.5 } },
              { slotId: 'teamA-Damage-1', role: 'Damage', player: { id: 3, name: 'PhoenixFlame', rank: 'Gold', roles: ['Damage'], availability: 'Weekdays', roleComfort: { Tank: 3, Damage: 10, Support: 5 }, trialRating: 8.0 } },
              { slotId: 'teamA-Support-0', role: 'Support', player: { id: 4, name: 'MercyMain', rank: 'Platinum', roles: ['Support'], availability: 'Weekends', roleComfort: { Tank: 2, Damage: 4, Support: 8 }, trialRating: 7.5 } },
              { slotId: 'teamA-Support-1', role: 'Support', player: { id: 5, name: 'BapWindow', rank: 'Diamond', roles: ['Support'], availability: 'Evenings', roleComfort: { Tank: 3, Damage: 5, Support: 6 }, trialRating: 8.0 } }
            ]
          },
          teamB: {
            id: 'teamB',
            name: 'Team B',
            slots: [
              { slotId: 'teamB-Tank-0', role: 'Tank', player: { id: 6, name: 'BallPlayer', rank: 'Master', roles: ['Tank'], availability: 'Flexible', roleComfort: { Tank: 10, Damage: 6, Support: 4 }, trialRating: 9.5 } },
              { slotId: 'teamB-Damage-0', role: 'Damage', player: { id: 7, name: 'TracerOTP', rank: 'Gold', roles: ['Damage'], availability: 'Flexible', roleComfort: { Tank: 7, Damage: 7, Support: 7 }, trialRating: 7.0 } }, // All tied
              { slotId: 'teamB-Damage-1', role: 'Damage', player: { id: 8, name: 'SojournAim', rank: 'Diamond', roles: ['Damage'], availability: 'Weekends', roleComfort: { Tank: 4, Damage: 9, Support: 9 }, trialRating: 8.5 } }, // Tied Damage/Support
              { slotId: 'teamB-Support-0', role: 'Support', player: { id: 9, name: 'LucioSpeed', rank: 'Diamond', roles: ['Support'], availability: 'Evenings', roleComfort: { Tank: 3, Damage: 5, Support: 8 }, trialRating: 7.5 } },
              { slotId: 'teamB-Support-1', role: 'Support', player: { id: 10, name: 'AnaSnipes', rank: 'Platinum', roles: ['Support'], availability: 'Flexible', roleComfort: { Tank: 2, Damage: 6, Support: 10 }, trialRating: 8.5 } }
            ]
          }
        }
      ]
    },
    {
      id: 2,
      name: 'Lobby Beta',
      matches: [
        {
          id: 2,
          name: 'Match 1',
          teamA: {
            id: 'teamA',
            name: 'Team A',
            slots: [
              { slotId: 'teamA-Tank-0', role: 'Tank', player: null },
              { slotId: 'teamA-Damage-0', role: 'Damage', player: null },
              { slotId: 'teamA-Damage-1', role: 'Damage', player: null },
              { slotId: 'teamA-Support-0', role: 'Support', player: null },
              { slotId: 'teamA-Support-1', role: 'Support', player: null }
            ]
          },
          teamB: {
            id: 'teamB',
            name: 'Team B',
            slots: [
              { slotId: 'teamB-Tank-0', role: 'Tank', player: null },
              { slotId: 'teamB-Damage-0', role: 'Damage', player: null },
              { slotId: 'teamB-Damage-1', role: 'Damage', player: null },
              { slotId: 'teamB-Support-0', role: 'Support', player: null },
              { slotId: 'teamB-Support-1', role: 'Support', player: null }
            ]
          }
        }
      ]
    },
    {
      id: 3,
      name: 'Lobby Gamma',
      matches: [
        {
          id: 3,
          name: 'Match 1',
          teamA: {
            id: 'teamA',
            name: 'Team A',
            slots: [
              { slotId: 'teamA-Tank-0', role: 'Tank', player: null },
              { slotId: 'teamA-Damage-0', role: 'Damage', player: null },
              { slotId: 'teamA-Damage-1', role: 'Damage', player: null },
              { slotId: 'teamA-Support-0', role: 'Support', player: null },
              { slotId: 'teamA-Support-1', role: 'Support', player: null }
            ]
          },
          teamB: {
            id: 'teamB',
            name: 'Team B',
            slots: [
              { slotId: 'teamB-Tank-0', role: 'Tank', player: null },
              { slotId: 'teamB-Damage-0', role: 'Damage', player: null },
              { slotId: 'teamB-Damage-1', role: 'Damage', player: null },
              { slotId: 'teamB-Support-0', role: 'Support', player: null },
              { slotId: 'teamB-Support-1', role: 'Support', player: null }
            ]
          }
        }
      ]
    }
  ]);

  // Unassigned players (not in any match yet)
  const unassignedPlayers: Player[] = [
    { id: 100, name: 'ReinMain', rank: 'Platinum', roles: ['Tank'], availability: 'Weekends', comfort: 3, roleComfort: { Tank: 6, Damage: 2, Support: 3 }, trialRating: null },
    { id: 101, name: 'HanzoOnly', rank: 'Diamond', roles: ['Damage'], availability: 'Evenings', comfort: 4, roleComfort: { Tank: 3, Damage: 8, Support: 3 }, trialRating: null },
    { id: 102, name: 'FlexSupport', rank: 'Gold', roles: ['Support'], availability: 'Flexible', comfort: 4, roleComfort: { Tank: 3, Damage: 4, Support: 8 }, trialRating: null },
    { id: 103, name: 'SymTurrets', rank: 'Platinum', roles: ['Damage'], availability: 'Weekdays', comfort: 3, roleComfort: { Tank: 2, Damage: 6, Support: 3 }, trialRating: null },
    { id: 104, name: 'DVaMain', rank: 'Diamond', roles: ['Tank'], availability: 'Weekends', comfort: 5, roleComfort: { Tank: 10, Damage: 6, Support: 4 }, trialRating: null },
    { id: 105, name: 'KirikoFlex', rank: 'Master', roles: ['Support'], availability: 'Flexible', comfort: 5, roleComfort: { Tank: 4, Damage: 6, Support: 10 }, trialRating: null }
  ];

  // Filter unassigned players
  const filteredPlayers: Player[] = unassignedPlayers.filter(player => {
    if (playerFilterRole !== 'all' && !player.roles.some(role => role.toLowerCase() === playerFilterRole.toLowerCase())) {
      return false;
    }
    if (playerFilterRank !== 'all' && player.rank.toLowerCase() !== playerFilterRank.toLowerCase()) {
      return false;
    }
    if (playerFilterAvailability !== 'all' && player.availability.toLowerCase() !== playerFilterAvailability.toLowerCase()) {
      return false;
    }
    return true;
  });

  const handleAddNote = (playerId: number): void => {
    setEditingNoteId(playerId);
  };

  const handleSaveNote = (playerId: number, note: string): void => {
    setPlayerNotes({ ...playerNotes, [playerId]: note });
    setEditingNoteId(null);
  };

  const toggleLobby = (lobbyId: number): void => {
    setCollapsedLobbies(prev => ({
      ...prev,
      [lobbyId]: !prev[lobbyId]
    }));
  };

  const handleReportWin = (lobbyId: string, matchId: string, team: string): void => {
    // Placeholder for win reporting logic
    alert(`Team ${team} won in ${lobbyId} - ${matchId}`);
  };

  const handleManualAdjust = (lobbyIndex: number, matchIndex: number): void => {
    setModalState({
      isOpen: true,
      lobbyIndex,
      matchIndex
    });
  };

  const handleModalClose = (): void => {
    setModalState({
      isOpen: false,
      lobbyIndex: null,
      matchIndex: null
    });
  };

  const handleModalSave = (updatedMatch: Match, updatedUnassigned: Player[]): void => {
    if (modalState.lobbyIndex === null || modalState.matchIndex === null) return;

    // Update the lobbies state with the new match data
    setLobbies(prevLobbies => {
      return prevLobbies.map((lobby, lIdx) => {
        if (lIdx !== modalState.lobbyIndex) return lobby;

        return {
          ...lobby,
          matches: lobby.matches.map((match, mIdx) => {
            if (mIdx !== modalState.matchIndex) return match;
            return updatedMatch;
          })
        };
      });
    });

    // Note: unassignedPlayers is derived from lobbies, so it will update automatically
    handleModalClose();
  };

  const handleContextMenu = (e: React.MouseEvent, player: Player): void => {
    e.preventDefault();
    setContextMenu({
      isOpen: true,
      x: e.clientX,
      y: e.clientY,
      player
    });
  };

  const handleContextMenuClose = (): void => {
    setContextMenu({
      isOpen: false,
      x: 0,
      y: 0,
      player: null
    });
  };

  const handleMoveToUnassigned = (player: Player): void => {
    // Remove player from all team slots
    setLobbies(prevLobbies => {
      return prevLobbies.map(lobby => ({
        ...lobby,
        matches: lobby.matches.map(match => ({
          ...match,
          teamA: {
            ...match.teamA,
            slots: match.teamA.slots.map(slot =>
              slot.player?.id === player.id ? { ...slot, player: null } : slot
            )
          },
          teamB: {
            ...match.teamB,
            slots: match.teamB.slots.map(slot =>
              slot.player?.id === player.id ? { ...slot, player: null } : slot
            )
          }
        }))
      }));
    });
    handleContextMenuClose();
  };

  const handleAssignToSlot = (player: Player, lobbyIndex: number, matchIndex: number, slotId: string): void => {
    setLobbies(prevLobbies => {
      return prevLobbies.map((lobby, lIdx) => {
        if (lIdx !== lobbyIndex) return lobby;

        return {
          ...lobby,
          matches: lobby.matches.map((match, mIdx) => {
            if (mIdx !== matchIndex) return match;

            return {
              ...match,
              teamA: {
                ...match.teamA,
                slots: match.teamA.slots.map(slot =>
                  slot.slotId === slotId ? { ...slot, player } : slot
                )
              },
              teamB: {
                ...match.teamB,
                slots: match.teamB.slots.map(slot =>
                  slot.slotId === slotId ? { ...slot, player } : slot
                )
              }
            };
          })
        };
      });
    });
    handleContextMenuClose();
  };

  // Check if player is currently assigned to a team
  const isPlayerAssigned = (player: Player | null): boolean => {
    if (!player) return false;
    return lobbies.some(lobby =>
      lobby.matches.some(match =>
        [...match.teamA.slots, ...match.teamB.slots].some(slot => slot.player?.id === player.id)
      )
    );
  };

  // Get all empty slots across all lobbies for unassigned players
  const getAvailableSlots = (): Array<{
    lobbyIndex: number;
    lobbyName: string;
    matchIndex: number;
    matchName: string;
    slotId: string;
    role: string;
    teamName: string;
  }> => {
    const slots: Array<{
      lobbyIndex: number;
      lobbyName: string;
      matchIndex: number;
      matchName: string;
      slotId: string;
      role: string;
      teamName: string;
    }> = [];

    lobbies.forEach((lobby, lobbyIndex) => {
      lobby.matches.forEach((match, matchIndex) => {
        // Check Team A slots
        match.teamA.slots.forEach(slot => {
          if (slot.player === null) {
            slots.push({
              lobbyIndex,
              lobbyName: lobby.name,
              matchIndex,
              matchName: match.name,
              slotId: slot.slotId,
              role: slot.role,
              teamName: 'Team A'
            });
          }
        });

        // Check Team B slots
        match.teamB.slots.forEach(slot => {
          if (slot.player === null) {
            slots.push({
              lobbyIndex,
              lobbyName: lobby.name,
              matchIndex,
              matchName: match.name,
              slotId: slot.slotId,
              role: slot.role,
              teamName: 'Team B'
            });
          }
        });
      });
    });

    return slots;
  };

  // Dynamic context menu actions based on player state
  const getContextMenuActions = (player: Player | null): ContextMenuAction[] => {
    if (!player) return [];

    const isAssigned = isPlayerAssigned(player);

    if (isAssigned) {
      // Player is assigned - show option to move to unassigned
      return [
        {
          label: 'Move to Unassigned',
          onClick: handleMoveToUnassigned,
          icon: (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          )
        }
      ];
    } else {
      // Player is unassigned - show available slots grouped by lobby
      const availableSlots = getAvailableSlots();

      if (availableSlots.length === 0) {
        return [
          {
            label: 'No available slots',
            disabled: true,
            icon: (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            )
          }
        ];
      }

      // Group slots by lobby
      const slotsByLobby = availableSlots.reduce((acc, slot) => {
        if (!acc[slot.lobbyName]) {
          acc[slot.lobbyName] = [];
        }
        acc[slot.lobbyName].push(slot);
        return acc;
      }, {} as Record<string, typeof availableSlots>);

      // Create hierarchical menu structure
      return Object.entries(slotsByLobby).map(([lobbyName, slots]) => ({
        label: lobbyName,
        icon: (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
        ),
        children: slots.map(slot => ({
          label: `${slot.matchName} - ${slot.teamName} (${slot.role})`,
          onClick: () => handleAssignToSlot(player, slot.lobbyIndex, slot.matchIndex, slot.slotId),
          icon: (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
          )
        }))
      }));
    }
  };

  const totalAssignedPlayers: number = lobbies.reduce((sum, lobby) =>
    sum + lobby.matches.reduce((matchSum, match) =>
      matchSum + getPlayersFromTeam(match.teamA).length + getPlayersFromTeam(match.teamB).length, 0), 0);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white p-3 sm:p-6">
      {/* Header */}
      <div className="max-w-7xl mx-auto mb-4 sm:mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-5xl font-bold mb-1 sm:mb-2 bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
              Trials
            </h1>
            <p className="text-sm sm:text-base text-slate-400">Manage and evaluate esports trial participants</p>
          </div>
          <div className="sm:text-right">
            <p className="text-xs sm:text-sm text-slate-400 mb-1">Current Game</p>
            <div className="flex items-center gap-2">
              <p className="text-lg sm:text-2xl font-bold text-blue-300">{gameConfig.name}</p>
              <span className="px-2 sm:px-3 py-1 bg-purple-600/30 text-purple-300 rounded-md border border-purple-500/30 text-xs sm:text-sm">
                {gameConfig.teamSize}v{gameConfig.teamSize}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Round Indicator */}
      <div className="max-w-7xl mx-auto mb-4 sm:mb-6">
        <div className="relative bg-gradient-to-r from-purple-600 to-blue-600 rounded-xl overflow-hidden shadow-2xl">
          <div className="absolute inset-0 bg-black/10"></div>
          <div className="relative px-4 sm:px-8 py-5 sm:py-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
              {/* Round Number */}
              <div className="flex items-baseline gap-3">
                <div className="text-base sm:text-lg font-medium text-white/80">Round</div>
                <div className="text-5xl sm:text-6xl font-black tracking-tight">{currentRound}</div>
              </div>

              {/* Stats */}
              <div className="flex items-center gap-6 sm:gap-8">
                <div className="flex flex-col">
                  <div className="text-2xl sm:text-3xl font-bold">{totalAssignedPlayers}</div>
                  <div className="text-xs sm:text-sm font-medium text-white/70 uppercase tracking-wide">In Match</div>
                </div>
                <div className="w-px h-12 bg-white/20"></div>
                <div className="flex flex-col">
                  <div className="text-2xl sm:text-3xl font-bold">{unassignedPlayers.length}</div>
                  <div className="text-xs sm:text-sm font-medium text-white/70 uppercase tracking-wide">Waiting</div>
                </div>
              </div>

              {/* Navigation */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentRound(Math.max(1, currentRound - 1))}
                  disabled={currentRound === 1}
                  className="p-2 sm:p-2.5 bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-all backdrop-blur-sm border border-white/10"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <button
                  onClick={() => setCurrentRound(currentRound + 1)}
                  className="px-4 sm:px-5 py-2 sm:py-2.5 bg-white/10 hover:bg-white/20 rounded-lg transition-all backdrop-blur-sm border border-white/10 font-semibold text-sm sm:text-base"
                >
                  Next Round
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
          {/* Lobbies Section - Takes 2/3 width */}
          <div className="xl:col-span-2 space-y-4 sm:space-y-6">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-200 mb-3 sm:mb-4">Active Lobbies</h2>
            {lobbies.map((lobby, lobbyIndex) => {
              const totalPlayers = lobby.matches.reduce((sum, match) => sum + getPlayersFromTeam(match.teamA).length + getPlayersFromTeam(match.teamB).length, 0);

              return (
              <div
                key={lobby.id}
                className="bg-slate-800/50 backdrop-blur-sm rounded-lg border border-slate-700 overflow-hidden"
              >
                {/* Lobby Header */}
                <div
                  className="bg-gradient-to-r from-slate-700 to-slate-800 px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-600 cursor-pointer hover:from-slate-600 hover:to-slate-700 transition-colors"
                  onClick={() => toggleLobby(lobby.id)}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 flex-1">
                      <button className="text-slate-400 hover:text-white transition-colors">
                        {collapsedLobbies[lobby.id] ? (
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>
                        ) : (
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        )}
                      </button>
                      <div>
                        <h3 className="text-lg sm:text-xl font-bold text-blue-300">{lobby.name}</h3>
                        <p className="text-xs sm:text-sm text-slate-400 mt-1">
                          {totalPlayers} players
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Matches */}
                {!collapsedLobbies[lobby.id] && (
                  <div className="p-4 space-y-4">
                    {lobby.matches.map((match, matchIndex) => (
                    <div
                      key={match.id}
                      className="bg-slate-700/30 rounded-lg border border-slate-600 overflow-hidden"
                    >
                      {/* Match Header */}
                      <div className="bg-slate-700/50 px-4 py-2 border-b border-slate-600 flex items-center justify-between">
                        <h4 className="font-semibold text-base text-slate-200">{match.name}</h4>
                        <button
                          onClick={() => handleManualAdjust(lobbyIndex, matchIndex)}
                          className="bg-slate-600 hover:bg-slate-500 px-3 py-1 rounded text-xs font-medium transition-colors"
                        >
                          Manual Adjust
                        </button>
                      </div>

                      {/* Teams Container */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x divide-slate-600">
                        <TeamSection
                          team={match.teamA}
                          teamColor="blue"
                          roleSlots={gameConfig.roleSlots!}
                          lobbyName={lobby.name}
                          matchName={match.name}
                          playerNotes={playerNotes}
                          editingNoteId={editingNoteId}
                          onAddNote={handleAddNote}
                          onSaveNote={handleSaveNote}
                          setEditingNoteId={setEditingNoteId}
                          onReportWin={handleReportWin}
                          onContextMenu={handleContextMenu}
                        />
                        <TeamSection
                          team={match.teamB}
                          teamColor="orange"
                          roleSlots={gameConfig.roleSlots!}
                          lobbyName={lobby.name}
                          matchName={match.name}
                          playerNotes={playerNotes}
                          editingNoteId={editingNoteId}
                          onAddNote={handleAddNote}
                          onSaveNote={handleSaveNote}
                          setEditingNoteId={setEditingNoteId}
                          onReportWin={handleReportWin}
                          onContextMenu={handleContextMenu}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

        {/* Unassigned Players Section - Takes 1/3 width */}
        <div className="xl:col-span-1">
          <div className="bg-slate-800/50 backdrop-blur-sm rounded-lg border border-slate-700 overflow-hidden sticky top-6">
            {/* Header */}
            <div className="bg-gradient-to-r from-slate-700 to-slate-800 px-4 py-3 border-b border-slate-600">
              <h3 className="text-lg font-bold text-slate-200">Unassigned Players</h3>
              <p className="text-sm text-slate-400 mt-1">{filteredPlayers.length} player{filteredPlayers.length !== 1 ? 's' : ''}</p>
            </div>

            {/* Filters */}
            <div className="p-4 border-b border-slate-600 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Role</label>
                <select
                  value={playerFilterRole}
                  onChange={(e) => setPlayerFilterRole(e.target.value)}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Roles</option>
                  <option value="tank">Tank</option>
                  <option value="damage">Damage</option>
                  <option value="support">Support</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Rank</label>
                <select
                  value={playerFilterRank}
                  onChange={(e) => setPlayerFilterRank(e.target.value)}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Ranks</option>
                  <option value="master">Master</option>
                  <option value="diamond">Diamond</option>
                  <option value="platinum">Platinum</option>
                  <option value="gold">Gold</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Availability</label>
                <select
                  value={playerFilterAvailability}
                  onChange={(e) => setPlayerFilterAvailability(e.target.value)}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All</option>
                  <option value="weekdays">Weekdays</option>
                  <option value="weekends">Weekends</option>
                  <option value="evenings">Evenings</option>
                  <option value="flexible">Flexible</option>
                </select>
              </div>
            </div>

            {/* Player List */}
            <div className="p-3 space-y-2 max-h-[600px] overflow-y-auto">
              {filteredPlayers.length > 0 ? (
                filteredPlayers.map((player) => (
                  <PlayerCard
                    key={player.id}
                    player={player}
                    teamColor="purple"
                    playerNotes={playerNotes}
                    editingNoteId={editingNoteId}
                    onAddNote={handleAddNote}
                    onSaveNote={handleSaveNote}
                    setEditingNoteId={setEditingNoteId}
                    onContextMenu={handleContextMenu}
                  />
                ))
              ) : (
                <div className="text-center py-8 text-slate-400">
                  <p className="text-sm">No players match filters</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

    {/* Manual Adjustment Modal */}
    {modalState.isOpen && modalState.lobbyIndex !== null && modalState.matchIndex !== null && (
      <ManualAdjustModal
        isOpen={modalState.isOpen}
        onClose={handleModalClose}
        match={lobbies[modalState.lobbyIndex].matches[modalState.matchIndex]}
        gameConfig={gameConfig}
        onSaveChanges={handleModalSave}
        unassignedPlayers={unassignedPlayers}
        playerNotes={playerNotes}
        editingNoteId={editingNoteId}
        onAddNote={handleAddNote}
        onSaveNote={handleSaveNote}
        setEditingNoteId={setEditingNoteId}
        lobbyName={lobbies[modalState.lobbyIndex].name}
      />
    )}

    {/* Context Menu */}
    <ContextMenu
      isOpen={contextMenu.isOpen}
      x={contextMenu.x}
      y={contextMenu.y}
      player={contextMenu.player}
      onClose={handleContextMenuClose}
      actions={getContextMenuActions(contextMenu.player)}
    />
    </div>
  );
};

export default TrialsPage;
