import { parseResponse } from './api';

export interface ScrimRequest {
  request_id: number;
  team_id: number;
  team_name: string;
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  uni_id: number;
  uni_name: string;
  logo_url: string | null;
  mode: 'open' | 'invite';
  invited_team_id: number | null;
  invited_team_name: string | null;
  notes: string | null;
  status: string;
  created_at: string;
  application_count?: number;
}

export interface ScrimBoardResponse {
  requests: ScrimRequest[];
}

export interface ScrimApplication {
  application_id: number;
  request_id: number;
  applicant_team_id: number;
  applicant_team_name: string;
  applicant_uni_name: string;
  message: string | null;
  status: string;
  created_at: string;
}

export interface ScrimMatch {
  match_id: number;
  team_a_id: number;
  team_a_name: string;
  team_b_id: number;
  team_b_name: string;
  game_name: string;
  scheduled_at: string | null;
  status: string;
  result_status: string | null;
  winner_team_id: number | null;
  is_draw: boolean;
  confirmed_at: string | null;
  created_at: string;
}

export interface MyMatchesResponse {
  matches: ScrimMatch[];
  captain_teams: { team_id: number; team_name: string; game_id: number }[];
  incoming_applications: ScrimApplication[];
  my_applications: ScrimApplication[];
}

export interface ScrimUniversity {
  uni_id: number;
  uni_name: string;
}

export interface ScrimTeam {
  team_id: number;
  team_name: string;
  uni_id: number;
}

export type BestOf = 1 | 3 | 5 | 7 | 9 | 11;
export type ConfirmMode = 'per_game' | 'at_end';

export interface PostScrimRequestPayload {
  team_id: number;
  match_type: 'scrim' | 'exhibition';
  message?: string | null;
  scheduled_at?: string | null;
  best_of?: BestOf | null;
  confirm_mode?: ConfirmMode;
  create_discord_channels?: boolean;
}

export interface PostScrimInvitePayload {
  my_team_id: number;
  opponent_team_id: number;
  match_type: 'scrim' | 'exhibition';
  scheduled_at?: string | null;
  notes?: string | null;
  best_of?: BestOf | null;
  confirm_mode?: ConfirmMode;
  create_discord_channels?: boolean;
}

export interface RecordResultPayload {
  winner_team_id: number | null;
  score?: string | null;
  notes?: string | null;
}

export interface MatchDetail {
  match_id: number;
  match_type: 'scrim' | 'exhibition';
  scheduled_at: string | null;
  status: string;
  notes: string | null;
  challenger_team_id: number;
  challenged_team_id: number;
  challenger_name: string;
  challenger_logo: string | null;
  challenger_captain_id: number;
  challenged_name: string;
  challenged_logo: string | null;
  challenged_captain_id: number;
  challenger_uni: string | null;
  challenged_uni: string | null;
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  best_of: BestOf | null;
  confirm_mode: ConfirmMode;
  create_discord_channels: boolean;
  discord_category_id: string | null;
  start_requested_at: string | null;
  start_request_expires_at: string | null;
  start_requested_by: number | null;
  winner_team_id: number | null;
  score: string | null;
  result_notes: string | null;
  result_status: string | null;
  result_recorded_by: number | null;
}

export interface ScrimGame {
  game_id: number;
  game_number: number;
  winner_team_id: number | null;
  status: 'pending' | 'confirmed' | 'disputed';
  submitted_at: string;
  confirmed_at: string | null;
  notes: string | null;
  submitted_by: number;
  confirmed_by: number | null;
}

export interface MatchDashboardResponse {
  match: MatchDetail;
  games: ScrimGame[];
  score: { challenger_wins: number; challenged_wins: number };
  wins_needed: number | null;
  match_complete: boolean;
}

export async function getScrimBoard(params: URLSearchParams): Promise<ScrimBoardResponse> {
  const res = await fetch(`/api/scrims/board?${params}`);
  return parseResponse<ScrimBoardResponse>(res);
}

export async function getMyMatches(): Promise<MyMatchesResponse> {
  const res = await fetch('/api/scrims/my-matches', { credentials: 'include' });
  return parseResponse<MyMatchesResponse>(res);
}

