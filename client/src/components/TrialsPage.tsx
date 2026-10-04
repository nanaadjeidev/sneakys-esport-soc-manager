import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  useDroppable,
  useDraggable,
  PointerSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import { getPlayersFromTeam } from '../utils/matchUtils';
import { TeamSection } from './TeamSection';
import { MetricsRatingModal } from './MetricsRatingModal';
import { DiscordChannelPickerModal } from './DiscordChannelPickerModal';
import { LiveRatingPanel } from './LiveRatingPanel';
import { TrialChatPanel } from './committee/TrialChatPanel';
import { PlayerCard } from './PlayerCard';
import { ManualAdjustModal } from './ManualAdjustModal';
import { PlayerDetailModal } from './PlayerDetailModal';
import { SaveTeamsModal } from './SaveTeamsModal';
import { ContextMenu, type ContextMenuAction } from './ContextMenu';
import { ThemeToggle } from './ThemeToggle';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { useDialog } from '../contexts/DialogContext';
import { useDemoTrialContext } from '../contexts/DemoTrialContext';
import { useTrialSocket } from '../hooks/useTrialSocket';
import { getTrialInitGame } from '../services/trialsService';
import { heroes as owHeroes } from '../types/overwatch';
import * as committeeService from '../services/committeeService';
import * as publicService from '../services/publicService';
import type {
  Player,
  PlayerSlot,
  Lobby,
  Match,
  MatchStatus,
  GameConfig,
  GameConfigs,
  PlayerNotes,
  RoundNotes,
  CollapsedLobbies,
  PlayerRatingDelta,
  MatchHistoryEntry,
  MatchHistoryPlayer,
  FinalTeam,
  EditableFinalTeam,
  MetricDefinition,
  MetricScores,
} from '../types';

// FEATURE FLAG: Set to true to enable game switcher (disabled when in active trial)
const ENABLE_GAME_SWITCHER = true;

interface RoundSnapshot {
  lobbies: Lobby[];
  unassignedPlayers: Player[];
  ratingDeltas: Record<number, PlayerRatingDelta>;
}

// Droppable zone for final team editing
const FinalTeamDropZone: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={`transition-all ${isOver ? 'ring-2 ring-purple-400/50 bg-purple-500/5' : ''}`}>
      {children}
    </div>
  );
};

// Draggable player row for final team editing
// Uses DragOverlay for the floating card, so hide the original during drag
const DraggableFinalPlayer: React.FC<{
  player: Player;
  sourceId: string;
  children: React.ReactNode;
}> = ({ player, sourceId, children }) => {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `final-player-${player.id}`,
    data: { player, sourceId },
  });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={`cursor-grab active:cursor-grabbing ${isDragging ? 'opacity-0 h-0 overflow-hidden' : ''}`}
    >
      {children}
    </div>
  );
};

/**
 * Reconstruct round snapshots from persisted matchHistory so history view
 * works correctly after page refresh or for operators joining mid-trial.
 * Uses ratingBefore as the player's trialRating so cards show their score
 * at that point in time, and playedCharacter so the weapon is shown.
 */
function buildSnapshotsFromHistory(
  history: MatchHistoryEntry[],
  allPlayers: Player[]
): Map<number, RoundSnapshot> {
  const playerLookup = new Map(allPlayers.map(p => [p.id, p]));
  const snapshots = new Map<number, RoundSnapshot>();

  const rounds = Array.from(new Set(history.map(e => e.round))).sort((a, b) => a - b);

  for (const round of rounds) {
    const roundEntries = history.filter(e => e.round === round);

    // Group entries by lobby
    const lobbyMap = new Map<number, { name: string; entries: MatchHistoryEntry[] }>();
    for (const entry of roundEntries) {
      if (!lobbyMap.has(entry.lobbyId)) {
        lobbyMap.set(entry.lobbyId, { name: entry.lobbyName, entries: [] });
      }
      lobbyMap.get(entry.lobbyId)!.entries.push(entry);
    }

    const lobbies: Lobby[] = Array.from(lobbyMap.entries()).map(([lobbyId, { name, entries }]) => {
      const matches: Match[] = entries.map((entry, matchIdx) => {
        const makeSlots = (hPlayers: MatchHistoryPlayer[], teamId: string): PlayerSlot[] =>
          hPlayers.map((hp, i) => {
            const existing = playerLookup.get(hp.id);
            const player: Player = {
              id: hp.id,
              name: hp.name,
              rank: existing?.rank ?? '',
              roles: hp.role ? [hp.role] : (existing?.roles ?? []),
              availability: 'available',
              comfort: 5,
              roleComfort: existing?.roleComfort ?? {},
              trialRating: hp.ratingBefore,   // rating they had entering this round
              roleRatings: existing?.roleRatings,
              mains: existing?.mains,
              gameRank: existing?.gameRank,
            };
            return {
              slotId: `hist-${round}-${lobbyId}-${matchIdx}-${teamId}-${i}`,
              role: hp.role,
              player,
              playedCharacter: hp.playedCharacter ?? null,
            };
          });

        return {
          id: entry.matchId,
          name: entry.matchKey ?? `Match ${matchIdx + 1}`,
          status: 'completed' as MatchStatus,
          winner: entry.winner,
          teamA: { id: 'teamA', name: 'Team A', slots: makeSlots(entry.teamA.players, 'A') },
          teamB: { id: 'teamB', name: 'Team B', slots: makeSlots(entry.teamB.players, 'B') },
        };
      });

      return { id: lobbyId, name, matches };
    });

    // Compute rating deltas for this round from before/after in history
    const ratingDeltas: Record<number, PlayerRatingDelta> = {};
    for (const entry of roundEntries) {
      for (const hp of [...entry.teamA.players, ...entry.teamB.players]) {
        if (hp.ratingBefore != null && hp.ratingAfter != null && !ratingDeltas[hp.id]) {
          const muDelta = Math.round(hp.ratingAfter) - Math.round(hp.ratingBefore);
          if (muDelta !== 0) ratingDeltas[hp.id] = { muDelta, sigmaDelta: 0 };
        }
      }
    }

    snapshots.set(round, { lobbies, unassignedPlayers: [], ratingDeltas });
  }

  return snapshots;
}

// ─── Demo mode mock data ───────────────────────────────────────────────────────

const DEMO_PLAYERS_TRIAL = [
  { id: 1, name: 'Pharaoh', rank: 'Gold 2', roles: ['Tank'], availability: 'available', roleComfort: { Tank: 8 }, trialRating: 72 },
  { id: 2, name: 'Shield', rank: 'Gold 1', roles: ['Tank'], availability: 'available', roleComfort: { Tank: 7 }, trialRating: 69 },
  { id: 3, name: 'Swift', rank: 'Platinum 3', roles: ['DPS'], availability: 'available', roleComfort: { DPS: 7 }, trialRating: 68 },
  { id: 4, name: 'Viper', rank: 'Gold 3', roles: ['DPS'], availability: 'available', roleComfort: { DPS: 6 }, trialRating: 62 },
  { id: 5, name: 'Phantom', rank: 'Platinum 2', roles: ['DPS'], availability: 'available', roleComfort: { DPS: 7 }, trialRating: 67 },
  { id: 6, name: 'Snap', rank: 'Gold 2', roles: ['DPS'], availability: 'available', roleComfort: { DPS: 6 }, trialRating: 63 },
  { id: 7, name: 'Lifeline', rank: 'Platinum 1', roles: ['Support'], availability: 'available', roleComfort: { Support: 9 }, trialRating: 75 },
  { id: 8, name: 'Medic', rank: 'Silver 1', roles: ['Support'], availability: 'available', roleComfort: { Support: 6 }, trialRating: 58 },
  { id: 9, name: 'Spark', rank: 'Diamond 4', roles: ['Support'], availability: 'available', roleComfort: { Support: 9 }, trialRating: 79 },
  { id: 10, name: 'Hymn', rank: 'Gold 2', roles: ['Support'], availability: 'available', roleComfort: { Support: 7 }, trialRating: 65 },
  // Subs
  { id: 11, name: 'Barrel', rank: 'Silver 1', roles: ['DPS'], availability: 'available', roleComfort: { DPS: 5 }, trialRating: 55 },
  { id: 12, name: 'Pulse', rank: 'Silver 2', roles: ['Support'], availability: 'available', roleComfort: { Support: 5 }, trialRating: 54 },
] as any[];

const OW2_TANK_IDS = new Set(['dva', 'doomfist', 'hazard', 'junker_queen', 'mauga', 'orisa', 'ramattra', 'reinhardt', 'roadhog', 'sigma', 'winston', 'wrecking_ball', 'zarya']);
const OW2_SUPPORT_IDS = new Set(['ana', 'baptiste', 'brigitte', 'illari', 'juno', 'kiriko', 'lifeweaver', 'lucio', 'mercy', 'moira', 'wuyang', 'zenyatta']);

const DEMO_OW2_CHARACTERS = owHeroes.map((h, i) => {
  const role = OW2_TANK_IDS.has(h.id) ? 'Tank' : OW2_SUPPORT_IDS.has(h.id) ? 'Support' : 'DPS';
  return {
    id: i + 1,
    name: h.name,
    icon: h.icon,
    icon_main: h.icon,
    type: role,
    roles: [role],
    primaryRole: role,
  };
});

const DEMO_OW2_GAME_CONFIG = {
  name: 'Overwatch 2',
  teamSize: 5,
  roleSlots: [
    { role: 'Tank', count: 1 },
    { role: 'DPS', count: 2 },
    { role: 'Support', count: 2 },
  ],
} as any;

const DEMO_METRICS_CFG = [
  { id: 'comms', name: 'Communication', roles: [], weight: 2 },
  { id: 'gamesense', name: 'Game Sense', roles: [], weight: 2 },
  { id: 'mechanical', name: 'Mechanical Skill', roles: [], weight: 1 },
  { id: 'space', name: 'Space Creation', roles: ['Tank'], weight: 2 },
  { id: 'accuracy', name: 'Accuracy', roles: ['DPS'], weight: 2 },
  { id: 'healing', name: 'Healing Output', roles: ['Support'], weight: 2 },
] as any[];

const makeDemoLobby = () => ({
  id: 1,
  name: 'Lobby Alpha',
  matches: [{
    id: 1, name: 'Match 1', status: 'pending' as const,
    teamA: { id: 'teamA', name: 'Team A', slots: [
      { slotId: 'a-Tank-0', role: 'Tank', player: null },
      { slotId: 'a-DPS-0', role: 'DPS', player: null },
      { slotId: 'a-DPS-1', role: 'DPS', player: null },
      { slotId: 'a-Supp-0', role: 'Support', player: null },
      { slotId: 'a-Supp-1', role: 'Support', player: null },
    ]},
    teamB: { id: 'teamB', name: 'Team B', slots: [
      { slotId: 'b-Tank-0', role: 'Tank', player: null },
      { slotId: 'b-DPS-0', role: 'DPS', player: null },
      { slotId: 'b-DPS-1', role: 'DPS', player: null },
      { slotId: 'b-Supp-0', role: 'Support', player: null },
      { slotId: 'b-Supp-1', role: 'Support', player: null },
    ]},
  }]
} as any);

const DEMO_FINAL_TEAMS_TRIAL = [
  {
    name: 'Team Alpha', avgRating: 69,
    players: [DEMO_PLAYERS_TRIAL[0], DEMO_PLAYERS_TRIAL[2], DEMO_PLAYERS_TRIAL[5], DEMO_PLAYERS_TRIAL[8], DEMO_PLAYERS_TRIAL[7]],
  },
  {
    name: 'Team Beta', avgRating: 69,
    players: [DEMO_PLAYERS_TRIAL[1], DEMO_PLAYERS_TRIAL[4], DEMO_PLAYERS_TRIAL[3], DEMO_PLAYERS_TRIAL[6], DEMO_PLAYERS_TRIAL[9]],
  },
] as any[];

