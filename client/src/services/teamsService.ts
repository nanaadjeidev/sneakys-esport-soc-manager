import { parseResponse } from './api';

export interface TeamRosterPlayer {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  player_role: string | null;
  is_captain: boolean;
  is_active: boolean;
  joined_at: string;
}

export interface TeamExhibitionResult {
  match_id: number;
  opponent_team_id: number;
  opponent_team_name: string;
  result: 'win' | 'loss' | 'draw';
  played_at: string;
}

export interface TeamScrimResult {
  match_id: number;
  opponent_team_id: number;
  opponent_team_name: string;
  result: 'win' | 'loss' | 'draw' | null;
  status: string;
  played_at: string | null;
  created_at: string;
}

export interface TeamDetail {
  team_id: number;
  team_name: string;
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  uni_id: number;
  uni_name: string;
  society_name: string | null;
  url_slug: string | null;
  description: string | null;
  logo_url: string | null;
  category_id: number | null;
  category_name: string | null;
  category_rank: number | null;
  is_active: boolean;
  created_at: string;
  roster: TeamRosterPlayer[];
  exhibition_results: TeamExhibitionResult[];
  scrim_history: TeamScrimResult[];
  is_member: boolean;
}

export interface TeamHoverInfo {
  team_id: number;
  team_name: string;
  game_name: string;
  game_image_url: string | null;
  uni_name: string;
  logo_url: string | null;
  roster: Pick<TeamRosterPlayer, 'user_id' | 'username' | 'display_name' | 'avatar_url' | 'is_captain'>[];
}

export async function getTeam(teamId: number): Promise<TeamDetail | null> {
  const res = await fetch(`/api/teams/${teamId}`, { credentials: 'include' });
  return parseResponse<TeamDetail>(res);
}

export async function getTeamHover(teamId: number): Promise<TeamHoverInfo | null> {
  const res = await fetch(`/api/teams/${teamId}`);
  return parseResponse<TeamHoverInfo>(res);
}

export async function uploadTeamLogo(teamId: number, file: File): Promise<{ logo_url: string }> {
  const form = new FormData();
  form.append('logo', file);
  const res = await fetch(`/api/teams/${teamId}/logo`, {
    method: 'POST',
    credentials: 'include',
    body: form,
  });
  return parseResponse<{ logo_url: string }>(res);
}

export async function deleteTeamLogo(teamId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/teams/${teamId}/logo`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function updateTeamDescription(teamId: number, description: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/teams/${teamId}/description`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ description }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function reportTeam(teamId: number, reason: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/teams/${teamId}/report`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  return parseResponse<{ success: boolean }>(res);
}
