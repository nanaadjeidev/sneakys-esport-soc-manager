import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getPlayersFromTeam } from '../utils/matchUtils';
import { TeamSection } from './TeamSection';
import { PlayerCard } from './PlayerCard';
import { ManualAdjustModal } from './ManualAdjustModal';
import { RoundReviewModal } from './RoundReviewModal';
import { ContextMenu, type ContextMenuAction } from './ContextMenu';
import { ThemeToggle } from './ThemeToggle';
import { useTheme } from '../contexts/ThemeContext';
import { useTrialSocket } from '../hooks/useTrialSocket';
import type {
  Player,
  Lobby,
  Match,
  MatchStatus,
  GameConfig,
  GameConfigs,
  PlayerNotes,
  CollapsedLobbies,
  RoundTransitionState
} from '../types';

// FEATURE FLAG: Set to true to enable game switcher (disabled when in active trial)
const ENABLE_GAME_SWITCHER = true;

const TrialsPage: React.FC = () => {
  const { theme } = useTheme();
  const navigate = useNavigate();
  const { uni_id, trial_session_id } = useParams<{ uni_id: string; trial_session_id: string }>();

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [currentRound, setCurrentRound] = useState<number>(1);
  const [playerFilterRole, setPlayerFilterRole] = useState<string>('all');
  const [playerFilterRank, setPlayerFilterRank] = useState<string>('all');
  const [playerFilterAvailability, setPlayerFilterAvailability] = useState<string>('all');
  const [playerFilterMains, setPlayerFilterMains] = useState<string[]>([]); // Multi-select for mainsM

  // Dynamic filter options extracted from game data
  const [availableRoles, setAvailableRoles] = useState<string[]>([]);
  const [availableRanks, setAvailableRanks] = useState<string[]>([]);
  const [availableAvailabilities, setAvailableAvailabilities] = useState<string[]>([]);
  const [availableMains, setAvailableMains] = useState<Array<{id: string, name: string, icon: string}>>([]);
  const [mainsFilterCollapsed, setMainsFilterCollapsed] = useState<boolean>(true);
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
  const [showPlayerPanel, setShowPlayerPanel] = useState(false);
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
  const [roundTransition, setRoundTransition] = useState<RoundTransitionState>({
    isOpen: false,
    isLoading: false,
    recommendedLobbies: null,
    updatedPlayers: null,
    error: null,
  });

  // Default fallback data - Test data as fallback
  const defaultTrialsData = {
    game: 'splatoon3',
    gameConfig: {
      name: 'Splatoon 3',
      teamSize: 4,
      roleSlots: [
        { role: 'Flex', count: 4 }
      ]
    },
    lobbyCount: 3,
    availablePlayers: [] // Populated from API
  };

  // State for API data
  const [currentGame, setCurrentGame] = useState<string>(defaultTrialsData.game);
  const [gameId, setGameId] = useState<number | null>(null);
  const [gameConfig, setGameConfig] = useState<GameConfig>(defaultTrialsData.gameConfig);
  const [allUnassignedPlayers, setAllUnassignedPlayers] = useState<Player[]>(defaultTrialsData.availablePlayers);
  const [lobbyCount, setLobbyCount] = useState<number>(defaultTrialsData.lobbyCount);

  // Determine if we should show role comfort (only if game has multiple roles)
  const showRoleComfort = gameConfig.roleSlots ? gameConfig.roleSlots.length > 1 : true;

  // Helper function to create empty lobbies based on game config
  const createEmptyLobbies = (count: number, config: GameConfig): Lobby[] => {
    const lobbyNames = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta'];

    return Array.from({ length: count }, (_, lobbyIndex) => {
      // Create slots for a team based on role configuration
      const createTeamSlots = (teamId: string) => {
        const slots: any[] = [];
        config.roleSlots?.forEach(roleSlot => {
          for (let i = 0; i < roleSlot.count; i++) {
            slots.push({
              slotId: `${teamId}-${roleSlot.role}-${i}`,
              role: roleSlot.role,
              player: null
            });
          }
        });
        return slots;
      };

      return {
        id: lobbyIndex + 1,
        name: `Lobby ${lobbyNames[lobbyIndex] || lobbyIndex + 1}`,
        matches: [
          {
            id: lobbyIndex + 1,
            name: 'Match 1',
            teamA: {
              id: 'teamA',
              name: 'Team A',
              slots: createTeamSlots('teamA')
            },
            teamB: {
              id: 'teamB',
              name: 'Team B',
              slots: createTeamSlots('teamB')
            },
            status: 'pending' as const,
            winner: undefined
          }
        ]
      };
    });
  };

  // Lobbies with matches - initialized empty, populated from API
  const [lobbies, setLobbies] = useState<Lobby[]>([]);

  // WebSocket real-time collaboration
  const onLobbyUpdated = useCallback((lobbyIndex: number, lobby: Lobby) => {
    setLobbies(prev => prev.map((l, i) => i === lobbyIndex ? lobby : l));
  }, []);

  const onMatchStatusChanged = useCallback((lobbyIndex: number, matchIndex: number, status: MatchStatus, winner?: 'teamA' | 'teamB') => {
    setLobbies(prev => prev.map((l, li) => li !== lobbyIndex ? l : {
      ...l,
      matches: l.matches.map((m, mi) => mi !== matchIndex ? m : { ...m, status, winner })
    }));
  }, []);

  const onRoundUpdated = useCallback((round: number, updatedLobbies: Lobby[]) => {
    setCurrentRound(round);
    setLobbies(updatedLobbies);
  }, []);

  const {
    isConnected,
    connectedUsers,
    lobbyLocks,
    emitLobbyUpdate,
    emitMatchStatusChange,
    emitRoundUpdate,
    requestLobbyLock,
    releaseLobbyLock,
  } = useTrialSocket({
    uniId: uni_id,
    trialSessionId: trial_session_id,
    onLobbyUpdated,
    onMatchStatusChanged,
    onRoundUpdated,
  });

  // Fetch data from API for active trial
  const fetchGameData = async (trialSessionId: number, uniId: number) => {
    setIsLoading(true);
    try {
      const response = await fetch(
        `/api/committee/${uniId}/trials/session/${trialSessionId}/active`,
        { credentials: 'include' }
      );

      if (!response.ok) {
        if (response.status === 403) {
          alert('You do not have permission to manage this trial');
          navigate('/committee');
          return;
        }
        if (response.status === 400) {
          alert('Trial is not in progress');
          navigate('/committee');
          return;
        }
        throw new Error('Failed to fetch trial data');
      }

      const data = await response.json();
      setCurrentGame(data.trial.game);
      setGameId(data.trial.game_id);
      setGameConfig(data.gameConfig);
      setLobbyCount(data.lobbyCount);
      setAllUnassignedPlayers(data.availablePlayers);

      // Initialize lobbies from saved state or create empty ones
      if (data.lobbyState && data.lobbyState.lobbies) {
        setLobbies(data.lobbyState.lobbies);
        setCurrentRound(data.lobbyState.currentRound || 1);
      } else {
        const emptyLobbies = createEmptyLobbies(data.lobbyCount, data.gameConfig);
        setLobbies(emptyLobbies);
      }
    } catch (error) {
      console.error('Failed to fetch trial data:', error);
      alert('Failed to load trial data. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch data from API for a specific game (fallback for when not in active trial)
  const fetchGameDataByGame = async (game: string) => {
    try {
      const response = await fetch(`/api/trials/init?game=${game}`);
      if (response.ok) {
        const data = await response.json();
        setCurrentGame(data.game);
        setGameConfig(data.gameConfig);
        setLobbyCount(data.lobbyCount);
        setAllUnassignedPlayers(data.availablePlayers);

        // Create empty lobbies based on the fetched config
        const emptyLobbies = createEmptyLobbies(data.lobbyCount, data.gameConfig);
        setLobbies(emptyLobbies);
      }
    } catch (error) {
      console.error('Failed to fetch game data from API:', error);
      // Keep current data on error
    }
  };

  // Save lobby state to backend
  const saveLobbyState = async () => {
    if (!trial_session_id || !uni_id) return;

    try {
      const response = await fetch(
        `/api/committee/${uni_id}/trials/${trial_session_id}/lobby-state`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            lobbies: lobbies,
            currentRound: currentRound
          })
        }
      );

      if (response.ok) {
        setHasUnsavedChanges(false);
      }
    } catch (error) {
      console.error('Failed to save lobby state:', error);
    }
  };

  // Handle game change (for fallback mode)
  const handleGameChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newGame = e.target.value;
    fetchGameDataByGame(newGame);
  };

  // Fetch data from API on mount
  useEffect(() => {
    if (trial_session_id && uni_id) {
      // Active trial mode - fetch real trial data
      fetchGameData(parseInt(trial_session_id), parseInt(uni_id));
    } else {
      // Fallback mode - use default test data
      fetchGameDataByGame('splatoon3');
    }
  }, [trial_session_id, uni_id]);

  // Auto-save lobby state when it changes (debounced)
  // When WebSocket is connected, DB writes happen per-event, so REST save is just a periodic checkpoint
  useEffect(() => {
    if (lobbies.length > 0 && trial_session_id && uni_id) {
      setHasUnsavedChanges(true);
      const debounceMs = isConnected ? 10000 : 2000;
      const timeoutId = setTimeout(() => {
        saveLobbyState();
      }, debounceMs);

      return () => clearTimeout(timeoutId);
    }
  }, [lobbies, currentRound, isConnected]);

  // Extract unique filter options from player data and game config
  useEffect(() => {
    // Extract roles from gameConfig roleSlots (ensure strings only)
    if (gameConfig.roleSlots && gameConfig.roleSlots.length > 0) {
      const roles = gameConfig.roleSlots
        .map(slot => slot.role)
        .filter((r): r is string => typeof r === 'string' && r.trim() !== '');
      setAvailableRoles(roles);
    } else {
      setAvailableRoles([]);
    }

    // Extract unique ranks from player data (ensure strings only)
    const ranks = Array.from(new Set(
      allUnassignedPlayers
        .map(p => p.rank)
        .filter((r): r is string => typeof r === 'string' && r.trim() !== '')
    )).sort();
    setAvailableRanks(ranks);

    // Extract unique availabilities from player data (ensure strings only)
    const availabilities = Array.from(new Set(
      allUnassignedPlayers
        .map(p => p.availability)
        .filter((a): a is string => typeof a === 'string' && a.trim() !== '')
    )).sort();
    setAvailableAvailabilities(availabilities);

    // Extract unique mains from player data (if game supports mains)
    if (gameConfig.showMains) {
      const allMains = allUnassignedPlayers
        .flatMap(p => p.mains || [])
        .filter((main, index, self) =>
          self.findIndex(m => m.id === main.id) === index
        )
        .sort((a, b) => a.name.localeCompare(b.name));

      // Mains already have name/icon from server, just map to expected format
      setAvailableMains(allMains.map(m => ({ id: m.id, name: m.name, icon: m.icon })));
    } else {
      setAvailableMains([]);
    }

    // Reset filters when game changes
    setPlayerFilterRole('all');
    setPlayerFilterRank('all');
    setPlayerFilterAvailability('all');
    setPlayerFilterMains([]);
  }, [allUnassignedPlayers, gameConfig]);

  // Check if player is currently assigned to a team
  const isPlayerAssigned = (player: Player | null): boolean => {
    if (!player) return false;
    return lobbies.some(lobby =>
      lobby.matches.some(match =>
        [...match.teamA.slots, ...match.teamB.slots].some(slot => slot.player?.id === player.id)
      )
    );
  };

  // Filter out players who are currently assigned to any slot
  const unassignedPlayers: Player[] = allUnassignedPlayers.filter(player => !isPlayerAssigned(player));

  // Filter unassigned players based on UI filters
  const filteredPlayers: Player[] = unassignedPlayers.filter(player => {
    if (playerFilterRole !== 'all' && !player.roles.some(role => typeof role === 'string' && role.toLowerCase() === playerFilterRole.toLowerCase())) {
      return false;
    }
    if (playerFilterRank !== 'all' && (typeof player.rank !== 'string' || player.rank.toLowerCase() !== playerFilterRank.toLowerCase())) {
      return false;
    }
    if (playerFilterAvailability !== 'all' && (typeof player.availability !== 'string' || player.availability.toLowerCase() !== playerFilterAvailability.toLowerCase())) {
      return false;
    }
    // Filter by mains (if any are selected, player must have at least one matching main)
    if (playerFilterMains.length > 0 && player.mains) {
      const hasMatchingMain = player.mains.some(main => playerFilterMains.includes(main.id));
      if (!hasMatchingMain) {
        return false;
      }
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

  const handleStartMatch = (lobbyIndex: number, matchIndex: number): void => {
    setLobbies(prevLobbies => {
      return prevLobbies.map((lobby, lIdx) => {
        if (lIdx !== lobbyIndex) return lobby;

        return {
          ...lobby,
          matches: lobby.matches.map((match, mIdx) => {
            if (mIdx !== matchIndex) return match;
            return { ...match, status: 'in_progress' as const };
          })
        };
      });
    });
    if (isConnected) emitMatchStatusChange(lobbyIndex, matchIndex, 'in_progress');
  };

  const handleCancelMatch = (lobbyIndex: number, matchIndex: number): void => {
    setLobbies(prevLobbies => {
      return prevLobbies.map((lobby, lIdx) => {
        if (lIdx !== lobbyIndex) return lobby;

        return {
          ...lobby,
          matches: lobby.matches.map((match, mIdx) => {
            if (mIdx !== matchIndex) return match;
            return {
              ...match,
              status: 'pending' as const,
              winner: undefined
            };
          })
        };
      });
    });
    if (isConnected) emitMatchStatusChange(lobbyIndex, matchIndex, 'pending');
  };

  const handleReportWin = async (lobbyIndex: number, matchIndex: number, winningTeam: 'teamA' | 'teamB'): Promise<void> => {
    const lobby = lobbies[lobbyIndex];
    const match = lobby.matches[matchIndex];

    // Prepare match result data
    const matchResult = {
      round: currentRound,
      lobbyName: lobby.name,
      matchName: match.name,
      winner: winningTeam,
      teamA: {
        players: match.teamA.slots
          .filter(slot => slot.player !== null)
          .map(slot => ({
            id: slot.player!.id,
            name: slot.player!.name,
            rank: slot.player!.rank,
            role: slot.role,
            roleComfort: slot.player!.roleComfort[slot.role] || 5,
            trialRating: slot.player!.trialRating,
            mains: slot.player!.mains || []
          }))
      },
      teamB: {
        players: match.teamB.slots
          .filter(slot => slot.player !== null)
          .map(slot => ({
            id: slot.player!.id,
            name: slot.player!.name,
            rank: slot.player!.rank,
            role: slot.role,
            roleComfort: slot.player!.roleComfort[slot.role] || 5,
            trialRating: slot.player!.trialRating,
            mains: slot.player!.mains || []
          }))
      }
    };

    // Send to server
    try {
      const response = await fetch('/api/report-match', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(matchResult)
      });

      if (!response.ok) {
        throw new Error('Failed to report match result');
      }

      // Update match status to completed
      setLobbies(prevLobbies => {
        return prevLobbies.map((lobby, lIdx) => {
          if (lIdx !== lobbyIndex) return lobby;

          return {
            ...lobby,
            matches: lobby.matches.map((match, mIdx) => {
              if (mIdx !== matchIndex) return match;
              return {
                ...match,
                status: 'completed' as const,
                winner: winningTeam
              };
            })
          };
        });
      });
      if (isConnected) emitMatchStatusChange(lobbyIndex, matchIndex, 'completed', winningTeam);
    } catch (error) {
      console.error('Error reporting match:', error);
      alert('Failed to report match result. Please try again.');
    }
  };

  const handleManualAdjust = async (lobbyIndex: number, matchIndex: number): Promise<void> => {
    const lobby = lobbies[lobbyIndex];

    // Request lock if WebSocket is connected
    if (isConnected && lobby) {
      const result = await requestLobbyLock(lobby.id);
      if (!result.granted) {
        alert(result.reason || 'This lobby is being edited by another user');
        return;
      }
    }

    setModalState({
      isOpen: true,
      lobbyIndex,
      matchIndex
    });
  };

  const handleModalClose = (): void => {
    // Release lock when closing modal
    if (isConnected && modalState.lobbyIndex !== null && lobbies[modalState.lobbyIndex]) {
      releaseLobbyLock(lobbies[modalState.lobbyIndex].id);
    }

    setModalState({
      isOpen: false,
      lobbyIndex: null,
      matchIndex: null
    });
  };

  const handleModalSave = (updatedMatch: Match, updatedUnassigned: Player[]): void => {
    if (modalState.lobbyIndex === null || modalState.matchIndex === null) return;

    const lobbyIndex = modalState.lobbyIndex;

    // Update the lobbies state with the new match data
    setLobbies(prevLobbies => {
      const updated = prevLobbies.map((lobby, lIdx) => {
        if (lIdx !== lobbyIndex) return lobby;

        return {
          ...lobby,
          matches: lobby.matches.map((match, mIdx) => {
            if (mIdx !== modalState.matchIndex) return match;
            return updatedMatch;
          })
        };
      });

      // Emit lobby update with the new lobby state
      if (isConnected) emitLobbyUpdate(lobbyIndex, updated[lobbyIndex]);

      return updated;
    });

    // Release lock on modal close
    if (isConnected && lobbies[lobbyIndex]) {
      releaseLobbyLock(lobbies[lobbyIndex].id);
    }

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
      const updated = prevLobbies.map(lobby => ({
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

      // Emit updates for lobbies that changed
      if (isConnected) {
        updated.forEach((lobby, i) => {
          if (JSON.stringify(lobby) !== JSON.stringify(prevLobbies[i])) {
            emitLobbyUpdate(i, lobby);
          }
        });
      }

      return updated;
    });
    handleContextMenuClose();
  };

  const handleAssignToSlot = (player: Player, lobbyIndex: number, matchIndex: number, slotId: string): void => {
    setLobbies(prevLobbies => {
      // First, remove the player from any existing slot they're in
      const lobbiesWithPlayerRemoved = prevLobbies.map(lobby => ({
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

      // Then, assign the player to the target slot
      const updated = lobbiesWithPlayerRemoved.map((lobby, lIdx) => {
        if (lIdx !== lobbyIndex) return lobby;

        return {
          ...lobby,
          matches: lobby.matches.map((match, mIdx) => {
            if (mIdx !== matchIndex) return match;

            // If the slot is ocupied, the current player will be automatically moved to unassigned
            // because they won't appear in any slot anymore (and unassignedPlayers is filtered dynamically)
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

      // Emit updates for changed lobbies
      if (isConnected) {
        updated.forEach((lobby, i) => {
          if (JSON.stringify(lobby) !== JSON.stringify(prevLobbies[i])) {
            emitLobbyUpdate(i, lobby);
          }
        });
      }

      return updated;
    });
    handleContextMenuClose();
  };

  // Get all slots across all lobbies (including filled ones for swapping)
  const getAvailableSlots = (): Array<{
    lobbyIndex: number;
    lobbyName: string;
    matchIndex: number;
    matchName: string;
    slotId: string;
    role: string;
    teamName: string;
    currentPlayer: Player | null;
  }> => {
    const slots: Array<{
      lobbyIndex: number;
      lobbyName: string;
      matchIndex: number;
      matchName: string;
      slotId: string;
      role: string;
      teamName: string;
      currentPlayer: Player | null;
    }> = [];

    lobbies.forEach((lobby, lobbyIndex) => {
      lobby.matches.forEach((match, matchIndex) => {
        // Check Team A slots
        match.teamA.slots.forEach(slot => {
          slots.push({
            lobbyIndex,
            lobbyName: lobby.name,
            matchIndex,
            matchName: match.name,
            slotId: slot.slotId,
            role: slot.role,
            teamName: 'Team A',
            currentPlayer: slot.player
          });
        });

        // Check Team B slots
        match.teamB.slots.forEach(slot => {
          slots.push({
            lobbyIndex,
            lobbyName: lobby.name,
            matchIndex,
            matchName: match.name,
            slotId: slot.slotId,
            role: slot.role,
            teamName: 'Team B',
            currentPlayer: slot.player
          });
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
          label: slot.currentPlayer
            ? `${slot.matchName} - ${slot.teamName} (${slot.role}) - ${slot.currentPlayer.name}`
            : `${slot.matchName} - ${slot.teamName} (${slot.role}) - Empty`,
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

  // Check if all matches are in progress or completed
  const allMatchesStarted = lobbies.every(lobby =>
    lobby.matches.every(match => match.status !== 'pending')
  );

  // Check if all matches are completed
  const allMatchesCompleted = lobbies.every(lobby =>
    lobby.matches.every(match => match.status === 'completed')
  );

  const handleNextRound = async (): Promise<void> => {
    if (!allMatchesCompleted) {
      alert('All matches must be completed before starting the next round.');
      return;
    }

    // Fallback: demo mode (no trial_session_id) — simple increment + reset
    if (!trial_session_id || !uni_id) {
      const newRound = currentRound + 1;
      setCurrentRound(newRound);
      setLobbies(prevLobbies => {
        const updated = prevLobbies.map(lobby => ({
          ...lobby,
          matches: lobby.matches.map(match => ({
            ...match,
            status: 'pending' as const,
            winner: undefined
          }))
        }));
        if (isConnected) emitRoundUpdate(newRound, updated);
        return updated;
      });
      return;
    }

    // Open review modal with loading state
    setRoundTransition({
      isOpen: true,
      isLoading: true,
      recommendedLobbies: null,
      updatedPlayers: null,
      error: null,
    });

    try {
      const response = await fetch(
        `/api/committee/${uni_id}/trials/${trial_session_id}/next-round`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        }
      );

      if (!response.ok) {
        const data = await response.json().catch(() => ({ error: 'Request failed' }));
        throw new Error(data.error || 'Failed to process next round');
      }

      const data = await response.json();
      setRoundTransition(prev => ({
        ...prev,
        isLoading: false,
        recommendedLobbies: data.recommendedLobbies,
        updatedPlayers: data.updatedPlayers,
      }));
    } catch (err: any) {
      setRoundTransition(prev => ({
        ...prev,
        isLoading: false,
        error: err.message || 'An unexpected error occurred',
      }));
    }
  };

  const handleConfirmRecommendations = (finalLobbies: Lobby[]): void => {
    const newRound = currentRound + 1;
    setCurrentRound(newRound);
    setLobbies(finalLobbies);

    // Update player list with fresh ratings from server
    if (roundTransition.updatedPlayers) {
      setAllUnassignedPlayers(roundTransition.updatedPlayers);
    }

    if (isConnected) emitRoundUpdate(newRound, finalLobbies);

    setRoundTransition({
      isOpen: false, isLoading: false,
      recommendedLobbies: null, updatedPlayers: null, error: null,
    });
  };

  const handleKeepCurrentTeams = (): void => {
    const newRound = currentRound + 1;
    setCurrentRound(newRound);

    // Reset match statuses on current lobbies
    setLobbies(prevLobbies => {
      const updated = prevLobbies.map(lobby => ({
        ...lobby,
        matches: lobby.matches.map(match => ({
          ...match,
          status: 'pending' as const,
          winner: undefined
        }))
      }));
      if (isConnected) emitRoundUpdate(newRound, updated);
      return updated;
    });

    // Update player ratings if available
    if (roundTransition.updatedPlayers) {
      setAllUnassignedPlayers(roundTransition.updatedPlayers);
    }

    setRoundTransition({
      isOpen: false, isLoading: false,
      recommendedLobbies: null, updatedPlayers: null, error: null,
    });
  };

  const handleDismissRecommendations = (): void => {
    setRoundTransition({
      isOpen: false, isLoading: false,
      recommendedLobbies: null, updatedPlayers: null, error: null,
    });
  };

  // Show loading state
  if (isLoading) {
    return (
      <div className={`min-h-screen bg-gradient-to-br ${theme.bgPrimary} ${theme.textPrimary} p-3 sm:p-6 flex items-center justify-center`}>
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-purple-400 mb-4"></div>
          <p className="text-lg text-gray-400">Loading trial data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-gradient-to-br ${theme.bgPrimary} ${theme.textPrimary} p-3 sm:p-6`}>
      {/* Header */}
      <div className="max-w-7xl mx-auto mb-4 sm:mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent">
                UniTrials
              </h1>
            </div>
            <ThemeToggle />
          </div>
          <div className="sm:text-right">
            <p className={`text-xs sm:text-sm ${theme.textMuted} mb-1`}>Current Game</p>
            <div className="flex items-center gap-2">
              {ENABLE_GAME_SWITCHER && !trial_session_id ? (
                <div className="relative">
                  <select
                    value={currentGame}
                    onChange={handleGameChange}
                    className={`text-lg sm:text-xl font-bold ${theme.bgTertiary} ${theme.border} rounded-xl px-4 py-2.5 pr-10 focus:outline-none focus:ring-2 focus:ring-purple-500/50 cursor-pointer backdrop-blur-sm appearance-none bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent`}
                  >
                    <option value="splatoon" className="bg-slate-800 text-white">Splatoon</option>
                    <option value="overwatch" className="bg-slate-800 text-white">Overwatch</option>
                    <option value="valorant" className="bg-slate-800 text-white">Valorant</option>
                    <option value="league" className="bg-slate-800 text-white">League of Legends</option>
                    <option value="cs2" className="bg-slate-800 text-white">CS:2</option>
                    <option value="siege" className="bg-slate-800 text-white">Rainbow Six Siege</option>
                    <option value="rocketleague" className="bg-slate-800 text-white">Rocket League</option>
                  </select>
                  <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                    <svg className="w-5 h-5 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </div>
              ) : (
                <p className="text-lg sm:text-2xl font-bold bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent">{gameConfig.name}</p>
              )}
              <span className="px-3 sm:px-4 py-1.5 bg-gradient-to-r from-purple-600/30 to-cyan-600/30 text-cyan-300 rounded-xl border border-cyan-500/30 text-xs sm:text-sm font-semibold backdrop-blur-sm">
                {gameConfig.teamSize}v{gameConfig.teamSize}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Connected Users Indicator */}
      {connectedUsers.length > 1 && (
        <div className="max-w-7xl mx-auto mb-3">
          <div className={`flex items-center gap-2 px-4 py-2 ${theme.surface} rounded-xl ${theme.border}`}>
            <div className="flex items-center gap-1">
              <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></div>
              <span className={`text-xs font-medium ${theme.textMuted}`}>Live</span>
            </div>
            <div className="w-px h-4 bg-slate-600"></div>
            <div className="flex items-center -space-x-2">
              {connectedUsers.map((user) => (
                <div
                  key={user.userId}
                  className="relative"
                  title={user.displayName}
                >
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.displayName}
                      className="w-6 h-6 rounded-full border-2 border-slate-800 object-cover"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full border-2 border-slate-800 bg-gradient-to-br from-purple-500 to-cyan-500 flex items-center justify-center text-[10px] font-bold text-white">
                      {user.displayName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-green-400 border border-slate-800"></div>
                </div>
              ))}
            </div>
            <span className={`text-xs ${theme.textMuted}`}>
              {connectedUsers.length} organiser{connectedUsers.length !== 1 ? 's' : ''} connected
            </span>
          </div>
        </div>
      )}

      {/* Round Indicator */}
      <div className="max-w-7xl mx-auto mb-4 sm:mb-6">
        <div className="relative bg-gradient-to-r from-purple-600 via-fuchsia-600 to-cyan-600 rounded-2xl overflow-hidden shadow-2xl">
          <div className="absolute inset-0 bg-black/10 backdrop-blur-sm"></div>
          <div className="relative px-4 sm:px-8 py-5 sm:py-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
              {/* Round Number */}
              <div className="flex items-baseline gap-3">
                <div className="text-base sm:text-lg font-medium text-white/90">Round</div>
                <div className="text-5xl sm:text-6xl font-black tracking-tight text-white">{currentRound}</div>
              </div>

              {/* Stats */}
              <div className="flex items-center gap-6 sm:gap-8">
                <div className="flex flex-col items-center">
                  <div className="text-2xl sm:text-3xl font-bold text-white">{totalAssignedPlayers}</div>
                  <div className="text-xs sm:text-sm font-medium text-white/80 uppercase tracking-wide">In Match</div>
                </div>
                <div className="w-px h-12 bg-white/30"></div>
                <div className="flex flex-col items-center">
                  <div className="text-2xl sm:text-3xl font-bold text-white">{unassignedPlayers.length}</div>
                  <div className="text-xs sm:text-sm font-medium text-white/80 uppercase tracking-wide">Waiting</div>
                </div>
              </div>

              {/* Navigation */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentRound(Math.max(1, currentRound - 1))}
                  disabled={currentRound === 1}
                  className="p-2 sm:p-2.5 bg-white/15 hover:bg-white/25 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl transition-all backdrop-blur-sm border border-white/20 text-white"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <button
                  onClick={handleNextRound}
                  disabled={!allMatchesCompleted}
                  className="px-4 sm:px-5 py-2 sm:py-2.5 bg-white/15 hover:bg-white/25 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl transition-all backdrop-blur-sm border border-white/20 font-semibold text-sm sm:text-base text-white"
                  title={!allMatchesCompleted ? 'Complete all matches to proceed' : ''}
                >
                  Next Round
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-[1920px] mx-auto grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-4 sm:gap-6 items-start">
          {/* Lobbies Section */}
          <div>
            <h2 className={`text-xl sm:text-2xl font-bold ${theme.textSecondary} mb-3 sm:mb-4`}>Active Lobbies</h2>
            <div className="space-y-4 sm:space-y-6">
            {lobbies.map((lobby, lobbyIndex) => {
              const totalPlayers = lobby.matches.reduce((sum, match) => sum + getPlayersFromTeam(match.teamA).length + getPlayersFromTeam(match.teamB).length, 0);

              return (
              <div
                key={lobby.id}
                className={`${theme.surface} backdrop-blur-sm rounded-lg ${theme.border} overflow-hidden`}
              >
                {/* Lobby Header */}
                <div
                  className={`bg-gradient-to-r ${theme.bgGradientFrom} ${theme.bgGradientTo} px-4 sm:px-6 py-3 sm:py-4 ${theme.borderStrong} border-b cursor-pointer ${theme.surfaceHover} transition-colors`}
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
                    {/* Lock indicator */}
                    {lobbyLocks[lobby.id] && (
                      <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-500/20 border border-amber-500/30 rounded-lg">
                        {lobbyLocks[lobby.id].avatarUrl ? (
                          <img src={lobbyLocks[lobby.id].avatarUrl!} alt="" className="w-5 h-5 rounded-full" />
                        ) : (
                          <div className="w-5 h-5 rounded-full bg-amber-500/50 flex items-center justify-center text-[9px] font-bold text-white">
                            {lobbyLocks[lobby.id].displayName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <span className="text-xs text-amber-300 font-medium">
                          {lobbyLocks[lobby.id].displayName} is editing
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Matches */}
                {!collapsedLobbies[lobby.id] && (
                  <div className="p-4 space-y-4">
                    {lobby.matches.map((match, matchIndex) => (
                    <div
                      key={match.id}
                      className={`${theme.surfaceActive} rounded-lg ${theme.border} overflow-hidden`}
                    >
                      {/* Match Header */}
                      <div className={`${theme.bgTertiary} px-4 py-2 ${theme.borderStrong} border-b flex items-center justify-between gap-3`}>
                        <div className="flex items-center gap-3">
                          <h4 className="font-semibold text-base text-slate-200">Match</h4>
                          {match.status === 'pending' && (
                            <span className="px-2 py-0.5 bg-slate-600/50 text-slate-300 text-xs rounded-full">Pending</span>
                          )}
                          {match.status === 'in_progress' && (
                            <span className="px-2 py-0.5 bg-yellow-600/50 text-yellow-300 text-xs rounded-full animate-pulse">In Progress</span>
                          )}
                          {match.status === 'completed' && (
                            <span className="px-2 py-0.5 bg-green-600/50 text-green-300 text-xs rounded-full">Completed</span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {match.status === 'pending' && (
                            <button
                              onClick={() => handleStartMatch(lobbyIndex, matchIndex)}
                              className="bg-green-600/80 hover:bg-green-500/80 px-3 py-1 rounded-lg text-xs font-medium transition-colors text-white"
                            >
                              Start Match
                            </button>
                          )}
                          {(match.status === 'in_progress' || match.status === 'completed') && (
                            <button
                              onClick={() => handleCancelMatch(lobbyIndex, matchIndex)}
                              className="bg-red-600/80 hover:bg-red-500/80 px-3 py-1 rounded-lg text-xs font-medium transition-colors text-white"
                            >
                              Cancel Match
                            </button>
                          )}
                          <button
                            onClick={() => handleManualAdjust(lobbyIndex, matchIndex)}
                            className="bg-gradient-to-r from-purple-600/80 to-cyan-600/80 hover:from-purple-500/80 hover:to-cyan-500/80 px-3 py-1 rounded-lg text-xs font-medium transition-colors text-white border border-purple-500/30"
                          >
                            Adjust
                          </button>
                        </div>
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
                          onReportWin={(winningTeam) => handleReportWin(lobbyIndex, matchIndex, winningTeam)}
                          onContextMenu={handleContextMenu}
                          onUnassign={handleMoveToUnassigned}
                          showRoleComfort={showRoleComfort}
                          showMains={gameConfig.showMains}
                          currentGame={currentGame}
                          matchStatus={match.status}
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
                          onReportWin={(winningTeam) => handleReportWin(lobbyIndex, matchIndex, winningTeam)}
                          onContextMenu={handleContextMenu}
                          onUnassign={handleMoveToUnassigned}
                          showRoleComfort={showRoleComfort}
                          showMains={gameConfig.showMains}
                          currentGame={currentGame}
                          matchStatus={match.status}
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
      </div>

        {/* Unassigned Players Section */}
        {/* Mobile backdrop */}
        {showPlayerPanel && (
          <div
            className="fixed inset-0 bg-black/50 z-40 lg:hidden"
            onClick={() => setShowPlayerPanel(false)}
          />
        )}
        <div className={`
          lg:block
          ${showPlayerPanel
            ? 'fixed bottom-0 left-0 right-0 max-h-[70vh] z-50 rounded-t-2xl shadow-2xl'
            : 'hidden lg:block'
          }
        `}>
          <h2 className={`text-xl sm:text-2xl font-bold ${theme.textSecondary} mb-3 sm:mb-4 hidden lg:block`}>Unassigned Players</h2>
          <div className={`${theme.surface} backdrop-blur-sm rounded-lg lg:rounded-lg ${showPlayerPanel ? 'rounded-t-2xl rounded-b-none' : ''} ${theme.border} overflow-hidden lg:sticky lg:top-6`}>
            {/* Mobile drag handle */}
            <div className="lg:hidden flex justify-center pt-3 pb-1">
              <div className="w-12 h-1.5 bg-slate-500 rounded-full" />
            </div>
            {/* Mobile close button + header */}
            <div className="lg:hidden flex items-center justify-between px-4 py-2">
              <h3 className={`text-lg font-bold ${theme.textSecondary}`}>Unassigned Players</h3>
              <button
                onClick={() => setShowPlayerPanel(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            {/* Header */}
            <div className={`bg-gradient-to-r ${theme.bgGradientFrom} ${theme.bgGradientTo} px-4 py-3 ${theme.borderStrong} border-b`}>
              <p className={`text-sm ${theme.textMuted}`}>{filteredPlayers.length} player{filteredPlayers.length !== 1 ? 's' : ''}</p>
            </div>

            {/* Filters */}
            <div className={`p-4 ${theme.borderStrong} border-b space-y-3`}>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Role</label>
                <select
                  value={playerFilterRole}
                  onChange={(e) => setPlayerFilterRole(e.target.value)}
                  className="w-full bg-slate-700/80 backdrop-blur-sm border border-slate-600/50 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all hover:bg-slate-700 cursor-pointer"
                >
                  <option value="all">All Roles</option>
                  {availableRoles.map(role => (
                    <option key={role} value={String(role).toLowerCase()}>{role}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Rank</label>
                <select
                  value={playerFilterRank}
                  onChange={(e) => setPlayerFilterRank(e.target.value)}
                  className="w-full bg-slate-700/80 backdrop-blur-sm border border-slate-600/50 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all hover:bg-slate-700 cursor-pointer"
                >
                  <option value="all">All Ranks</option>
                  {availableRanks.map(rank => (
                    <option key={rank} value={String(rank).toLowerCase()}>{rank}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Availability</label>
                <select
                  value={playerFilterAvailability}
                  onChange={(e) => setPlayerFilterAvailability(e.target.value)}
                  className="w-full bg-slate-700/80 backdrop-blur-sm border border-slate-600/50 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all hover:bg-slate-700 cursor-pointer"
                >
                  <option value="all">All</option>
                  {availableAvailabilities.map(availability => (
                    <option key={availability} value={String(availability).toLowerCase()}>{availability}</option>
                  ))}
                </select>
              </div>

              {/* Character/Weapon/Agent multi-select filter - only show if game supports mains */}
              {gameConfig.showMains && availableMains.length > 0 && (
                <div>
                  {/* Collapsible Header */}
                  <button
                    onClick={() => setMainsFilterCollapsed(!mainsFilterCollapsed)}
                    className="w-full flex items-center justify-between text-xs font-medium text-slate-300 mb-1.5 hover:text-white transition-colors"
                  >
                    <span>
                      {currentGame === 'splatoon' ? 'Weapons' :
                       currentGame === 'valorant' ? 'Agents' :
                       currentGame === 'overwatch' ? 'Heroes' :
                       currentGame === 'siege' ? 'Operators' :
                       currentGame === 'league' ? 'Champions' : 'Characters'}
                      {playerFilterMains.length > 0 && (
                        <span className="ml-2 px-2 py-0.5 bg-blue-500/30 text-blue-300 rounded-full text-xs font-semibold">
                          {playerFilterMains.length}
                        </span>
                      )}
                    </span>
                    <svg
                      className={`w-4 h-4 transition-transform ${mainsFilterCollapsed ? '' : 'rotate-180'}`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {/* Collapsible Content */}
                  {!mainsFilterCollapsed && (
                    <>
                      <div className="bg-slate-700/80 backdrop-blur-sm border border-slate-600/50 rounded-xl p-2.5 max-h-48 overflow-y-auto space-y-1">
                        {availableMains.map(main => (
                          <label key={main.id} className="flex items-center gap-2.5 cursor-pointer hover:bg-slate-600/50 px-2.5 py-2 rounded-lg transition-all">
                            <input
                              type="checkbox"
                              checked={playerFilterMains.includes(main.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setPlayerFilterMains([...playerFilterMains, main.id]);
                                } else {
                                  setPlayerFilterMains(playerFilterMains.filter(id => id !== main.id));
                                }
                              }}
                              className="w-4 h-4 text-blue-500 bg-slate-700/80 border-slate-600/70 rounded-lg focus:ring-2 focus:ring-blue-500/50 focus:bg-slate-700 checked:bg-blue-500 checked:border-blue-500 flex-shrink-0 cursor-pointer transition-colors"
                            />
                            <img
                              src={main.icon}
                              alt={main.name}
                              className="w-7 h-7 rounded-lg object-cover flex-shrink-0 border border-slate-600/50"
                              onError={(e) => {
                                // Hide image if it fails to load
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                            <span className="text-sm text-white">{main.name}</span>
                          </label>
                        ))}
                      </div>
                      {playerFilterMains.length > 0 && (
                        <button
                          onClick={() => setPlayerFilterMains([])}
                          className="mt-2 text-xs text-blue-400 hover:text-blue-300 transition-colors font-medium"
                        >
                          Clear selection ({playerFilterMains.length})
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Player List */}
            <div className="p-3 space-y-2 max-h-[600px] overflow-y-auto">
              {filteredPlayers.length > 0 ? (
                filteredPlayers.map((player) => (
                  <PlayerCard
                    key={player.id}
                    player={player}
                    teamColor={theme.teamPurple as any}
                    playerNotes={playerNotes}
                    editingNoteId={editingNoteId}
                    onAddNote={handleAddNote}
                    onSaveNote={handleSaveNote}
                    setEditingNoteId={setEditingNoteId}
                    onContextMenu={handleContextMenu}
                    showRoleComfort={showRoleComfort}
                    showMains={gameConfig.showMains}
                    currentGame={currentGame}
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

    {/* Floating Players Button - mobile only */}
    {!showPlayerPanel && (
      <button
        className="lg:hidden fixed bottom-4 right-4 z-30 px-5 py-3 rounded-2xl font-semibold text-white shadow-lg shadow-purple-500/30 flex items-center gap-2"
        style={{ background: 'linear-gradient(135deg, #9333ea, #06b6d4)' }}
        onClick={() => setShowPlayerPanel(true)}
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
        Players ({unassignedPlayers.length})
      </button>
    )}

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

    {/* Round Review Modal */}
    <RoundReviewModal
      isOpen={roundTransition.isOpen}
      isLoading={roundTransition.isLoading}
      error={roundTransition.error}
      recommendedLobbies={roundTransition.recommendedLobbies}
      allPlayers={allUnassignedPlayers}
      gameConfig={gameConfig}
      currentRound={currentRound + 1}
      onConfirm={handleConfirmRecommendations}
      onKeepCurrent={handleKeepCurrentTeams}
      onDismiss={handleDismissRecommendations}
    />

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
