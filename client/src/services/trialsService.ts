import { parseResponse } from './api';

/** Thrown by getPublicTrialInfo/submitTrialSignup when the user is not authenticated */
export class TrialLoginRequiredError extends Error {
  constructor() {
    super('You must be logged in to sign up for trials');
    this.name = 'TrialLoginRequiredError';
  }
}

/** Thrown by submitTrialSignup when the user's email is not verified */
export class TrialEmailRequiredError extends Error {
  constructor() {
    super('You must verify your university email before signing up');
    this.name = 'TrialEmailRequiredError';
  }
}

export interface PublicTrialInfo {
  trial_session_id: number;
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  uni_id: number;
  uni_name: string;
  society_name: string | null;
  url_slug: string | null;
  status: string;
  custom_title: string | null;
  custom_description: string | null;
  roles: TrialRole[];
  character_role_mappings: Record<string, number[]> | null;
}

export interface TrialRole {
  role_id: number;
  role_name: string;
  description: string | null;
  max_players: number | null;
}

export interface GameCharacter {
  character_id: number;
  character_name: string;
  icon_url: string | null;
}

export interface GameRank {
  rank_id: number;
  rank_name: string;
  rank_image_url: string | null;
}

export interface TrialSignupPayload {
  ign?: string;
  rank_id?: number | null;
  role_id?: number | null;
  character_ids?: number[];
  notes?: string | null;
  custom_responses?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface TrialInitGame {
  game_id: number;
  game_name: string;
  game_image_url: string | null;
}

export async function getPublicTrialInfo(urlSlug: string, gameName: string): Promise<PublicTrialInfo | null> {
  const res = await fetch(`/api/trials/public/${urlSlug}/${gameName}`, { credentials: 'include' });
  if (res.status === 401) throw new TrialLoginRequiredError();
  return parseResponse<PublicTrialInfo>(res);
}

export async function submitTrialSignup(
  urlSlug: string,
  gameName: string,
  payload: TrialSignupPayload,
): Promise<{ success: boolean; on_waitlist?: boolean; message?: string }> {
  const res = await fetch(`/api/trials/public/${urlSlug}/${gameName}/signup`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (res.status === 401) throw new TrialLoginRequiredError();
  if (res.status === 403) {
    const data = await res.json().catch(() => ({}));
    if (data.code === 'email_required') throw new TrialEmailRequiredError();
  }
  return parseResponse<{ success: boolean; on_waitlist?: boolean; message?: string }>(res);
}

export async function getGameCharacters(gameId: number): Promise<{ characters: GameCharacter[] }> {
  const res = await fetch(`/api/trials/games/${gameId}/characters`);
  return parseResponse<{ characters: GameCharacter[] }>(res);
}

export async function getGameRanks(gameId: number): Promise<{ ranks: GameRank[] }> {
  const res = await fetch(`/api/trials/games/${gameId}/ranks`);
  return parseResponse<{ ranks: GameRank[] }>(res);
}

export async function getTrialInitGame(game: string): Promise<{ game: TrialInitGame } | null> {
  const res = await fetch(`/api/trials/init?game=${encodeURIComponent(game)}`);
  return parseResponse<{ game: TrialInitGame }>(res);
}
