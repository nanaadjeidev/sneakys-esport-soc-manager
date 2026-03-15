import { parseResponse } from './api';

export interface UserProfile {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  social_links: Record<string, string>;
  real_name: string | null;
  graduation_year: number | null;
  course: string | null;
  banner_color: string | null;
  preferred_playstyle: string | null;
  pronouns: string | null;
  is_alumni: boolean;
  created_at: string;
  is_premium: boolean;
  premium_since: string | null;
  banner_image_url: string | null;
  banner_focal_x: number;
  banner_focal_y: number;
  profile_bg_url: string | null;
  profile_bg_focal_x: number;
  profile_bg_focal_y: number;
  profile_bg_full_page: boolean;
  accent_color: string | null;
  spotlight_game_id: number | null;
  spotlight_game_name: string | null;
  spotlight_game_image_url: string | null;
  spotlight_headline: string | null;
  secondary_uni_id: number | null;
  active_uni_id: number | null;
  university: {
    uni_id: number;
    uni_name: string;
    society_name: string | null;
    logo_url: string | null;
    url_slug: string | null;
  } | null;
  secondary_university: {
    uni_id: number;
    uni_name: string;
    society_name: string | null;
    logo_url: string | null;
    url_slug: string | null;
  } | null;
}

export interface UserTeamEntry {
  team_id: number;
  team_name: string;
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  player_role: string | null;
  is_active: boolean;
  is_captain: boolean;
  team_rating: string | null;
}

export interface UserAchievementEntry {
  achievement_id: number;
  competition: string;
  placement: string;
  season: string | null;
  team_name: string | null;
  link_url: string | null;
  game_id: number | null;
  game_name: string | null;
  game_image_url: string | null;
  team_id: number | null;
}

export interface GameCharacter {
  character_id: number;
  character_name: string;
  icon_url: string | null;
}

export interface GameProfile {
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  rank: string | null;
  ign: string | null;
  role: string | null;
  characters: GameCharacter[];
}

export interface CommitteeRole {
  role_id: number;
  role_name: string;
  uni_name: string;
}

export interface ExhibitionResult {
  match_id: number;
  game_name: string;
  game_image_url: string | null;
  team_id: number;
  team_name: string;
  opponent_team_id: number;
  opponent_team_name: string;
  result: 'win' | 'loss' | 'draw';
  played_at: string;
}

export interface UserPublicProfileResponse {
  profile: UserProfile;
  teams: UserTeamEntry[];
  achievements: UserAchievementEntry[];
  game_profiles: GameProfile[];
  committee_roles: CommitteeRole[];
  exhibition_results: ExhibitionResult[];
}

export interface UserPrivateProfile {
  show_real_name: boolean;
}

export interface SpotlightPayload {
  game_id: number | null;
  spotlight_headline: string | null;
}

export interface FocalPayload {
  focal_x: number;
  focal_y: number;
}

export interface GameProfilePayload {
  game_id: number;
  rank: string | null;
  ign: string | null;
  role: string | null;
  character_ids: number[];
}

export async function getUserProfile(username: string): Promise<UserPublicProfileResponse | null> {
  const res = await fetch(`/api/users/${username}`);
  return parseResponse<UserPublicProfileResponse>(res);
}

export async function getMyPrivateProfile(): Promise<UserPrivateProfile | null> {
  const res = await fetch('/api/users/me/profile-private', { credentials: 'include' });
  return parseResponse<UserPrivateProfile>(res);
}

export async function getMe(): Promise<{ user: UserProfile } | null> {
  const res = await fetch('/api/users/me', { credentials: 'include' });
  return parseResponse<{ user: UserProfile }>(res);
}

export async function updateMyProfile(payload: Partial<UserProfile>): Promise<{ user: UserProfile }> {
  const res = await fetch('/api/users/me/profile', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ user: UserProfile }>(res);
}

export async function updateSpotlight(payload: SpotlightPayload): Promise<{ success: boolean }> {
  const res = await fetch('/api/users/me/spotlight', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function updateBannerFocal(payload: FocalPayload): Promise<{ success: boolean }> {
  const res = await fetch('/api/users/me/banner-focal', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function updateProfileBgFocal(payload: FocalPayload): Promise<{ success: boolean }> {
  const res = await fetch('/api/users/me/profile-bg-focal', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function updateAccentColor(accent_color: string | null): Promise<{ success: boolean }> {
  const res = await fetch('/api/users/me/accent-color', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accent_color }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function updateProfileBgFullPage(profile_bg_full_page: boolean): Promise<{ success: boolean }> {
  const res = await fetch('/api/users/me/profile-bg-full-page', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile_bg_full_page }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function upsertGameProfile(payload: GameProfilePayload): Promise<{ success: boolean }> {
  const res = await fetch('/api/users/me/game-profile', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deleteGameProfile(gameId: number): Promise<void> {
  const res = await fetch(`/api/users/me/game-profile/${gameId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}