const TrialsPage: React.FC = () => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const dialog = useDialog();
  const navigate = useNavigate();
  const { uni_id, trial_session_id } = useParams<{ uni_id: string; trial_session_id: string }>();
  const { isDemo: isDemoMode, demoStage, walkthroughStep, demoMaxRounds, markDemoCompleted, skipWalkthrough } = useDemoTrialContext();
  // Server-side demo sessions run on the real trial routes with synthetic players
  const [isServerDemo, setIsServerDemo] = useState(false);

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
  const [roundNotes, setRoundNotes] = useState<RoundNotes>({});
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
  const [isProcessingNextRound, setIsProcessingNextRound] = useState(false);
  const [showRecommendedBanner, setShowRecommendedBanner] = useState(false);
  const [trialStartedBy, setTrialStartedBy] = useState<number | null>(null);
  const [trialStarterName, setTrialStarterName] = useState<string | null>(null);
  const [playerRatingDeltas, setPlayerRatingDeltas] = useState<Record<number, PlayerRatingDelta>>({});
  const [viewingRound, setViewingRound] = useState<number>(1);
  const roundSnapshotsRef = useRef<Map<number, RoundSnapshot>>(new Map());
  const [matchHistory, setMatchHistory] = useState<MatchHistoryEntry[]>([]);
  const [playerDetail, setPlayerDetail] = useState<{ isOpen: boolean; player: Player | null }>({
    isOpen: false, player: null
  });
  const [maxRounds, setMaxRounds] = useState<number | null>(null);
  const [finalTeams, setFinalTeams] = useState<FinalTeam[] | null>(null);
  const [isShowingFinalTeams, setIsShowingFinalTeams] = useState(false);
  const [redirectCountdown, setRedirectCountdown] = useState<number | null>(null);
  const [showSaveTeamsModal, setShowSaveTeamsModal] = useState(false);
  const [teamsSaved, setTeamsSaved] = useState(false);
  const [editableFinalTeams, setEditableFinalTeams] = useState<EditableFinalTeam[] | null>(null);
  const [unassignedFromTeams, setUnassignedFromTeams] = useState<Player[]>([]);
  const [activeDragPlayer, setActiveDragPlayer] = useState<Player | null>(null);

  // Require 8px of movement before a drag starts - allows plain clicks to fire
  const finalTeamSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  // Game characters for character picker
  const [gameCharacters, setGameCharacters] = useState<Array<{ id: number; name: string; icon: string; icon_main: string; type: string; roles: string[]; primaryRole: string | null }>>([]);

  // Settings panel state
  const [showSettings, setShowSettings] = useState(true);
  const [matchMode, setMatchMode] = useState<string | null>(null);
  const [lobbyMode, setLobbyMode] = useState<boolean>(false);
  const [rankBias, setRankBias] = useState<number>(0);
  const [discordConfig, setDiscordConfig] = useState<{ guildId: string | null; categoryId: string | null; stagingVoiceId: string | null } | null>(null);
  const [summonState, setSummonState] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [showDiscordPicker, setShowDiscordPicker] = useState(false);
  const [moveOrganisers, setMoveOrganisers] = useState(false);

  // Metrics state
  const [metricsConfig, setMetricsConfig] = useState<MetricDefinition[]>([]);
  const [metricWeight, setMetricWeight] = useState<number>(50);
  const [metricScores, setMetricScores] = useState<MetricScores>({});
  const [newRatingsFlags, setNewRatingsFlags] = useState<Record<string, boolean>>({});
  const [metricsModal, setMetricsModal] = useState<{
    isOpen: boolean;
    lobbyIndex: number;
    matchIndex: number;
    winningTeam: 'teamA' | 'teamB' | undefined;
    round: number;
    filterTeam?: 'teamA' | 'teamB';
    readOnly?: boolean;
  } | null>(null);
  const [liveRatingPanel, setLiveRatingPanel] = useState<{
    lobbyIndex: number;
    matchIndex: number;
    filterTeam?: 'teamA' | 'teamB';
  } | null>(null);
  // Track what was auto-locked when the rating panel opened, so we release only
  // what we acquired - not a lock the user independently held via Adjust modal.
  // { type: 'team', lobbyIndex, matchIndex, teamId } or { type: 'lobby', lobbyId }
  const autoLockRef = useRef<
    | { type: 'team'; lobbyIndex: number; matchIndex: number; teamId: 'teamA' | 'teamB' }
    | { type: 'lobby'; lobbyId: number }
    | null
  >(null);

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

  // Lobbies with matches - initialised empty, populated from API
  const [lobbies, setLobbies] = useState<Lobby[]>([]);

  // Derived: auth gating & history mode
  const isTrialStarter = trialStartedBy === null || user?.user_id === trialStartedBy;
  const isViewingHistory = viewingRound < currentRound;

  // Displayed data: use snapshot when viewing history, live data otherwise
  const displayedLobbies = isViewingHistory
    ? (roundSnapshotsRef.current.get(viewingRound)?.lobbies ?? lobbies)
    : lobbies;
  const displayedDeltas = isViewingHistory
    ? (roundSnapshotsRef.current.get(viewingRound)?.ratingDeltas ?? {})
    : playerRatingDeltas;

  // Derive current-round player notes from roundNotes
  const playerNotes: PlayerNotes = roundNotes[currentRound] || {};

  // WebSocket real-time collaboration
  const onLobbyUpdated = useCallback((lobbyIndex: number, lobby: Lobby) => {
    setLobbies(prev => prev.map((l, i) => {
      if (i !== lobbyIndex) return l;
      return {
        ...lobby,
        matches: lobby.matches.map((incomingMatch, mi) => {
          const localMatch = l.matches[mi];
          if (!localMatch) return incomingMatch;
          const mergeSlots = (incomingSlots: any[], localSlots: any[]) =>
            incomingSlots.map((slot, si) => ({
              ...slot,
              playedCharacter: slot.playedCharacter ?? localSlots[si]?.playedCharacter ?? null,
            }));
          return {
            ...incomingMatch,
            teamA: { ...incomingMatch.teamA, slots: mergeSlots(incomingMatch.teamA.slots, localMatch.teamA.slots) },
            teamB: { ...incomingMatch.teamB, slots: mergeSlots(incomingMatch.teamB.slots, localMatch.teamB.slots) },
          };
        }),
      };
    }));
  }, []);

  const onMatchStatusChanged = useCallback((lobbyIndex: number, matchIndex: number, status: MatchStatus, winner?: 'teamA' | 'teamB') => {
    setLobbies(prev => prev.map((l, li) => li !== lobbyIndex ? l : {
      ...l,
      matches: l.matches.map((m, mi) => mi !== matchIndex ? m : { ...m, status, winner })
    }));
  }, []);

  const onRoundUpdated = useCallback((round: number, updatedLobbies: Lobby[]) => {
    // Snapshot current state before overwriting
    setLobbies(prev => {
      setCurrentRound(prevRound => {
        roundSnapshotsRef.current.set(prevRound, {
          lobbies: structuredClone(prev),
          unassignedPlayers: [], // WS listeners don't get unassigned player snapshots
          ratingDeltas: {},
        });
        return round;
      });
      return updatedLobbies;
    });
    setViewingRound(round);
  }, []);

  const onMetricScoresUpdated = useCallback((scores: MetricScores) => {
    setMetricScores(prev => ({ ...prev, ...scores }));
    // Mark each updated matchKey as having new ratings
    setNewRatingsFlags(prev => {
      const next = { ...prev };
      for (const key of Object.keys(scores)) {
        next[key] = true;
      }
      return next;
    });
  }, []);

  const onTrialFinished = useCallback((data: { isEarlyEnd?: boolean }) => {
    if (data.isEarlyEnd) setRedirectCountdown(3);
  }, []);

  const {
    isConnected,
    connectedUsers,
    lobbyLocks,
    matchClaims,
    lobbyClaims,
    rateModalUsers,
    chatMessages,
    addSystemMessage,
    emitChatMessage,
    voicePresenceIds,
    discordError,
    clearDiscordError,
    emitLobbyUpdate,
    emitMatchStatusChange,
    emitRoundUpdate,
    emitMetricScores,
    emitRateModalOpen,
    emitRateModalClose,
    emitTrialFinished,
    requestLobbyLock,
    releaseLobbyLock,
    claimTeam,
    releaseTeam,
    claimLobby,
    releaseLobby,
  } = useTrialSocket({
    uniId: isDemoMode ? undefined : uni_id,
    trialSessionId: isDemoMode ? undefined : trial_session_id,
    onLobbyUpdated,
    onMatchStatusChanged,
    onRoundUpdated,
    onMetricScoresUpdated,
    onTrialFinished,
  });

  // Compute voice presence: map discordId -> player.id for all players
  const playerVoicePresence = React.useMemo(() => {
    if (voicePresenceIds.size === 0) return new Set<number>();
    const result = new Set<number>();
    for (const player of allUnassignedPlayers) {
      if (player.discordId && voicePresenceIds.has(player.discordId)) {
        result.add(player.id);
      }
    }
    // Also check players assigned in lobbies
    for (const lobby of lobbies) {
      for (const match of lobby.matches) {
        for (const team of [match.teamA, match.teamB]) {
          for (const slot of team.slots) {
            if (slot.player?.discordId && voicePresenceIds.has(slot.player.discordId)) {
              result.add(slot.player.id);
            }
          }
        }
      }
    }
    return result;
  }, [voicePresenceIds, allUnassignedPlayers, lobbies]);

  // Broadcast rate modal open/close to other operators.
  // Fires for both MetricsRatingModal (non-readOnly) and LiveRatingPanel.
  // readOnly view is observing only - don't count as "rating".
  useEffect(() => {
    if (!isConnected) return;
    const isActivelyRating = (metricsModal && !metricsModal.readOnly) || !!liveRatingPanel;
    if (isActivelyRating) {
      emitRateModalOpen();
    } else {
      emitRateModalClose();
    }
    return () => {
      if (isActivelyRating) emitRateModalClose();
    };
  }, [metricsModal, liveRatingPanel, isConnected, emitRateModalOpen, emitRateModalClose]);

  // Countdown redirect for other operators when trial is ended by the starter
  useEffect(() => {
    if (redirectCountdown === null) return;
    if (redirectCountdown === 0) {
      navigate('/committee');
      return;
    }
    const timer = setTimeout(() => setRedirectCountdown(prev => prev !== null ? prev - 1 : null), 1000);
    return () => clearTimeout(timer);
  }, [redirectCountdown, navigate]);

  // Fetch data from API for active trial
  const fetchGameData = async (trialSessionId: number, uniId: number) => {
    setIsLoading(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = await committeeService.getActiveTrialSession(uniId, trialSessionId) as any;
      setCurrentGame(data.trial.game);
      setGameId(data.trial.game_id);
      setGameConfig(data.gameConfig);
      setLobbyCount(data.lobbyCount);
      setAllUnassignedPlayers(data.availablePlayers);
      setTrialStartedBy(data.trial.started_by ?? null);
      setTrialStarterName(data.trial.started_by_name ?? null);
      setIsServerDemo(data.trial.is_demo === true);
      setMaxRounds(data.trial.maxRounds ?? null);
      setMatchMode(data.trial.matchMode ?? null);
      setRankBias(data.trial.rankBias ?? 0);
      setLobbyMode(data.trial.lobbyMode ?? false);
      setDiscordConfig(data.discordConfig ?? null);

      // Load game characters for character picker
      if (data.gameCharacters) setGameCharacters(data.gameCharacters);

      // Load metrics config from lobby state (set at trial start, before lobbies exist)
      if (data.lobbyState) {
        if (data.lobbyState.metricsConfig) setMetricsConfig(data.lobbyState.metricsConfig);
        if (data.lobbyState.metricWeight != null) setMetricWeight(data.lobbyState.metricWeight);
        if (data.lobbyState.metricScores) setMetricScores(data.lobbyState.metricScores);
        if (data.lobbyState.roundNotes) setRoundNotes(data.lobbyState.roundNotes);
        if (data.lobbyState.moveOrganisers != null) setMoveOrganisers(!!data.lobbyState.moveOrganisers);
      }

      // Initialise lobbies from saved state or create empty ones.
      // Must check .length > 0 - [] is truthy but means no assignments yet.
      if (data.lobbyState && data.lobbyState.lobbies && data.lobbyState.lobbies.length > 0) {
        setLobbies(data.lobbyState.lobbies);
        const round = data.lobbyState.currentRound || 1;
        setCurrentRound(round);
        setViewingRound(round);
        if (data.lobbyState.matchHistory) {
          setMatchHistory(data.lobbyState.matchHistory);
          // Rebuild snapshots so history view works after refresh / for late joiners
          const snapshots = buildSnapshotsFromHistory(data.lobbyState.matchHistory, data.availablePlayers);
          snapshots.forEach((snapshot, round) => {
            roundSnapshotsRef.current.set(round, snapshot);
          });
        }
      } else {
        const emptyLobbies = createEmptyLobbies(data.lobbyCount, data.gameConfig);
        setLobbies(emptyLobbies);
        setViewingRound(1);
      }

      // Restore final teams if trial was already finished
      if (data.finalTeams) {
        setFinalTeams(data.finalTeams);
        setIsShowingFinalTeams(true);

        // Restore editable state if previously saved, otherwise build fresh
        if (data.lobbyState?.editableFinalTeams) {
          setEditableFinalTeams(data.lobbyState.editableFinalTeams);
        } else {
          setEditableFinalTeams(buildEditableTeams(data.finalTeams));
        }
        setUnassignedFromTeams([]);
      }

      // Check if teams were already saved
      if (data.lobbyState?.teamsSaved) {
        setTeamsSaved(true);
      }
    } catch (error) {
      console.error('Failed to fetch trial data:', error);
      await dialog.alert('Failed to load trial data. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch data from API for a specific game (fallback for when not in active trial)
  const fetchGameDataByGame = async (game: string) => {
    try {
      const data = await getTrialInitGame(game);
      if (data) {
        setCurrentGame((data as any).game);
        setGameConfig((data as any).gameConfig);
        setLobbyCount((data as any).lobbyCount);
        setAllUnassignedPlayers((data as any).availablePlayers);

        // Create empty lobbies based on the fetched config
        const emptyLobbies = createEmptyLobbies((data as any).lobbyCount, (data as any).gameConfig);
        setLobbies(emptyLobbies);
      }
    } catch {
      // Keep current data on error
    }
  };

  const handleSummonAll = async () => {
    if (!trial_session_id || !uni_id || summonState === 'loading') return;
    setSummonState('loading');
    try {
      await committeeService.summonToStaging(parseInt(uni_id), parseInt(trial_session_id), {});
      setSummonState('success');
      setTimeout(() => setSummonState('idle'), 3000);
    } catch {
      setSummonState('error');
      setTimeout(() => setSummonState('idle'), 4000);
    }
  };

  const saveLobbyState = async () => {
    if (!trial_session_id || !uni_id) return;

    try {
      await committeeService.saveLobbyState(parseInt(uni_id), parseInt(trial_session_id), {
        lobbies: lobbies,
        currentRound: currentRound,
        ...(editableFinalTeams ? { editableFinalTeams } : {}),
        ...(metricsConfig.length > 0 ? { metricsConfig } : {}),
        ...(metricWeight > 0 ? { metricWeight } : {}),
        ...(Object.keys(metricScores).length > 0 ? { metricScores } : {}),
        ...(Object.keys(roundNotes).length > 0 ? { roundNotes } : {}),
        moveOrganisers,
      });
      setHasUnsavedChanges(false);
    } catch {
      // Non-critical save failure - state preserved locally
    }
  };

  // Handle game change (for fallback mode)
  const handleGameChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newGame = e.target.value;
    fetchGameDataByGame(newGame);
  };

  // Fetch data from API on mount
  useEffect(() => {
    if (isDemoMode) {
      setCurrentGame('overwatch');
      setGameId(1);
      setGameConfig(DEMO_OW2_GAME_CONFIG);
      setLobbyCount(1);
      setAllUnassignedPlayers(DEMO_PLAYERS_TRIAL as any);
      setGameCharacters(DEMO_OW2_CHARACTERS as any);
      setLobbies([makeDemoLobby()]);
      setMetricsConfig(DEMO_METRICS_CFG);
      setMetricWeight(50);
      setLobbyMode(false);
      setMaxRounds(demoMaxRounds);
      setTrialStartedBy(null);
      setIsLoading(false);
      return;
    }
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
    if (lobbies.length > 0 && trial_session_id && uni_id && !isDemoMode) {
      setHasUnsavedChanges(true);
      const debounceMs = isConnected ? 10000 : 2000;
      const timeoutId = setTimeout(() => {
        saveLobbyState();
      }, debounceMs);

      return () => clearTimeout(timeoutId);
    }
  }, [lobbies, currentRound, isConnected, roundNotes]);

  // Demo mode: react to demoStage changes
  useEffect(() => {
    if (!isDemoMode) return;
    if (demoStage === 'trial-round2') {
      setCurrentRound(2);
      setViewingRound(2);
      setLobbies(prev => prev.map(lobby => ({
        ...lobby,
        matches: lobby.matches.map(match => ({ ...match, status: 'pending' as const, winner: undefined }))
      })));
    }
    if (demoStage === 'trial-results') {
      setIsShowingFinalTeams(true);
      setEditableFinalTeams(buildEditableTeams(DEMO_FINAL_TEAMS_TRIAL));
      setUnassignedFromTeams([]);
    }
  }, [isDemoMode, demoStage]);

  // On mobile, auto-open the player panel when the demo walkthrough reaches the attendance step
  // so the user can interact with player cards without needing to discover the floating button
  useEffect(() => {
    if (isDemoMode && walkthroughStep === 11 && window.innerWidth < 1024) {
      setShowPlayerPanel(true);
    }
  }, [isDemoMode, walkthroughStep]);

  // Auto-dismiss recommended banner when any match starts
  useEffect(() => {
    if (!showRecommendedBanner) return;
    const anyInProgress = lobbies.some(lobby =>
      lobby.matches.some(match => match.status === 'in_progress')
    );
    if (anyInProgress) setShowRecommendedBanner(false);
  }, [lobbies, showRecommendedBanner]);

  // Helper: build fresh editable teams from raw finalTeams
  const buildEditableTeams = (teams: FinalTeam[]): EditableFinalTeam[] =>
    teams.map(t => ({
      ...t,
      enabled: true,
      subs: [],
      playerRoles: Object.fromEntries(
        t.players.map(p => [p.id, p.roles?.[0] || ''])
      ),
    }));

  // Editable final teams helpers
  const toggleSub = (teamIdx: number, playerId: number) => {
    setEditableFinalTeams(prev => {
      if (!prev) return prev;
      return prev.map((t, i) => {
        if (i !== teamIdx) return t;
        const subs = t.subs.includes(playerId)
          ? t.subs.filter(id => id !== playerId)
          : [...t.subs, playerId];
        return { ...t, subs };
      });
    });
  };

  const toggleTeamEnabled = (teamIdx: number) => {
    setEditableFinalTeams(prev => {
      if (!prev) return prev;
      return prev.map((t, i) =>
        i === teamIdx ? { ...t, enabled: !t.enabled } : t
      );
    });
  };

  const updatePlayerRole = (teamIdx: number, playerId: number, role: string) => {
    setEditableFinalTeams(prev => {
      if (!prev) return prev;
      return prev.map((t, i) => {
        if (i !== teamIdx) return t;
        return { ...t, playerRoles: { ...t.playerRoles, [playerId]: role } };
      });
    });
  };

  const handleFinalTeamDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const player = active.data.current?.player as Player | undefined;
    if (player) setActiveDragPlayer(player);
  };

  const handleFinalTeamDragEnd = (event: DragEndEvent) => {
    setActiveDragPlayer(null);
    const { active, over } = event;
    if (!over || !editableFinalTeams) return;

    const sourceId = active.data.current?.sourceId as string;
    const player = active.data.current?.player as Player;
    const destId = over.id as string;

    if (!player || sourceId === destId) return;

    setEditableFinalTeams(prev => {
      if (!prev) return prev;
      const updated = prev.map(t => ({
        ...t,
        players: t.players.filter(p => p.id !== player.id),
      }));

      if (destId === 'unassigned') {
        setUnassignedFromTeams(prev => [...prev, player]);
      } else if (destId.startsWith('final-team-')) {
        const destIdx = parseInt(destId.replace('final-team-', ''));
        if (updated[destIdx]) {
          updated[destIdx] = {
            ...updated[destIdx],
            players: [...updated[destIdx].players, player],
          };
        }
      }

      // Remove from unassigned if dragging from there
      if (sourceId === 'unassigned') {
        setUnassignedFromTeams(prev => prev.filter(p => p.id !== player.id));
      }

      // Recalculate avgRating and re-sort
      const recalculated = updated.map(t => ({
        ...t,
        avgRating: t.players.length > 0
          ? Math.round((t.players.reduce((sum, p) => sum + (p.trialRating ?? 50), 0) / t.players.length) * 10) / 10
          : 0,
      }));

      return recalculated;
    });
  };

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
    setRoundNotes(prev => ({
      ...prev,
      [currentRound]: {
        ...(prev[currentRound] || {}),
        [playerId]: note,
      }
    }));
    setEditingNoteId(null);
  };

  const toggleLobby = (lobbyId: number): void => {
    setCollapsedLobbies(prev => ({
      ...prev,
      [lobbyId]: !prev[lobbyId]
    }));
  };

  const handleStartMatch = async (lobbyIndex: number, matchIndex: number): Promise<void> => {
    const match = lobbies[lobbyIndex]?.matches[matchIndex];
    if (match) {
      const teamACount = match.teamA.slots.filter(s => s.player != null).length;
      const teamBCount = match.teamB.slots.filter(s => s.player != null).length;
      const teamASlots = match.teamA.slots.length;
      const teamBSlots = match.teamB.slots.length;

      const warnings: string[] = [];
      if (teamACount === 0 || teamBCount === 0) {
        warnings.push('One of the teams has no players.');
      } else if (teamACount !== teamBCount) {
        warnings.push(`Teams are uneven (${teamACount}v${teamBCount}).`);
      }
      if (teamACount < teamASlots || teamBCount < teamBSlots) {
        warnings.push(`Teams have empty slots (${teamACount}/${teamASlots} vs ${teamBCount}/${teamBSlots}).`);
      }

      if (warnings.length > 0) {
        const ok = await dialog.confirm({ message: `${warnings.join(' ')} Start match anyway?`, variant: 'warning' });
        if (!ok) return;
      }
    }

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

  const completeMatch = async (lobbyIndex: number, matchIndex: number, winningTeam: 'teamA' | 'teamB'): Promise<void> => {
    try {
      if (!isDemoMode) {
        const lobby = lobbies[lobbyIndex];
        const match = lobby?.matches[matchIndex];

        const extractPlayers = (team: any) =>
          (team?.slots || [])
            .filter((slot: any) => slot.player !== null)
            .map((slot: any) => ({
              id: slot.player.id,
              name: slot.player.name,
              rank: slot.player.rank,
              role: slot.role,
              roleComfort: (slot.player.roleComfort || {})[slot.role] || 5,
              trialRating: slot.player.trialRating,
              mains: slot.player.mains || [],
              playedCharacter: slot.playedCharacter || null
            }));

        const matchResult = {
          round: currentRound,
          lobbyName: lobby?.name,
          matchName: match?.name,
          winner: winningTeam,
          teamA: { players: extractPlayers(match?.teamA) },
          teamB: { players: extractPlayers(match?.teamB) }
        };

        await publicService.reportMatchResult(matchResult);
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

      // In demo mode, advance the walkthrough past the "Select a winner" step
      if (isDemoMode) {
        window.dispatchEvent(new CustomEvent('demo-advance-walkthrough'));
      }
    } catch (error) {
      console.error('Error reporting match:', error);
      await dialog.alert('Failed to report match result. Please try again.');
    }
  };

  const handleReportWin = (lobbyIndex: number, matchIndex: number, winningTeam: 'teamA' | 'teamB'): void => {
    // Always complete immediately - rating is done separately via per-team Rate buttons
    completeMatch(lobbyIndex, matchIndex, winningTeam);
  };

  const isMatchRated = (round: number, lobbyIndex: number, matchIndex: number): boolean => {
    const matchKey = `round${round}_lobby${lobbyIndex}_match${matchIndex}`;
    return metricScores[matchKey] != null;
  };

  const isTeamRated = (round: number, lobbyIndex: number, matchIndex: number, teamId: 'teamA' | 'teamB'): boolean => {
    const matchKey = `round${round}_lobby${lobbyIndex}_match${matchIndex}`;
    const matchScores = metricScores[matchKey];
    if (!matchScores) return false;
    const srcLobbies = round === currentRound ? lobbies : (roundSnapshotsRef.current.get(round)?.lobbies ?? lobbies);
    const team = srcLobbies[lobbyIndex]?.matches[matchIndex]?.[teamId];
    if (!team) return false;
    return team.slots.some(s => s.player && matchScores[s.player.id]);
  };

  const handleRateMatch = (lobbyIndex: number, matchIndex: number): void => {
    const match = displayedLobbies[lobbyIndex].matches[matchIndex];
    if (!match.winner) return;
    setMetricsModal({ isOpen: true, lobbyIndex, matchIndex, winningTeam: match.winner, round: viewingRound });
  };

  const handleRegenerateTeams = async (updatedScores: MetricScores) => {
    if (!trial_session_id || !uni_id) return;
    try {
      const data = await committeeService.regenerateTeams(parseInt(uni_id), parseInt(trial_session_id), {
        metricScores: updatedScores,
        metricWeight,
      });
      if ((data as any).finalTeams) {
        setFinalTeams((data as any).finalTeams);
        setEditableFinalTeams(buildEditableTeams((data as any).finalTeams));
        setUnassignedFromTeams([]);
      }
    } catch {
      // Non-critical - teams remain as-is
    }
  };

  const handleMetricsSubmit = (scores: Record<number, Record<string, number>>) => {
    if (!metricsModal) return;
    const { lobbyIndex, matchIndex, winningTeam, round } = metricsModal;

    // Merge with existing scores (preserves ratings from other team's claimer)
    const matchKey = `round${round}_lobby${lobbyIndex}_match${matchIndex}`;
    const updatedScores = { ...metricScores, [matchKey]: { ...(metricScores[matchKey] || {}), ...scores } };
    setMetricScores(updatedScores);
    if (isConnected) emitMetricScores(updatedScores);
    addSystemMessage('You submitted player ratings', 'rating');

    // Determine match source based on round
    const modalLobbies = round === currentRound
      ? lobbies
      : (roundSnapshotsRef.current.get(round)?.lobbies ?? lobbies);
    const match = modalLobbies[lobbyIndex].matches[matchIndex];
    setMetricsModal(null);

    // Only complete the match if it isn't already completed (re-rating case)
    if (match.status !== 'completed' && winningTeam) {
      completeMatch(lobbyIndex, matchIndex, winningTeam);
    } else if (isShowingFinalTeams) {
      // Re-rating from history with final teams shown - regenerate teams
      handleRegenerateTeams(updatedScores);
    }
  };

  // Set played character for a player slot
  const handleSetPlayedCharacter = (lobbyIndex: number, matchIndex: number, teamId: 'teamA' | 'teamB', slotId: string, character: { id: number; name: string; icon: string } | null) => {
    setLobbies(prev => {
      const updated = prev.map((lobby, li) => {
        if (li !== lobbyIndex) return lobby;
        return {
          ...lobby,
          matches: lobby.matches.map((match, mi) => {
            if (mi !== matchIndex) return match;
            const team = match[teamId];
            return {
              ...match,
              [teamId]: {
                ...team,
                slots: team.slots.map(slot =>
                  slot.slotId === slotId ? { ...slot, playedCharacter: character } : slot
                )
              }
            };
          })
        };
      });
      if (isConnected) emitLobbyUpdate(lobbyIndex, updated[lobbyIndex]);
      return updated;
    });
  };

  // Live rating panel: immediate score update per-click
  const handleLiveScoreChange = (matchKey: string, playerId: number, metricId: string, value: number) => {
    setMetricScores(prev => {
      const updated = {
        ...prev,
        [matchKey]: {
          ...(prev[matchKey] || {}),
          [playerId]: {
            ...((prev[matchKey] || {})[playerId] || {}),
            [metricId]: value,
          },
        },
      };
      if (isConnected) emitMetricScores(updated, true);
      return updated;
    });
  };

  // CSV Export
  const handleExportCSV = () => {
    const date = new Date().toISOString().slice(0, 10);
    const escapeCSV = (val: unknown): string => {
      const s = val == null ? '' : Array.isArray(val) ? val.join('; ') : String(val);
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };
    const downloadCSV = (csv: string, filename: string) => {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    };

    // === Match History CSV ===
    const matchHeaders = [
      'Round', 'Lobby', 'Match Key', 'Player', 'Team', 'Role', 'Character',
      'Result', 'Rating Before', 'Rating After',
      ...metricsConfig.map(m => m.name),
    ];
    const matchRows: string[] = [];
    for (const entry of matchHistory) {
      for (const [teamLabel, teamData, teamKey] of [
        ['Team A', entry.teamA, 'teamA'],
        ['Team B', entry.teamB, 'teamB'],
      ] as [string, { players: MatchHistoryPlayer[] }, string][]) {
        const isWinner = entry.winner === teamKey;
        for (const player of teamData.players) {
          const playerMetrics = entry.matchKey
            ? (metricScores[entry.matchKey]?.[player.id] || {})
            : {};
          matchRows.push([
            String(entry.round),
            entry.lobbyName,
            entry.matchKey || '',
            player.name,
            teamLabel,
            player.role || '',
            player.playedCharacter?.name || '',
            isWinner ? 'Win' : 'Loss',
            player.ratingBefore != null ? String(Math.round(player.ratingBefore)) : '',
            player.ratingAfter != null ? String(Math.round(player.ratingAfter)) : '',
            ...metricsConfig.map(m => String(playerMetrics[m.id] ?? '')),
          ].map(escapeCSV).join(','));
        }
      }
    }
    downloadCSV([matchHeaders.join(','), ...matchRows].join('\n'), `${currentGame}-trial-${date}-matches.csv`);

    // === Player Summary CSV ===
    const playerStats = new Map<number, {
      name: string;
      rank: string;
      roles: string;
      rating: string;
      matches: number;
      wins: number;
      losses: number;
      characters: Set<string>;
      notes: string;
    }>();

    const getOrCreate = (player: Player) => {
      if (!playerStats.has(player.id)) {
        const avgMu = player.roleRatings
          ? (() => {
              const played = Object.values(player.roleRatings).filter(rr => rr.matchesInRole > 0);
              return played.length > 0 ? (played.reduce((s, rr) => s + rr.mu, 0) / played.length).toFixed(1) : (player.trialRating != null ? String(player.trialRating) : '');
            })()
          : (player.trialRating != null ? String(player.trialRating) : '');
        playerStats.set(player.id, {
          name: player.name,
          rank: player.rank || '',
          roles: player.roles?.join('; ') || '',
          rating: avgMu,
          matches: 0, wins: 0, losses: 0,
          characters: new Set(),
          notes: playerNotes[player.id] || '',
        });
      }
      return playerStats.get(player.id)!;
    };

    // Seed all known players first so everyone appears in the export
    for (const player of allUnassignedPlayers) getOrCreate(player);

    // Count matches from all completed rounds (stored in matchHistory by the server)
    for (const entry of matchHistory) {
      for (const [teamData, teamKey] of [
        [entry.teamA, 'teamA'],
        [entry.teamB, 'teamB'],
      ] as [{ players: MatchHistoryPlayer[] }, string][]) {
        const isWinner = entry.winner === teamKey;
        for (const hp of teamData.players) {
          // Find the full player object for proper init, fall back to name-only
          const fullPlayer = allUnassignedPlayers.find(p => p.id === hp.id);
          const stats = fullPlayer
            ? getOrCreate(fullPlayer)
            : (playerStats.get(hp.id) ?? (() => {
                const s = { name: hp.name, rank: '', roles: hp.role || '', rating: '', matches: 0, wins: 0, losses: 0, characters: new Set<string>(), notes: '' };
                playerStats.set(hp.id, s);
                return s;
              })());
          stats.matches++;
          if (isWinner) stats.wins++;
          else stats.losses++;
          if (hp.playedCharacter?.name) stats.characters.add(hp.playedCharacter.name);
        }
      }
    }

    // Also count current round's completed matches (not yet in matchHistory)
    for (const lobby of lobbies) {
      for (const match of lobby.matches) {
        if (match.status !== 'completed') continue;
        for (const teamKey of ['teamA', 'teamB'] as const) {
          for (const slot of match[teamKey].slots) {
            if (!slot.player) continue;
            const stats = getOrCreate(slot.player);
            stats.matches++;
            if (match.winner === teamKey) stats.wins++;
            else if (match.winner) stats.losses++;
            if (slot.playedCharacter?.name) stats.characters.add(slot.playedCharacter.name);
          }
        }
      }
    }

    const playerHeaders = ['Player Name', 'Rank', 'Roles', 'Rating', 'Matches Played', 'Wins', 'Losses', 'Characters Played', 'Notes'];
    const playerRows = Array.from(playerStats.values()).map(s => [
      s.name, s.rank, s.roles, s.rating,
      String(s.matches), String(s.wins), String(s.losses),
      Array.from(s.characters).join('; '),
      s.notes,
    ].map(escapeCSV).join(','));

    setTimeout(() => {
      downloadCSV([playerHeaders.join(','), ...playerRows].join('\n'), `${currentGame}-trial-${date}-players.csv`);
    }, 300);
  };

  const handleManualAdjust = async (lobbyIndex: number, matchIndex: number): Promise<void> => {
    const lobby = lobbies[lobbyIndex];

    // Request lock if WebSocket is connected
    if (isConnected && lobby) {
      const result = await requestLobbyLock(lobby.id);
      if (!result.granted) {
        await dialog.alert({ message: result.reason || 'This lobby is being edited by another user', variant: 'warning' });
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

  /** Release whatever auto-lock we acquired when the rating panel was opened. */
  const releaseAutoLock = (): void => {
    if (!autoLockRef.current || !isConnected) return;
    const lock = autoLockRef.current;
    if (lock.type === 'team') {
      releaseTeam(lock.lobbyIndex, lock.matchIndex, lock.teamId);
    } else {
      releaseLobbyLock(lock.lobbyId);
    }
    autoLockRef.current = null;
  };

  /**
   * Open the LiveRatingPanel and auto-acquire the appropriate lock:
   *  - Per-team panel  → claim the team (claimTeam)
   *  - Full lobby panel (lobbyMode "Manage Players") → lock the lobby (requestLobbyLock)
   * The lock is released automatically when the panel closes, only if we acquired it.
   */
  const handleOpenLiveRatingPanel = async (
    lobbyIndex: number,
    matchIndex: number,
    filterTeam?: 'teamA' | 'teamB',
  ): Promise<void> => {
    // Toggling the same panel closed
    if (
      liveRatingPanel?.lobbyIndex === lobbyIndex &&
      liveRatingPanel?.matchIndex === matchIndex &&
      liveRatingPanel?.filterTeam === filterTeam
    ) {
      handleCloseLiveRatingPanel();
      return;
    }

    // Release any previous auto-lock before acquiring a new one
    releaseAutoLock();

    if (isConnected) {
      if (filterTeam) {
        // Per-team: claim that team so other operators see it's in use
        const result = await claimTeam(lobbyIndex, matchIndex, filterTeam);
        if (result.granted) {
          autoLockRef.current = { type: 'team', lobbyIndex, matchIndex, teamId: filterTeam };
        }
        // Still open the panel even if claim wasn't granted - they can see who holds it
      } else {
        // Full lobby (lobbyMode): lock the lobby
        const lobby = lobbies[lobbyIndex];
        if (lobby) {
          const result = await requestLobbyLock(lobby.id);
          if (result.granted) {
            autoLockRef.current = { type: 'lobby', lobbyId: lobby.id };
          }
        }
      }
    }

    setLiveRatingPanel({ lobbyIndex, matchIndex, filterTeam });
  };

  const handleCloseLiveRatingPanel = (): void => {
    releaseAutoLock();
    setLiveRatingPanel(null);
    // Advance the demo walkthrough when the user closes the rating panel on the panel step (index 9)
    if (isDemoMode && walkthroughStep === 9) {
      window.dispatchEvent(new Event('demo-advance-walkthrough'));
    }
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

  const handlePlayerClick = (player: Player): void => {
    setPlayerDetail({ isOpen: true, player });
  };

  const openPlayerActions = (player: Player, anchorRect?: DOMRect): void => {
    const isMobile = window.innerWidth < 768;
    const estimatedMenuWidth = Math.min(isMobile ? 280 : 240, window.innerWidth - 24);
    const defaultX = isMobile
      ? Math.max(12, (window.innerWidth - estimatedMenuWidth) / 2)
      : 24;
    const x = anchorRect
      ? Math.max(12, Math.min(window.innerWidth - estimatedMenuWidth - 12, anchorRect.left + anchorRect.width / 2 - estimatedMenuWidth / 2))
      : defaultX;
    const y = anchorRect
      ? Math.max(12, Math.min(window.innerHeight - 220, anchorRect.bottom + 8))
      : Math.max(24, window.innerHeight * 0.25);

    setContextMenu({
      isOpen: true,
      x,
      y,
      player,
    });
  };

  const handleContextMenu = (e: React.MouseEvent, player: Player): void => {
    e.preventDefault();
    const targetRect = e.currentTarget instanceof Element
      ? e.currentTarget.getBoundingClientRect()
      : undefined;
    openPlayerActions(player, targetRect);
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

  const handleMarkNotPresent = async (player: Player): Promise<void> => {
    // Capture before await to avoid stale closure
    // Step 11 = Attendance (advance to Confirm absence step before showing dialog)
    // Step 12 = Confirm absence (advance past it once user responds to dialog)
    const onAttendanceStep = isDemoMode && walkthroughStep === 11;
    const onConfirmStep = isDemoMode && walkthroughStep === 12;
    if (onAttendanceStep) window.dispatchEvent(new Event('demo-advance-walkthrough'));

    const confirmed = await dialog.confirm({
      message: `Mark ${player.name} as not present? They will stay in the unassigned list but be excluded from auto-assign and AI recommendations.`,
      confirmLabel: 'Mark Not Present',
      variant: 'danger',
    });

    // Advance past confirm dialog step (works whether we arrived from step 11 or were already on step 12)
    if (onAttendanceStep || onConfirmStep) window.dispatchEvent(new Event('demo-advance-walkthrough'));

    if (!confirmed) return;
    try {
      if (uni_id && trial_session_id) {
        await committeeService.markSignupNoShow(parseInt(uni_id), parseInt(trial_session_id), player.id, true);
      }
      // Clear from any assigned lobby slots and sync
      setLobbies(prevLobbies => {
        const updated = prevLobbies.map(lobby => ({
          ...lobby,
          matches: lobby.matches.map(match => ({
            ...match,
            teamA: {
              ...match.teamA,
              slots: match.teamA.slots.map(slot =>
                slot.player?.id === player.id ? { ...slot, player: null } : slot
              ),
            },
            teamB: {
              ...match.teamB,
              slots: match.teamB.slots.map(slot =>
                slot.player?.id === player.id ? { ...slot, player: null } : slot
              ),
            },
          })),
        }));
        if (isConnected) {
          updated.forEach((lobby, i) => {
            if (JSON.stringify(lobby) !== JSON.stringify(prevLobbies[i])) {
              emitLobbyUpdate(i, lobby);
            }
          });
        }
        return updated;
      });
      // Keep in pool but flag as not present
      setAllUnassignedPlayers(prev => prev.map(p => p.id === player.id ? { ...p, notPresent: true } : p));
    } catch {
      await dialog.alert({ message: 'Failed to mark not present', variant: 'danger' });
    }
  };

  const handleMarkPresent = async (player: Player): Promise<void> => {
    try {
      if (uni_id && trial_session_id) {
        await committeeService.markSignupNoShow(parseInt(uni_id), parseInt(trial_session_id), player.id, false);
      }
      setAllUnassignedPlayers(prev => prev.map(p => p.id === player.id ? { ...p, notPresent: false } : p));
    } catch {
      await dialog.alert({ message: 'Failed to mark present', variant: 'danger' });
    }
  };

  const handleAssignToSlot = (player: Player, lobbyIndex: number, matchIndex: number, slotId: string): void => {
    if (player.notPresent) return;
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

    // If player is marked not present, only allow marking them as present
    if (player.notPresent) {
      return [
        {
          label: 'Mark as Present',
          onClick: handleMarkPresent,
          icon: (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          ),
        },
      ];
    }

    const notPresentAction: ContextMenuAction = {
      label: 'Mark Not Present',
      onClick: handleMarkNotPresent,
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7a4 4 0 11-8 0 4 4 0 018 0zM9 14a6 6 0 00-6 6v1h8m6-6l4 4m0-4l-4 4" />
        </svg>
      ),
    };

    if (isAssigned) {
      // Player is assigned - find their current slot so we can exclude it from "Move to..."
      let currentSlotId: string | null = null;
      for (const lobby of lobbies) {
        for (const match of lobby.matches) {
          for (const slot of [...match.teamA.slots, ...match.teamB.slots]) {
            if (slot.player?.id === player.id) {
              currentSlotId = slot.slotId;
              break;
            }
          }
          if (currentSlotId) break;
        }
        if (currentSlotId) break;
      }

      const availableSlots = getAvailableSlots().filter(slot => slot.slotId !== currentSlotId);

      const moveToSubmenus = availableSlots.length > 0
        ? (() => {
            const slotsByLobby = availableSlots.reduce((acc, slot) => {
              if (!acc[slot.lobbyName]) acc[slot.lobbyName] = [];
              acc[slot.lobbyName].push(slot);
              return acc;
            }, {} as Record<string, typeof availableSlots>);

            return [{
              label: 'Move to...',
              icon: (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                </svg>
              ),
              children: Object.entries(slotsByLobby).map(([lobbyName, slots]) => ({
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
              }))
            }];
          })()
        : [];

      return [
        {
          label: 'Move to Unassigned',
          onClick: handleMoveToUnassigned,
          icon: (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          )
        },
        ...moveToSubmenus,
        notPresentAction,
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
          },
          notPresentAction,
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
      return [
        ...Object.entries(slotsByLobby).map(([lobbyName, slots]) => ({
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
      })),
        notPresentAction,
      ];
    }
  };

  const totalAssignedPlayers: number = displayedLobbies.reduce((sum, lobby) =>
    sum + lobby.matches.reduce((matchSum, match) =>
      matchSum + getPlayersFromTeam(match.teamA).length + getPlayersFromTeam(match.teamB).length, 0), 0);

  // Check if all matches are in progress or completed
  const allMatchesStarted = lobbies.every(lobby =>
    lobby.matches.every(match => match.status !== 'pending')
  );

  // Check if all matches are completed (require at least one lobby with matches)
  const totalMatches = lobbies.reduce((sum, lobby) => sum + lobby.matches.length, 0);
  const completedMatches = lobbies.reduce((sum, lobby) =>
    sum + lobby.matches.filter(match => match.status === 'completed').length, 0);
  const allMatchesCompleted = totalMatches > 0 && completedMatches === totalMatches;

  // Determine if this is the final round
  const isFinalRound = maxRounds != null && currentRound >= maxRounds;

  // Max rank order across all players (for rank normalisation in score breakdown)
  const maxRankOrder = React.useMemo(() => {
    let max = 0;
    for (const p of allUnassignedPlayers) {
      if (p.rankOrder != null && p.rankOrder > max) max = p.rankOrder;
    }
    for (const lobby of lobbies) {
      for (const match of lobby.matches) {
        for (const slot of [...match.teamA.slots, ...match.teamB.slots]) {
          if (slot.player?.rankOrder != null && slot.player.rankOrder > max) max = slot.player.rankOrder;
        }
      }
    }
    return max || null;
  }, [allUnassignedPlayers, lobbies]);

  const handleFinishTrial = async (isEarlyEnd = false): Promise<void> => {
    if (isDemoMode) {
      window.dispatchEvent(new CustomEvent('demo-advance-phase'));
      setIsShowingFinalTeams(true);
      setEditableFinalTeams(buildEditableTeams(DEMO_FINAL_TEAMS_TRIAL));
      setUnassignedFromTeams([]);
      return;
    }
    const managingUsers = Object.values(rateModalUsers);
    if (managingUsers.length > 0) {
      await dialog.alert({ message: `${managingUsers[0].displayName} is currently rating players. Please wait for them to finish.`, variant: 'warning' });
      return;
    }
    if (!allMatchesCompleted) {
      await dialog.alert({ message: 'All matches must be completed before finishing the trial.', variant: 'warning' });
      return;
    }
    if (!trial_session_id || !uni_id) return;

    if (!await dialog.confirm({ message: 'Finish the trial and generate final team recommendations?', variant: 'warning' })) return;

    setIsProcessingNextRound(true);
    try {
      const data = await committeeService.finishTrial(parseInt(uni_id), parseInt(trial_session_id), {
        metricScores,
        metricWeight,
      });

      if ((data as any).updatedPlayers) {
        setAllUnassignedPlayers((data as any).updatedPlayers);
      }
      if ((data as any).matchHistory) {
        setMatchHistory((data as any).matchHistory);
      }

      setFinalTeams((data as any).finalTeams);
      setEditableFinalTeams(buildEditableTeams((data as any).finalTeams));
      setUnassignedFromTeams([]);
      setIsShowingFinalTeams(true);
      addSystemMessage('Trial complete: team recommendations generated', 'finish');
      if (isConnected) {
        emitTrialFinished({
          finalTeams: (data as any).finalTeams,
          matchHistory: (data as any).matchHistory ?? [],
          updatedPlayers: (data as any).updatedPlayers ?? [],
          isEarlyEnd,
        });
      }
    } catch (err: any) {
      await dialog.alert({ message: err.message || 'An unexpected error occurred', variant: 'danger' });
    } finally {
      setIsProcessingNextRound(false);
    }
  };

  const handleEndTrial = async (): Promise<void> => {
    if (!trial_session_id || !uni_id) return;
    if (!await dialog.confirm({ message: 'End the trial and mark it as complete? This cannot be undone.', variant: 'warning' })) return;

    setIsProcessingNextRound(true);
    try {
      await committeeService.closeTrialSession(parseInt(uni_id), parseInt(trial_session_id));
      navigate('/committee');
    } catch (err: any) {
      await dialog.alert({ message: err.message || 'An unexpected error occurred', variant: 'danger' });
    } finally {
      setIsProcessingNextRound(false);
    }
  };

  const handleRegenerateFromButton = async (): Promise<void> => {
    if (!trial_session_id || !uni_id) return;
    if (!await dialog.confirm({ message: 'Regenerate team recommendations using current ratings?', variant: 'info' })) return;

    setIsProcessingNextRound(true);
    try {
      await handleRegenerateTeams(metricScores);
      setIsShowingFinalTeams(true);
    } finally {
      setIsProcessingNextRound(false);
    }
  };

  const handleNextRound = async (): Promise<void> => {
    if (isDemoMode) {
      // Use demo-advance-walkthrough (not demo-advance-phase) so the stage does NOT
      // jump to 'trial-results' - only handleFinishTrial should trigger that transition.
      window.dispatchEvent(new CustomEvent('demo-advance-walkthrough'));
      const newRound = currentRound + 1;
      setCurrentRound(newRound);
      setViewingRound(newRound);
      setLobbies(prevLobbies => {
        const updated = prevLobbies.map(lobby => ({
          ...lobby,
          matches: lobby.matches.map(match => ({
            ...match,
            status: 'pending' as const,
            winner: undefined,
          })),
        }));
        if (isConnected) emitRoundUpdate(newRound, updated);
        return updated;
      });
      return;
    }
    if (metricsModal) {
      await dialog.alert({ message: 'Please close the active rating modal before starting the next round.', variant: 'warning' });
      return;
    }
    const managingUsers = Object.values(rateModalUsers);
    if (managingUsers.length > 0) {
      await dialog.alert({ message: `${managingUsers[0].displayName} is currently rating players. Please wait for them to finish.`, variant: 'warning' });
      return;
    }
    if (!allMatchesCompleted) {
      await dialog.alert({ message: 'All matches must be completed before starting the next round.', variant: 'warning' });
      return;
    }

    // Warn if any completed matches haven't been rated
    if (metricsConfig.length > 0) {
      const hasUnrated = lobbies.some((lobby, li) =>
        lobby.matches.some((match, mi) =>
          match.status === 'completed' && !isMatchRated(currentRound, li, mi)
        )
      );
      if (hasUnrated) {
        const ok = await dialog.confirm({ message: 'Some matches have not been rated. Continue anyway?', variant: 'warning' });
        if (!ok) return;
      }
    }

    // Fallback: demo mode (no trial_session_id) - simple increment + reset
    if (!trial_session_id || !uni_id) {
      const newRound = currentRound + 1;

      // Snapshot current round before advancing
      roundSnapshotsRef.current.set(currentRound, {
        lobbies: structuredClone(lobbies),
        unassignedPlayers: structuredClone(allUnassignedPlayers),
        ratingDeltas: structuredClone(playerRatingDeltas),
      });

      // Compute simulated rating deltas from match outcomes (+1 win, -1 loss)
      const simDeltas: Record<number, PlayerRatingDelta> = {};
      for (const lobby of lobbies) {
        for (const match of lobby.matches) {
          if (!match.winner) continue;
          const loserKey = match.winner === 'teamA' ? 'teamB' : 'teamA';
          for (const slot of match[match.winner].slots) {
            if (slot.player) simDeltas[slot.player.id] = { muDelta: 1, sigmaDelta: 0 };
          }
          for (const slot of match[loserKey].slots) {
            if (slot.player) simDeltas[slot.player.id] = { muDelta: -1, sigmaDelta: 0 };
          }
        }
      }
      setPlayerRatingDeltas(simDeltas);

      setCurrentRound(newRound);
      setViewingRound(newRound);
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

    setIsProcessingNextRound(true);

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = await committeeService.advanceToNextRound(parseInt(uni_id!), parseInt(trial_session_id!), {}) as any;

      // Snapshot current round before advancing
      roundSnapshotsRef.current.set(currentRound, {
        lobbies: structuredClone(lobbies),
        unassignedPlayers: structuredClone(allUnassignedPlayers),
        ratingDeltas: structuredClone(playerRatingDeltas),
      });

      // Compute rating deltas
      if (data.updatedPlayers) {
        // Build map of old players from both unassigned + assigned in lobbies
        const oldPlayersMap = new Map<number, Player>();
        allUnassignedPlayers.forEach(p => oldPlayersMap.set(p.id, p));
        lobbies.forEach(lobby =>
          lobby.matches.forEach(match =>
            [...match.teamA.slots, ...match.teamB.slots].forEach(slot => {
              if (slot.player) oldPlayersMap.set(slot.player.id, slot.player);
            })
          )
        );

        const deltas: Record<number, PlayerRatingDelta> = {};
        for (const newPlayer of data.updatedPlayers as Player[]) {
          const oldPlayer = oldPlayersMap.get(newPlayer.id);
          if (!oldPlayer) continue;

          const oldRating = oldPlayer.trialRating != null ? Math.round(oldPlayer.trialRating) : 0;
          const newRating = newPlayer.trialRating != null ? Math.round(newPlayer.trialRating) : 0;
          const muDelta = newRating - oldRating;

          // Compute sigma deltas
          let sigmaDelta = 0;
          if (newPlayer.roleRatings && oldPlayer.roleRatings) {
            const newSigmas = Object.values(newPlayer.roleRatings).map(rr => rr.sigma);
            const oldSigmas = Object.values(oldPlayer.roleRatings).map(rr => rr.sigma);
            const newAvg = newSigmas.length > 0 ? newSigmas.reduce((a, b) => a + b, 0) / newSigmas.length : 0;
            const oldAvg = oldSigmas.length > 0 ? oldSigmas.reduce((a, b) => a + b, 0) / oldSigmas.length : 0;
            sigmaDelta = newAvg - oldAvg;
          }

          if (muDelta !== 0 || Math.abs(sigmaDelta) > 0.01) {
            deltas[newPlayer.id] = { muDelta, sigmaDelta };
          }
        }
        setPlayerRatingDeltas(deltas);
        setAllUnassignedPlayers(data.updatedPlayers);
      }

      // Replace with full history from server (server always returns all rounds)
      if (data.matchHistory) {
        setMatchHistory(data.matchHistory);
      }

      const newRound = currentRound + 1;
      setCurrentRound(newRound);
      setViewingRound(newRound);
      setLobbies(data.recommendedLobbies);
      addSystemMessage(`Round ${newRound} started: moving players`, 'round');
      if (isConnected) emitRoundUpdate(newRound, data.recommendedLobbies);
      setShowRecommendedBanner(true);
    } catch (err: any) {
      await dialog.alert({ message: err.message || 'An unexpected error occurred', variant: 'danger' });
    } finally {
      setIsProcessingNextRound(false);
    }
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
      {/* Discord Error Banner */}
      {discordError && (
        <div className="max-w-7xl mx-auto mb-4">
          <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300">
            <svg className="w-5 h-5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z" clipRule="evenodd" />
            </svg>
            <span className="text-sm flex-1">{discordError}</span>
            <button onClick={clearDiscordError} className="text-red-400 hover:text-red-300 transition-colors">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </button>
          </div>
        </div>
      )}
      {(isDemoMode || isServerDemo) && (
        <div className="max-w-7xl mx-auto mb-4">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-4">
            <div className="flex items-start gap-3">
              <svg className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              <div className="min-w-0 flex-1">
                <p className="text-amber-300 font-semibold text-sm mb-1">Demo Mode</p>
                <p className="text-amber-100/80 text-sm mb-2">
                  You are running a simulated trial with synthetic players. This is a safe sandbox to explore the organising tools before managing a real trial.
                </p>
                <ul className="text-xs text-amber-100/60 space-y-0.5">
                  <li>Players are synthetic; their ratings never affect real player data</li>
                  <li>Teams cannot be saved to your roster from a demo session</li>
                  <li>Discord voice channel creation and announcements are disabled</li>
                  <li>Desktop is recommended — drag-and-drop interactions work best with a mouse</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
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
                {(() => { const s = gameConfig.roleSlots?.reduce((sum, r) => sum + r.count, 0) ?? gameConfig.teamSize; return `${s}v${s}`; })()}
              </span>
              {trial_session_id && (
                <button
                  onClick={() => setShowSettings(prev => !prev)}
                  className={`p-2 rounded-xl border transition-all ${theme.bgTertiary} ${theme.border} ${theme.textMuted} hover:text-purple-300`}
                  title={showSettings ? 'Hide settings' : 'Show settings'}
                >
                  <svg className={`w-5 h-5 transition-transform ${showSettings ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
              )}
              {isShowingFinalTeams && (
                <button
                  onClick={handleExportCSV}
                  className={`p-2 rounded-xl border transition-all ${theme.bgTertiary} ${theme.border} ${theme.textMuted} hover:text-emerald-300`}
                  title="Export trial data as CSV"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                  </svg>
                </button>
              )}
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
              {connectedUsers.map((cu) => (
                <div
                  key={cu.userId}
                  className="relative"
                  title={cu.displayName}
                >
                  {cu.avatarUrl ? (
                    <img
                      src={cu.avatarUrl}
                      alt={cu.displayName}
                      className="w-6 h-6 rounded-full border-2 border-slate-800 object-cover"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full border-2 border-slate-800 bg-gradient-to-br from-purple-500 to-cyan-500 flex items-center justify-center text-[10px] font-bold text-white">
                      {cu.displayName.charAt(0).toUpperCase()}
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

      {/* Settings Info Panel */}
      {showSettings && trial_session_id && (
        <div className="max-w-7xl mx-auto mb-3">
          <div className={`${theme.surface} ${theme.border} rounded-xl px-4 py-3 flex flex-wrap items-center gap-2`}>
            {/* Mode */}
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg ${theme.bgTertiary} ${theme.border}`}>
              <span className={`text-[10px] uppercase tracking-wider font-semibold ${theme.textMuted}`}>Mode</span>
              <span className={`text-xs font-medium ${theme.textPrimary}`}>{matchMode || 'Standard'}</span>
            </div>
            {/* Lobbies */}
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg ${theme.bgTertiary} ${theme.border}`}>
              <span className={`text-[10px] uppercase tracking-wider font-semibold ${theme.textMuted}`}>Lobbies</span>
              <span className={`text-xs font-medium ${theme.textPrimary}`}>{lobbyCount}</span>
            </div>
            {/* Rounds */}
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg ${theme.bgTertiary} ${theme.border}`}>
              <span className={`text-[10px] uppercase tracking-wider font-semibold ${theme.textMuted}`}>Rounds</span>
              <span className={`text-xs font-medium ${theme.textPrimary}`}>{maxRounds ?? 'Unlimited'}</span>
            </div>
            {/* Rank Bias */}
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg ${theme.bgTertiary} ${theme.border}`}>
              <span className={`text-[10px] uppercase tracking-wider font-semibold ${theme.textMuted}`}>Rank Bias</span>
              <span className={`text-xs font-medium ${theme.textPrimary}`}>{rankBias}% Rank / {100 - rankBias}% Trial</span>
            </div>
            {/* Lobby Mode */}
            {lobbyMode && (
              <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600/20 border border-cyan-500/30`}>
                <span className="text-[10px] uppercase tracking-wider font-semibold text-cyan-400">Lobby Mode</span>
                <span className="text-xs font-medium text-cyan-300">On</span>
              </div>
            )}
            {/* Metrics */}
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg ${theme.bgTertiary} ${theme.border}`}>
              <span className={`text-[10px] uppercase tracking-wider font-semibold ${theme.textMuted}`}>Metrics</span>
              <span className={`text-xs font-medium ${theme.textPrimary}`}>
                {metricsConfig.length > 0 ? `${metricsConfig.length} metrics (weight: ${metricWeight}%)` : 'None'}
              </span>
            </div>
            {/* Discord */}
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg ${theme.bgTertiary} ${theme.border}`}>
              <span className={`text-[10px] uppercase tracking-wider font-semibold ${theme.textMuted}`}>Discord</span>
              {discordConfig?.guildId ? (
                <span className="flex items-center gap-1 text-xs font-medium text-green-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400"></span>
                  Connected
                </span>
              ) : (
                <span className={`text-xs font-medium ${theme.textMuted}`}>Not configured</span>
              )}
              {discordConfig?.guildId && (
                <button
                  onClick={() => setShowDiscordPicker(true)}
                  className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-slate-600/60 hover:bg-slate-500/60 text-slate-300 border border-slate-500/30 transition-colors"
                  title="Configure category and staging channel"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                  Configure
                </button>
              )}
            </div>
            {discordConfig?.guildId && (
              <button
                onClick={() => {
                  const next = !moveOrganisers;
                  setMoveOrganisers(next);
                  // Persist immediately so the socket handler picks it up
                  if (trial_session_id && uni_id) {
                    committeeService.saveLobbyState(parseInt(uni_id), parseInt(trial_session_id), {
                      lobbies,
                      currentRound,
                      ...(editableFinalTeams ? { editableFinalTeams } : {}),
                      ...(metricsConfig.length > 0 ? { metricsConfig } : {}),
                      ...(metricWeight > 0 ? { metricWeight } : {}),
                      ...(Object.keys(metricScores).length > 0 ? { metricScores } : {}),
                      ...(Object.keys(roundNotes).length > 0 ? { roundNotes } : {}),
                      moveOrganisers: next,
                    }).catch(() => {});
                  }
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                  moveOrganisers
                    ? 'bg-amber-600/20 border-amber-500/40 text-amber-300'
                    : 'bg-slate-600/20 border-slate-500/40 text-slate-400 hover:bg-slate-600/30'
                }`}
                title={moveOrganisers ? 'Organisers will be moved by the bot. Click to disable.' : 'Organisers are excluded from bot moves. Click to enable.'}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
                Move Organisers: {moveOrganisers ? 'On' : 'Off'}
              </button>
            )}
            {discordConfig?.guildId && (
              <button
                onClick={handleSummonAll}
                disabled={summonState === 'loading'}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all disabled:opacity-60 disabled:cursor-not-allowed ${
                  summonState === 'success'
                    ? 'bg-green-600/20 border-green-500/40 text-green-400'
                    : summonState === 'error'
                    ? 'bg-red-600/20 border-red-500/40 text-red-400'
                    : 'bg-violet-600/20 border-violet-500/40 text-violet-300 hover:bg-violet-600/30'
                }`}
                title="Move all players from lobby voice channels back to the staging channel"
              >
                {summonState === 'loading' ? (
                  <>
                    <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    Summoning...
                  </>
                ) : summonState === 'success' ? (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    Summoned
                  </>
                ) : summonState === 'error' ? (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                    Failed
                  </>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    Summon All
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Round Indicator */}
      <div data-demo="demo-round-controls" className="max-w-7xl mx-auto mb-4 sm:mb-6">
        <div className="relative bg-gradient-to-r from-purple-600 via-fuchsia-600 to-cyan-600 rounded-2xl overflow-hidden shadow-2xl">
          <div className="absolute inset-0 bg-black/10 backdrop-blur-sm"></div>
          <div className="relative px-4 sm:px-8 py-5 sm:py-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
              {/* Round Number */}
              <div className="flex items-baseline gap-3">
                <div className="text-base sm:text-lg font-medium text-white/90">Round</div>
                <div className="flex items-baseline">
                  <div className="text-5xl sm:text-6xl font-black tracking-tight text-white">{viewingRound}</div>
                  {maxRounds != null && (
                    <span className="text-2xl font-bold text-white/60 ml-1">/ {maxRounds}</span>
                  )}
                </div>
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
                {/* Prev round button */}
                <button
                  onClick={() => setViewingRound(Math.max(1, viewingRound - 1))}
                  disabled={viewingRound === 1}
                  className="p-2 sm:p-2.5 bg-white/15 hover:bg-white/25 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl transition-all backdrop-blur-sm border border-white/20 text-white"
                  title="View previous round"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                {/* Next Round / Forward button */}
                {isViewingHistory ? (
                  <>
                    <button
                      onClick={() => setViewingRound(viewingRound + 1)}
                      className="p-2 sm:p-2.5 bg-white/15 hover:bg-white/25 rounded-xl transition-all backdrop-blur-sm border border-white/20 text-white"
                      title="View next round"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </button>
                    <button
                      onClick={() => setViewingRound(currentRound)}
                      className="px-4 sm:px-5 py-2 sm:py-2.5 bg-white/15 hover:bg-white/25 rounded-xl transition-all backdrop-blur-sm border border-white/20 font-semibold text-sm sm:text-base text-white"
                    >
                      Back to Live
                    </button>
                  </>
                ) : finalTeams !== null ? (
                  /* Teams already generated - show Regenerate + End Trial */
                  <>
                    <button
                      onClick={handleRegenerateFromButton}
                      disabled={isProcessingNextRound || !isTrialStarter}
                      className="px-3 sm:px-4 py-2 sm:py-2.5 bg-white/15 hover:bg-white/25 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl transition-all backdrop-blur-sm border border-white/20 font-medium text-xs sm:text-sm text-white/80 flex items-center gap-1.5"
                      title="Recalculate team recommendations using current ratings"
                    >
                      {isProcessingNextRound ? (
                        <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      ) : (
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                      )}
                      Regenerate Teams
                    </button>
                    <button
                      onClick={handleEndTrial}
                      disabled={isProcessingNextRound || !isTrialStarter}
                      className="px-4 sm:px-5 py-2 sm:py-2.5 bg-gradient-to-r from-green-600/80 to-emerald-600/80 hover:from-green-500/80 hover:to-emerald-500/80 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl transition-all backdrop-blur-sm border border-green-400/30 font-semibold text-sm sm:text-base text-white flex items-center gap-2"
                      title={!isTrialStarter ? `Only ${trialStarterName || 'the operator who started this trial'} can end the trial` : 'Mark trial as complete'}
                    >
                      {isProcessingNextRound && (
                        <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      )}
                      End Trial
                    </button>
                  </>
                ) : (
                  <>
                    {!allMatchesCompleted && totalMatches > 0 && (
                      <span className="text-xs text-slate-400 mr-1">
                        {completedMatches}/{totalMatches} matches
                      </span>
                    )}
                    {Object.keys(rateModalUsers).length > 0 && (
                      <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-medium">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse flex-shrink-0" />
                        {Object.values(rateModalUsers).length === 1
                          ? `${Object.values(rateModalUsers)[0].displayName} is rating...`
                          : `${Object.values(rateModalUsers).length} operators are rating...`}
                      </div>
                    )}
                    <button
                      data-demo="demo-next-round"
                      onClick={isFinalRound ? () => handleFinishTrial(false) : handleNextRound}
                      disabled={(!(isDemoMode && !skipWalkthrough) && !allMatchesCompleted) || isProcessingNextRound || !isTrialStarter || Object.keys(rateModalUsers).length > 0}
                      className={`px-4 sm:px-5 py-2 sm:py-2.5 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-all backdrop-blur-sm border font-semibold text-sm sm:text-base text-white flex items-center gap-2 ${
                        isFinalRound || (allMatchesCompleted && !isProcessingNextRound && Object.keys(rateModalUsers).length === 0)
                          ? 'bg-gradient-to-r from-green-600/80 to-emerald-600/80 hover:from-green-500/80 hover:to-emerald-500/80 border-green-400/30'
                          : 'bg-white/15 hover:bg-white/25 border-white/20'
                      }`}
                      title={!isTrialStarter ? `Only ${trialStarterName || 'the operator who started this trial'} can advance rounds` : Object.keys(rateModalUsers).length > 0 ? `${Object.values(rateModalUsers)[0].displayName} is currently rating players` : !allMatchesCompleted ? `Complete all matches to proceed (${completedMatches}/${totalMatches} done)` : isFinalRound ? 'Finish trial and generate team recommendations' : 'Advance to next round'}
                    >
                      {isProcessingNextRound && (
                        <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      )}
                      {isProcessingNextRound ? 'Processing...' : isFinalRound ? 'Finish Trial' : 'Next Round'}
                    </button>
                    {!isFinalRound && (
                      <button
                        onClick={() => handleFinishTrial(true)}
                        disabled={!allMatchesCompleted || isProcessingNextRound || !isTrialStarter || Object.keys(rateModalUsers).length > 0}
                        className="px-3 sm:px-4 py-2 sm:py-2.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl transition-all border border-amber-400/40 font-semibold text-xs sm:text-sm text-white flex items-center gap-1.5 shadow-sm shadow-amber-900/30"
                        title={Object.keys(rateModalUsers).length > 0 ? `${Object.values(rateModalUsers)[0].displayName} is currently rating players` : 'End the trial now and generate team recommendations'}
                      >
                        <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3l14 9-14 9V3z" />
                        </svg>
                        Finish Trial
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* AI Recommended Banner */}
      {showRecommendedBanner && (
        <div className="max-w-7xl mx-auto mb-4">
          <div className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border ${theme.surface} border-purple-500/30 bg-purple-500/10`}>
            <div className="flex items-center gap-2 text-sm">
              <svg className="w-5 h-5 text-purple-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
              </svg>
              <span className="text-purple-200">
                AI-recommended teams for Round {currentRound}. Edit freely before starting matches.
              </span>
            </div>
            <button
              onClick={() => setShowRecommendedBanner(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 transition-colors flex-shrink-0"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* History mode banner */}
      {isViewingHistory && (
        <div className="max-w-7xl mx-auto mb-4">
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-amber-500/30 bg-amber-500/10">
            <div className="flex items-center gap-2 text-sm">
              <svg className="w-5 h-5 text-amber-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="text-amber-200">
                Viewing Round {viewingRound} history (read-only). Live round is {currentRound}.
              </span>
            </div>
            <button
              onClick={() => setViewingRound(currentRound)}
              className="px-3 py-1 rounded-lg bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 transition-colors text-sm font-medium flex-shrink-0"
            >
              Back to Live
            </button>
          </div>
        </div>
      )}

      {/* Final Teams View - Editable (hidden when viewing history) */}
      {isShowingFinalTeams && !isViewingHistory && editableFinalTeams && (
        <div data-demo="demo-final-teams" className="max-w-7xl mx-auto mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <h2 className={`text-xl sm:text-2xl font-bold ${theme.textSecondary}`}>Final Team Recommendations</h2>
            <div className="flex items-center gap-2">
              {(uni_id && trial_session_id) || isDemoMode ? (
                <button
                  data-demo="demo-save"
                  onClick={() => {
                    if (isDemoMode) {
                      markDemoCompleted();
                      window.dispatchEvent(new CustomEvent('demo-advance-phase'));
                      return;
                    }
                    setShowSaveTeamsModal(true);
                  }}
                  disabled={teamsSaved && !isDemoMode}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-all flex items-center gap-2 ${
                    teamsSaved
                      ? 'bg-green-500/20 text-green-300 cursor-default border border-green-500/30'
                      : 'bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-400 hover:to-emerald-500 text-white'
                  }`}
                >
                  {teamsSaved ? (
                    <>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      Teams Saved
                    </>
                  ) : isDemoMode ? (
                    'Save teams / End demo'
                  ) : (
                    'Save as Official Teams'
                  )}
                </button>
              ) : null}
              <button
                onClick={() => setIsShowingFinalTeams(false)}
                className={`px-4 py-2 ${theme.surface} ${theme.border} rounded-xl text-sm font-medium ${theme.textMuted} hover:text-white transition-colors`}
              >
                Back to Rounds
              </button>
            </div>
          </div>

          <p className={`text-xs mb-4 ${theme.textMuted}`}>
            Drag players between teams to adjust. Toggle subs and enable/disable teams before saving.
          </p>

          <DndContext sensors={finalTeamSensors} onDragStart={handleFinalTeamDragStart} onDragEnd={handleFinalTeamDragEnd}>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {editableFinalTeams.map((team, teamIdx) => {
                const teamColors = [
                  { gradient: 'from-yellow-500/20 to-amber-600/20', border: 'border-yellow-500/30', badge: 'bg-yellow-500/20 text-yellow-300', accent: 'text-yellow-400' },
                  { gradient: 'from-slate-400/20 to-gray-500/20', border: 'border-slate-400/30', badge: 'bg-slate-400/20 text-slate-300', accent: 'text-slate-300' },
                  { gradient: 'from-orange-600/20 to-amber-700/20', border: 'border-orange-600/30', badge: 'bg-orange-600/20 text-orange-300', accent: 'text-orange-400' },
                ];
                const color = teamColors[teamIdx] || { gradient: 'from-purple-600/20 to-cyan-600/20', border: 'border-purple-500/30', badge: 'bg-purple-500/20 text-purple-300', accent: 'text-purple-400' };
                const isSub = (id: number) => team.subs.includes(id);
                const subCount = team.players.filter(p => isSub(p.id)).length;
                const starterCount = team.players.length - subCount;

                return (
                  <FinalTeamDropZone key={teamIdx} id={`final-team-${teamIdx}`}>
                    <div className={`${theme.surface} backdrop-blur-sm rounded-xl border ${color.border} overflow-hidden transition-opacity ${team.enabled ? '' : 'opacity-50'}`}>
                      {/* Team Header */}
                      <div className={`bg-gradient-to-r ${color.gradient} px-5 py-4 border-b ${color.border}`}>
                        <div className="flex items-center justify-between">
                          <h3 className={`text-xl font-bold ${color.accent}`}>{team.name}</h3>
                          <div className="flex items-center gap-2">
                            <span className={`px-3 py-1 rounded-lg text-sm font-semibold ${color.badge}`}>
                              Avg: {team.avgRating}
                            </span>
                            <label className="flex items-center gap-1.5 cursor-pointer" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={team.enabled}
                                onChange={() => toggleTeamEnabled(teamIdx)}
                                className="rounded border-slate-500"
                              />
                              <span className={`text-xs ${theme.textMuted}`}>Include</span>
                            </label>
                          </div>
                        </div>
                        <p className={`text-xs mt-1 ${theme.textMuted}`}>
                          {starterCount} starter{starterCount !== 1 ? 's' : ''}{subCount > 0 ? `, ${subCount} sub${subCount !== 1 ? 's' : ''}` : ''}
                        </p>
                      </div>

                      {/* Player List */}
                      <div className="p-3 space-y-1.5">
                        {team.players.map((player, pIdx) => {
                          const playerIsSub = isSub(player.id);
                          return (
                            <DraggableFinalPlayer key={player.id} player={player} sourceId={`final-team-${teamIdx}`}>
                              <div
                                className={`flex items-center gap-2 px-3 py-2.5 rounded-lg ${theme.surfaceActive} transition-colors hover:ring-1 hover:ring-purple-500/30 cursor-pointer ${playerIsSub ? 'opacity-60' : ''}`}
                                onClick={() => setPlayerDetail({ isOpen: true, player })}
                              >
                                {/* Drag handle indicator */}
                                <svg className={`w-3.5 h-3.5 flex-shrink-0 ${theme.textMuted}`} fill="currentColor" viewBox="0 0 20 20">
                                  <path d="M7 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM13 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM13 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM13 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" />
                                </svg>
                                <span className={`text-xs font-bold w-5 text-center ${theme.textMuted}`}>{pIdx + 1}</span>
                                <div className="flex-1 min-w-0">
                                  <span className={`font-medium text-sm truncate block ${theme.textPrimary}`}>{player.name}</span>
                                  {/* Role selector or role display */}
                                  {gameConfig.roleSlots && gameConfig.roleSlots.length > 0 && gameConfig.roleSlots[0]?.role !== 'Flex' ? (
                                    <select
                                      value={team.playerRoles[player.id] || ''}
                                      onChange={(e) => { e.stopPropagation(); updatePlayerRole(teamIdx, player.id, e.target.value); }}
                                      onClick={(e) => e.stopPropagation()}
                                      className={`text-xs mt-0.5 px-1 py-0.5 rounded border ${theme.border} bg-slate-800 text-white outline-none cursor-pointer`}
                                    >
                                      <option value="">Flex</option>
                                      {gameConfig.roleSlots.map(rs => (
                                        <option key={rs.role} value={rs.role}>{rs.role}</option>
                                      ))}
                                    </select>
                                  ) : player.roles && player.roles.length > 0 ? (
                                    <span className={`text-xs ${theme.textMuted}`}>{player.roles.join(', ')}</span>
                                  ) : null}
                                </div>
                                {/* Mains icons */}
                                {player.mains && player.mains.length > 0 && (
                                  <div className="flex items-center gap-0.5 flex-shrink-0">
                                    {player.mains.slice(0, 2).map((main, idx) => (
                                      <img
                                        key={main.id}
                                        src={idx === 0 && main.icon_main ? main.icon_main : main.icon}
                                        alt={main.name}
                                        title={main.name}
                                        className="w-6 h-6 rounded"
                                      />
                                    ))}
                                  </div>
                                )}
                                {/* Game rank */}
                                {player.gameRank?.icon_url && (
                                  <img
                                    src={player.gameRank.icon_url}
                                    alt={player.gameRank.display_name}
                                    title={player.gameRank.display_name}
                                    className="w-5 h-5 object-contain flex-shrink-0"
                                  />
                                )}
                                {/* Sub toggle */}
                                <button
                                  onClick={(e) => { e.stopPropagation(); toggleSub(teamIdx, player.id); }}
                                  className={`text-xs px-1.5 py-0.5 rounded flex-shrink-0 transition-colors ${
                                    playerIsSub ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-600/30 text-slate-500 hover:text-slate-300'
                                  }`}
                                >
                                  {playerIsSub ? 'SUB' : 'sub'}
                                </button>
                                {/* Rating */}
                                <span className={`text-sm font-bold flex-shrink-0 ${
                                  player.trialRating != null
                                    ? player.trialRating >= 60 ? 'text-green-400'
                                      : player.trialRating >= 40 ? 'text-yellow-400'
                                      : 'text-red-400'
                                    : theme.textMuted
                                }`}>
                                  {player.trialRating != null ? player.trialRating.toFixed(1) : '-'}
                                </span>
                              </div>
                            </DraggableFinalPlayer>
                          );
                        })}
                        {team.players.length === 0 && (
                          <div className={`text-center py-6 text-xs ${theme.textMuted}`}>
                            Drop players here
                          </div>
                        )}
                      </div>
                    </div>
                  </FinalTeamDropZone>
                );
              })}

              {/* Unassigned zone */}
              <FinalTeamDropZone id="unassigned">
                <div className={`${theme.surface} backdrop-blur-sm rounded-xl border border-dashed ${theme.border} overflow-hidden`}>
                  <div className={`px-5 py-3 border-b ${theme.border}`}>
                    <h3 className={`text-sm font-semibold ${theme.textMuted}`}>Unassigned</h3>
                  </div>
                  <div className="p-3 space-y-1.5 min-h-[60px]">
                    {unassignedFromTeams.map((player) => (
                      <DraggableFinalPlayer key={player.id} player={player} sourceId="unassigned">
                        <div
                          className={`flex items-center gap-3 px-3 py-2 rounded-lg ${theme.surfaceActive} cursor-pointer hover:ring-1 hover:ring-purple-500/30`}
                          onClick={() => setPlayerDetail({ isOpen: true, player })}
                        >
                          <svg className={`w-3.5 h-3.5 flex-shrink-0 ${theme.textMuted}`} fill="currentColor" viewBox="0 0 20 20">
                            <path d="M7 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM13 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM13 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM13 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" />
                          </svg>
                          <span className={`text-sm ${theme.textPrimary}`}>{player.name}</span>
                          <span className={`text-xs ml-auto ${theme.textMuted}`}>
                            {player.trialRating != null ? player.trialRating.toFixed(1) : '-'}
                          </span>
                        </div>
                      </DraggableFinalPlayer>
                    ))}
                    {unassignedFromTeams.length === 0 && (
                      <p className={`text-xs text-center py-2 ${theme.textMuted}`}>Drop players here to remove from teams</p>
                    )}
                  </div>
                </div>
              </FinalTeamDropZone>
            </div>

            {/* Drag overlay */}
            <DragOverlay style={{ zIndex: 20000 }}>
              {activeDragPlayer && (
                <div className={`flex items-center gap-3 px-3 py-2.5 rounded-lg ${theme.surface} border ${theme.border} shadow-xl`}>
                  <span className={`font-medium text-sm ${theme.textPrimary}`}>{activeDragPlayer.name}</span>
                  <span className={`text-xs ${theme.textMuted}`}>
                    {activeDragPlayer.trialRating != null ? activeDragPlayer.trialRating.toFixed(1) : '-'}
                  </span>
                </div>
              )}
            </DragOverlay>
          </DndContext>
        </div>
      )}

      <div className={`max-w-[1920px] mx-auto grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-4 sm:gap-6 items-start ${isShowingFinalTeams && !isViewingHistory ? 'hidden' : ''}`}>
          {/* Lobbies Section */}
          <div data-demo="demo-lobby">
            <h2 className={`text-xl sm:text-2xl font-bold ${theme.textSecondary} mb-3 sm:mb-4`}>Active Lobbies</h2>
            <div className="space-y-4 sm:space-y-6">
            {displayedLobbies.map((lobby, lobbyIndex) => {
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
                    {/* Lobby claim badge (lobby mode) */}
                    {lobbyMode && (() => {
                      const lobbyClaim = lobbyClaims[lobbyIndex];
                      const isMyLobbyClaim = lobbyClaim?.userId === user?.user_id;
                      return (
                        <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                          {lobbyClaim ? (
                            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border ${
                              isMyLobbyClaim
                                ? 'bg-cyan-500/20 border-cyan-500/30'
                                : 'bg-slate-600/40 border-slate-500/30'
                            }`}>
                              {lobbyClaim.avatarUrl ? (
                                <img src={lobbyClaim.avatarUrl} alt="" className="w-5 h-5 rounded-full" />
                              ) : (
                                <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold text-white ${isMyLobbyClaim ? 'bg-cyan-500/60' : 'bg-slate-500/60'}`}>
                                  {lobbyClaim.displayName.charAt(0).toUpperCase()}
                                </div>
                              )}
                              <span className={`text-xs font-medium ${isMyLobbyClaim ? 'text-cyan-300' : 'text-slate-300'}`}>
                                {isMyLobbyClaim ? 'Your lobby' : `${lobbyClaim.displayName}`}
                              </span>
                              {isMyLobbyClaim && !isViewingHistory && (
                                <button
                                  onClick={() => releaseLobby(lobbyIndex)}
                                  className="text-[10px] text-cyan-400/70 hover:text-red-400 transition-colors ml-0.5"
                                  title="Release lobby claim"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                  </svg>
                                </button>
                              )}
                            </div>
                          ) : !isViewingHistory && isConnected && (
                            <button
                              onClick={async () => {
                                const result = await claimLobby(lobbyIndex);
                                if (!result.granted) {
                                  await dialog.alert({ message: result.reason || 'Could not claim lobby', variant: 'warning' });
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-600/20 hover:bg-cyan-600/40 text-cyan-300 border border-cyan-500/30 transition-colors"
                            >
                              Claim Lobby
                            </button>
                          )}
                        </div>
                      );
                    })()}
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
                        <div>
                          <span className="text-xs text-amber-300 font-medium">
                            {lobbyLocks[lobby.id].displayName} is editing
                          </span>
                          <p className="text-[10px] text-amber-400/70 leading-tight">
                            Lobby locked. Changes by others are blocked.
                          </p>
                        </div>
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
                          {match.status === 'pending' && !isViewingHistory && (
                            <button
                              data-demo="demo-start-match"
                              onClick={() => handleStartMatch(lobbyIndex, matchIndex)}
                              className="bg-green-600/80 hover:bg-green-500/80 px-3 py-1 rounded-lg text-xs font-medium transition-colors text-white"
                            >
                              Start Match
                            </button>
                          )}
                          {(match.status === 'in_progress' || match.status === 'completed') && !isViewingHistory && (
                            <button
                              onClick={() => handleCancelMatch(lobbyIndex, matchIndex)}
                              className="bg-red-600/80 hover:bg-red-500/80 px-3 py-1 rounded-lg text-xs font-medium transition-colors text-white"
                            >
                              Cancel Match
                            </button>
                          )}
                          {lobbyMode && (match.status === 'in_progress' || match.status === 'completed') && !isViewingHistory && (
                            <button
                              onClick={() => handleOpenLiveRatingPanel(lobbyIndex, matchIndex)}
                              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors text-white ${
                                liveRatingPanel?.lobbyIndex === lobbyIndex && liveRatingPanel?.matchIndex === matchIndex && !liveRatingPanel?.filterTeam
                                  ? 'bg-purple-500 hover:bg-purple-400 ring-1 ring-purple-400/50'
                                  : 'bg-purple-600/80 hover:bg-purple-500/80'
                              }`}
                              title="Opens the rating panel and auto-locks this lobby so other operators can see it's in use"
                            >
                              Manage Players
                            </button>
                          )}
                          {Object.keys(rateModalUsers).length > 0 && metricsConfig.length > 0 && (
                            <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-medium">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse flex-shrink-0" />
                              {Object.values(rateModalUsers).length === 1
                                ? `${Object.values(rateModalUsers)[0].displayName} is rating`
                                : `${Object.values(rateModalUsers).length} rating`}
                            </div>
                          )}
                          {!isViewingHistory && (
                            <button
                              data-demo="demo-adjust"
                              onClick={() => handleManualAdjust(lobbyIndex, matchIndex)}
                              className="bg-gradient-to-r from-purple-600/80 to-cyan-600/80 hover:from-purple-500/80 hover:to-cyan-500/80 px-3 py-1 rounded-lg text-xs font-medium transition-colors text-white border border-purple-500/30"
                            >
                              Adjust
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Teams Container */}
                      {(() => {
                        const claimKey = `${lobbyIndex}_${matchIndex}`;
                        const claims = matchClaims[claimKey];
                        const teamAClaim = claims?.teamA;
                        const teamBClaim = claims?.teamB;
                        // Which team (if any) has the current user claimed in this match?
                        const myClaimInMatch: 'teamA' | 'teamB' | null =
                          teamAClaim?.userId === user?.user_id ? 'teamA'
                          : teamBClaim?.userId === user?.user_id ? 'teamB'
                          : null;
                        // In non-lobby mode: can only rate the team you claimed, or any team if nobody claimed anything
                        const canRateTeamA = lobbyMode || myClaimInMatch === null || myClaimInMatch === 'teamA';
                        const canRateTeamB = lobbyMode || myClaimInMatch === null || myClaimInMatch === 'teamB';
                        return (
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
                          onOpenActions={openPlayerActions}
                          onUnassign={isViewingHistory ? undefined : handleMoveToUnassigned}
                          onPlayerClick={handlePlayerClick}
                          showRoleComfort={showRoleComfort}
                          showMains={gameConfig.showMains}
                          currentGame={currentGame}
                          matchStatus={match.status}
                          matchWinner={match.winner}
                          ratingDeltas={displayedDeltas}
                          voicePresenceSet={playerVoicePresence}
                          gameCharacters={gameCharacters}
                          lobbyIndex={lobbyIndex}
                          matchIndex={matchIndex}
                          onSetPlayedCharacter={isViewingHistory ? undefined : handleSetPlayedCharacter}
                          claimedBy={teamAClaim ? { displayName: teamAClaim.displayName, avatarUrl: teamAClaim.avatarUrl } : null}
                          isClaimedByMe={teamAClaim?.userId === user?.user_id}
                          onClaimTeam={() => claimTeam(lobbyIndex, matchIndex, 'teamA')}
                          onReleaseTeam={() => releaseTeam(lobbyIndex, matchIndex, 'teamA')}
                          hasMetrics={metricsConfig.length > 0}
                          hasTeamRatings={isTeamRated(viewingRound, lobbyIndex, matchIndex, 'teamA')}
                          onRateInProgress={!isViewingHistory && !lobbyMode && match.status === 'in_progress' && canRateTeamA ? () => {
                            handleOpenLiveRatingPanel(lobbyIndex, matchIndex, 'teamA');
                          } : undefined}
                          onRateTeam={!isViewingHistory && match.winner && canRateTeamA ? () => {
                            setMetricsModal({ isOpen: true, lobbyIndex, matchIndex, winningTeam: match.winner!, round: viewingRound, filterTeam: 'teamA' });
                            setNewRatingsFlags(prev => ({ ...prev, [`round${viewingRound}_lobby${lobbyIndex}_match${matchIndex}`]: false }));
                          } : undefined}
                          onViewTeamRatings={!isViewingHistory ? () => {
                            setMetricsModal({ isOpen: true, lobbyIndex, matchIndex, winningTeam: match.winner ?? undefined, round: viewingRound, filterTeam: 'teamA', readOnly: true });
                            setNewRatingsFlags(prev => ({ ...prev, [`round${viewingRound}_lobby${lobbyIndex}_match${matchIndex}`]: false }));
                          } : undefined}
                          hasNewRatings={!!newRatingsFlags[`round${viewingRound}_lobby${lobbyIndex}_match${matchIndex}`] && myClaimInMatch !== 'teamA'}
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
                          onOpenActions={openPlayerActions}
                          onUnassign={isViewingHistory ? undefined : handleMoveToUnassigned}
                          onPlayerClick={handlePlayerClick}
                          showRoleComfort={showRoleComfort}
                          showMains={gameConfig.showMains}
                          currentGame={currentGame}
                          matchStatus={match.status}
                          matchWinner={match.winner}
                          ratingDeltas={displayedDeltas}
                          voicePresenceSet={playerVoicePresence}
                          gameCharacters={gameCharacters}
                          lobbyIndex={lobbyIndex}
                          matchIndex={matchIndex}
                          onSetPlayedCharacter={isViewingHistory ? undefined : handleSetPlayedCharacter}
                          claimedBy={teamBClaim ? { displayName: teamBClaim.displayName, avatarUrl: teamBClaim.avatarUrl } : null}
                          isClaimedByMe={teamBClaim?.userId === user?.user_id}
                          onClaimTeam={() => claimTeam(lobbyIndex, matchIndex, 'teamB')}
                          onReleaseTeam={() => releaseTeam(lobbyIndex, matchIndex, 'teamB')}
                          hasMetrics={metricsConfig.length > 0}
                          hasTeamRatings={isTeamRated(viewingRound, lobbyIndex, matchIndex, 'teamB')}
                          onRateInProgress={!isViewingHistory && !lobbyMode && match.status === 'in_progress' && canRateTeamB ? () => {
                            handleOpenLiveRatingPanel(lobbyIndex, matchIndex, 'teamB');
                          } : undefined}
                          onRateTeam={!isViewingHistory && match.winner && canRateTeamB ? () => {
                            setMetricsModal({ isOpen: true, lobbyIndex, matchIndex, winningTeam: match.winner!, round: viewingRound, filterTeam: 'teamB' });
                            setNewRatingsFlags(prev => ({ ...prev, [`round${viewingRound}_lobby${lobbyIndex}_match${matchIndex}`]: false }));
                          } : undefined}
                          onViewTeamRatings={!isViewingHistory ? () => {
                            setMetricsModal({ isOpen: true, lobbyIndex, matchIndex, winningTeam: match.winner ?? undefined, round: viewingRound, filterTeam: 'teamB', readOnly: true });
                            setNewRatingsFlags(prev => ({ ...prev, [`round${viewingRound}_lobby${lobbyIndex}_match${matchIndex}`]: false }));
                          } : undefined}
                          hasNewRatings={!!newRatingsFlags[`round${viewingRound}_lobby${lobbyIndex}_match${matchIndex}`] && myClaimInMatch !== 'teamB'}
                        />
                      </div>
                        );
                      })()}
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
        <div data-demo="demo-unassigned" className={`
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
              <p className={`text-sm ${theme.textMuted}`}>
                {filteredPlayers.filter(p => !p.notPresent).length} player{filteredPlayers.filter(p => !p.notPresent).length !== 1 ? 's' : ''}
                {filteredPlayers.some(p => p.notPresent) && (
                  <span className="ml-2 text-red-400 text-xs">
                    ({filteredPlayers.filter(p => p.notPresent).length} not present)
                  </span>
                )}
              </p>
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
                       currentGame === 'league' ? 'Champions' :
                       currentGame === 'Marvel Rivals' ? 'Heroes' : 'Characters'}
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
                    onOpenActions={openPlayerActions}
                    onClick={handlePlayerClick}
                    showRoleComfort={showRoleComfort}
                    showMains={gameConfig.showMains}
                    currentGame={currentGame}
                    ratingDelta={displayedDeltas[player.id]}
                    isInVoice={playerVoicePresence.has(player.id)}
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
        gameCharacters={gameCharacters}
        lobbyIndex={modalState.lobbyIndex}
        matchIndex={modalState.matchIndex}
        matchStatus={lobbies[modalState.lobbyIndex].matches[modalState.matchIndex].status}
        onSetPlayedCharacter={handleSetPlayedCharacter}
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

    {/* Player Detail Modal */}
    {playerDetail.isOpen && playerDetail.player && (
      <PlayerDetailModal
        isOpen={playerDetail.isOpen}
        onClose={() => setPlayerDetail({ isOpen: false, player: null })}
        player={playerDetail.player}
        uniId={uni_id!}
        trialSessionId={trial_session_id!}
        matchHistory={matchHistory}
        playerNotes={playerNotes}
        roundNotes={roundNotes}
        currentRound={currentRound}
        onSaveNote={handleSaveNote}
        ratingDelta={displayedDeltas[playerDetail.player.id]}
        metricsConfig={metricsConfig}
        metricScores={metricScores}
        metricWeight={metricWeight}
        rankBias={rankBias}
        maxRankOrder={maxRankOrder}
      />
    )}

    {/* Save Teams Modal */}
    {showSaveTeamsModal && editableFinalTeams && uni_id && trial_session_id && (
      <SaveTeamsModal
        isOpen={showSaveTeamsModal}
        onClose={() => setShowSaveTeamsModal(false)}
        finalTeams={editableFinalTeams}
        uniId={uni_id}
        trialSessionId={trial_session_id}
        onSaved={() => { setTeamsSaved(true); setShowSaveTeamsModal(false); }}
      />
    )}

    {/* Metrics Rating Modal */}
    {metricsModal && (() => {
      const modalLobbies = metricsModal.round === currentRound
        ? lobbies
        : (roundSnapshotsRef.current.get(metricsModal.round)?.lobbies ?? lobbies);
      return (
        <MetricsRatingModal
          isOpen={true}
          onClose={() => setMetricsModal(null)}
          onSubmit={handleMetricsSubmit}
          match={modalLobbies[metricsModal.lobbyIndex].matches[metricsModal.matchIndex]}
          winningTeam={metricsModal.winningTeam}
          metricsConfig={metricsConfig}
          lobbyName={modalLobbies[metricsModal.lobbyIndex].name}
          matchName={modalLobbies[metricsModal.lobbyIndex].matches[metricsModal.matchIndex].name}
          theme={theme}
          initialScores={metricScores[`round${metricsModal.round}_lobby${metricsModal.lobbyIndex}_match${metricsModal.matchIndex}`]}
          filterTeam={metricsModal.filterTeam}
          readOnly={metricsModal.readOnly}
          gameCharacters={gameCharacters}
          onScoreChange={!metricsModal.readOnly ? (playerId, metricId, value) => {
            const matchKey = `round${metricsModal.round}_lobby${metricsModal.lobbyIndex}_match${metricsModal.matchIndex}`;
            setMetricScores(prev => {
              const updated = {
                ...prev,
                [matchKey]: {
                  ...(prev[matchKey] || {}),
                  [playerId]: { ...((prev[matchKey] || {})[playerId] || {}), [metricId]: value },
                },
              };
              if (isConnected) emitMetricScores(updated, true);
              return updated;
            });
          } : undefined}
          onSetPlayedCharacter={!metricsModal.readOnly ? (teamId, slotId, character) => {
            handleSetPlayedCharacter(metricsModal.lobbyIndex, metricsModal.matchIndex, teamId, slotId, character);
          } : undefined}
        />
      );
    })()}

    {/* Discord Channel Picker Modal */}
    {showDiscordPicker && trial_session_id && uni_id && discordConfig && (
      <DiscordChannelPickerModal
        isOpen={showDiscordPicker}
        onClose={() => setShowDiscordPicker(false)}
        uniId={uni_id}
        trialSessionId={trial_session_id}
        currentCategoryId={discordConfig.categoryId}
        currentStagingVoiceId={discordConfig.stagingVoiceId}
        canCreateStaging={!discordConfig.stagingVoiceId}
        onUpdated={(update) => {
          setDiscordConfig(prev => prev ? { ...prev, ...update } : prev);
          setShowDiscordPicker(false);
        }}
      />
    )}

    {/* Trial Chat - floating collapsible panel */}
    <TrialChatPanel
      messages={chatMessages}
      currentUserId={user?.user_id}
      onSendMessage={emitChatMessage}
      isConnected={isConnected}
    />

    {/* Live Rating Panel (mid-match) */}
    {liveRatingPanel && lobbies[liveRatingPanel.lobbyIndex]?.matches[liveRatingPanel.matchIndex] && (
      <LiveRatingPanel
        lobbyIndex={liveRatingPanel.lobbyIndex}
        matchIndex={liveRatingPanel.matchIndex}
        match={lobbies[liveRatingPanel.lobbyIndex].matches[liveRatingPanel.matchIndex]}
        lobbyName={lobbies[liveRatingPanel.lobbyIndex].name}
        metricsConfig={metricsConfig}
        metricScores={metricScores}
        matchKey={`round${currentRound}_lobby${liveRatingPanel.lobbyIndex}_match${liveRatingPanel.matchIndex}`}
        playerNotes={playerNotes}
        onScoreChange={handleLiveScoreChange}
        onSaveNote={handleSaveNote}
        onClose={handleCloseLiveRatingPanel}
        gameCharacters={gameCharacters}
        onSetPlayedCharacter={handleSetPlayedCharacter}
        filterTeam={liveRatingPanel.filterTeam}
      />
    )}
    {/* Trial ended redirect countdown overlay */}
    {redirectCountdown !== null && (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/85 backdrop-blur-md">
        <div className="text-center px-8">
          <div className="w-16 h-16 rounded-full bg-green-500/20 border-2 border-green-500/50 flex items-center justify-center mx-auto mb-5">
            <svg className="w-8 h-8 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-white mb-1">Trial Complete</h2>
          <p className="text-slate-400 text-sm mb-8">The trial organiser has ended the session.</p>
          <div className="text-7xl font-bold text-green-400 tabular-nums leading-none mb-3">
            {redirectCountdown}
          </div>
          <p className="text-slate-500 text-xs tracking-wide uppercase">Redirecting to committee</p>
        </div>
      </div>
    )}
    </div>
  );
};

export default TrialsPage;