export async function applyToScrimBoard(requestId: number, teamId: number, message: string | null): Promise<{ success: boolean }> {
  const res = await fetch(`/api/scrims/board/${requestId}/apply`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ my_team_id: teamId, message }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deleteScrimRequest(requestId: number): Promise<void> {
  const res = await fetch(`/api/scrims/request/${requestId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function getScrimUniversities(gameId: number): Promise<{ universities: ScrimUniversity[] }> {
  const res = await fetch(`/api/scrims/universities?game_id=${gameId}`);
  return parseResponse<{ universities: ScrimUniversity[] }>(res);
}

export async function getScrimTeams(gameId: number, uniId: number): Promise<{ teams: ScrimTeam[] }> {
  const res = await fetch(`/api/scrims/teams?game_id=${gameId}&uni_id=${uniId}`);
  return parseResponse<{ teams: ScrimTeam[] }>(res);
}

export async function postScrimRequest(payload: PostScrimRequestPayload): Promise<{ success: boolean; request_id: number }> {
  const res = await fetch('/api/scrims/request', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean; request_id: number }>(res);
}

export async function postScrimInvite(payload: PostScrimInvitePayload): Promise<{ success: boolean; match_id: number }> {
  const res = await fetch('/api/scrims/invite', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean; match_id: number }>(res);
}

export async function respondToApplication(applicationId: number, action: 'accept' | 'decline'): Promise<{ success: boolean }> {
  const res = await fetch(`/api/scrims/application/${applicationId}/respond`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ response: action === 'accept' ? 'accepted' : 'declined' }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function recordMatchResult(matchId: number, payload: RecordResultPayload): Promise<{ success: boolean }> {
  const res = await fetch(`/api/scrims/match/${matchId}/result`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function respondToMatch(matchId: number, action: 'accept' | 'decline'): Promise<{ success: boolean }> {
  const res = await fetch(`/api/scrims/match/${matchId}/respond`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ response: action === 'accept' ? 'accepted' : 'declined' }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function cancelMatch(matchId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/scrims/match/${matchId}/cancel`, {
    method: 'PUT',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function confirmMatchResult(matchId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/scrims/match/${matchId}/confirm-result`, {
    method: 'PUT',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function disputeMatchResult(matchId: number, reason: string, notifyAdmins: boolean): Promise<{ success: boolean; support_url?: string }> {
  const res = await fetch(`/api/scrims/match/${matchId}/dispute-result`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: reason || null, notify_admins: notifyAdmins }),
  });
  return parseResponse<{ success: boolean; support_url?: string }>(res);
}

export async function getMatchDashboard(matchId: number): Promise<MatchDashboardResponse> {
  const res = await fetch(`/api/scrims/match/${matchId}`, { credentials: 'include' });
  return parseResponse<MatchDashboardResponse>(res);
}

export async function submitGameResult(
  matchId: number,
  payload: { winner_team_id: number | null; notes: string | null },
): Promise<{ game_id: number }> {
  const res = await fetch(`/api/scrims/match/${matchId}/game`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ game_id: number }>(res);
}

export async function confirmGame(matchId: number, gameId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/scrims/match/${matchId}/game/${gameId}/confirm`, {
    method: 'PUT',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function disputeGame(matchId: number, gameId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/scrims/match/${matchId}/game/${gameId}/dispute`, {
    method: 'PUT',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function adminGetMatches(): Promise<{ matches: unknown[] }> {
  const res = await fetch('/api/admin/scrims/matches', { credentials: 'include' });
  return parseResponse<{ matches: unknown[] }>(res);
}

export async function requestMatchStart(matchId: number): Promise<{ success: boolean; expires_at: string }> {
  const res = await fetch(`/api/scrims/match/${matchId}/request-start`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean; expires_at: string }>(res);
}

export async function confirmMatchStart(matchId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/scrims/match/${matchId}/confirm-start`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function cancelMatchStart(matchId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/scrims/match/${matchId}/cancel-start`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function adminOverrideMatch(
  matchId: number,
  payload: { winner_team_id: number | null; score: string | null; notes: string | null },
): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/scrims/matches/${matchId}/override`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}
