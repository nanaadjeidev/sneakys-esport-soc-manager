import { parseResponse } from './api';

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
  ign: string;
  rank_id: number | null;
  role_id: number | null;
  character_ids: number[];
  notes: string | null;
}

export interface TrialInitGame {
  game_id: number;
  game_name: string;
  game_image_url: string | null;
}

export async function getPublicTrialInfo(urlSlug: string, gameName: string): Promise<PublicTrialInfo | null> {
  const res = await fetch(`/api/trials/public/${urlSlug}/${gameName}`);
  return parseResponse<PublicTrialInfo>(res);
}

export async function submitTrialSignup(urlSlug: string, gameName: string, payload: TrialSignupPayload): Promise<{ success: boolean; message?: string }> {
  const res = await fetch(`/api/trials/public/${urlSlug}/${gameName}/signup`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean; message?: string }>(res);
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
