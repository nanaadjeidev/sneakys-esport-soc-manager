// Shared type definitions for the Trials system

export interface RoleSlot {
  role: string;
  count: number;
  displayName?: string;
}

export interface PlayerSlot {
  slotId: string;
  role: string;
  player: Player | null;
}

export interface Team {
  id: string;
  name: string;
  slots: PlayerSlot[];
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
}

export interface Match {
  id: number;
  name: string;
  teamA: Team;
  teamB: Team;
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
}

export type GameConfigs = {
  [key: string]: GameConfig;
};

export type PlayerNotes = {
  [playerId: number]: string;
};

export type CollapsedLobbies = {
  [lobbyId: number]: boolean;
};
