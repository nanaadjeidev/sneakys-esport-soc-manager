// Shared type definitions for the Trials system

export interface MetricDefinition {
  id: string;           // e.g. "metric_abc123"
  name: string;         // e.g. "Healing", "Comms", "Game Sense"
  roles: string[];      // Roles this metric applies to. Empty array = all roles
  weight: number;       // Importance weight 1-5 (default 1). Higher = more influence on final score
}

export interface MetricScores {
  // matchKey -> playerId -> metricId -> score (1-10)
  [matchKey: string]: {
    [playerId: number]: {
      [metricId: string]: number;
    };
  };
}

export interface RoleSlot {
  role: string;
  count: number;
  displayName?: string;
  /** 0 = anyone can fill this slot (Flex default), 100 = must be this exact role */
  strictness?: number;
}

export interface PlayedCharacter {
  id: number;
  name: string;
  icon: string;
}

export interface PlayerSlot {
  slotId: string;
  role: string;
  player: Player | null;
  playedCharacter?: PlayedCharacter | null;
}

export interface Team {
  id: string;
  name: string;
  slots: PlayerSlot[];
}

export interface PlayerMain {
  id: string;
  name: string;
  icon: string;
  icon_main?: string;
}

export interface PlayerRank {
  rank_id: number;
  rank_name: string;
  rank_tier?: string | null;
  icon_url?: string | null;
  display_name: string;
}

export interface RoleRating {
  mu: number;
  sigma: number;
  matchesInRole: number;
}

export interface Player {
  id: number;
  name: string;
  rank: string;
  roles: string[];
  availability: string;
  comfort?: number; // Deprecated - kept for backward compatibility
  roleComfort: { [role: string]: number }; // 1-10 per role
  trialRating: number | null;
  roleRatings?: { [role: string]: RoleRating } | null; // Per-role TrueSkill ratings
  mains?: PlayerMain[]; // Array of character/weapon objects - first is the primary main
  gameRank?: PlayerRank | null; // In-game rank with icon
  rankOrder?: number | null; // GameRank.rank_order for rank bias
  discordId?: string | null; // Discord user ID for voice presence
  initialRating?: number | null; // Committee-set pre-trial seed (1-10 scale)
  notPresent?: boolean; // Player is marked as not present — excluded from auto-assign/AI but stays in unassigned list
}

export type MatchStatus = 'pending' | 'in_progress' | 'completed';

export interface Match {
  id: number;
  name: string;
  teamA: Team;
  teamB: Team;
  status: MatchStatus;
  winner?: 'teamA' | 'teamB';
}

export interface Lobby {
  id: number;
  name: string;
  matches: Match[];
}

export interface GameConfig {
  name: string;
  teamSize: number;
  roleSlots?: RoleSlot[];
  showMains?: boolean; // Whether to show weapon/champion/agent mains for this game
}

export type GameConfigs = {
  [key: string]: GameConfig;
};

export type PlayerNotes = {
  [playerId: number]: string;
};

export type RoundNotes = {
  [round: number]: PlayerNotes;
};

export type CollapsedLobbies = {
  [lobbyId: number]: boolean;
};

// WebSocket types for real-time collaboration
export interface ConnectedUser {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
}

export interface LobbyLock {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  socketId: string;
}

export type LobbyLockMap = Record<number, LobbyLock>;

export interface TeamClaim {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  socketId: string;
}

// matchKey (e.g. "0_1" for lobbyIndex_matchIndex) -> { teamA?: TeamClaim, teamB?: TeamClaim }
export type MatchClaimMap = Record<string, { teamA?: TeamClaim; teamB?: TeamClaim }>;

// lobbyIndex -> TeamClaim — used in lobby mode where one operator claims a whole lobby
export type LobbyClaimMap = Record<number, TeamClaim>;

// socketId -> { displayName } — tracks which operators have the rate modal open
export interface RateModalUser {
  displayName: string;
}
export type RateModalMap = Record<string, RateModalUser>;

// Trial real-time chat
export type ChatMessageIcon = 'round' | 'rating' | 'finish' | 'join' | 'leave';

export interface ChatMessage {
  id: string;
  type: 'system' | 'chat';
  userId?: number;
  displayName: string;
  avatarUrl?: string | null;
  text: string;
  timestamp: string;
  icon?: ChatMessageIcon;
}

export interface PlayerRatingDelta {
  muDelta: number;     // change in trialRating (0-100 scale)
  sigmaDelta: number;  // change in average sigma
}

// Match history types for round transitions
export interface MatchHistoryPlayer {
  id: number;
  name: string;
  role: string;
  ratingBefore: number | null;
  ratingAfter?: number | null;
  roleRatingAfter?: { mu: number; sigma: number } | null;
  playedCharacter?: PlayedCharacter | null;
}

export interface FinalTeam {
  name: string;        // "A Team", "B Team", etc.
  players: Player[];
  avgRating: number;
}

export interface EditableFinalTeam extends FinalTeam {
  enabled: boolean;
  subs: number[];                      // Player IDs marked as sub (array for JSON compat)
  playerRoles: Record<number, string>; // Player ID → assigned role
}

export interface MatchHistoryEntry {
  round: number;
  lobbyId: number;
  lobbyName: string;
  matchId: number;
  /** Key matching metricScores format, e.g. "round1_lobby0_match0" */
  matchKey?: string;
  winner: 'teamA' | 'teamB';
  teamA: { players: MatchHistoryPlayer[] };
  teamB: { players: MatchHistoryPlayer[] };
  timestamp: string;
}

