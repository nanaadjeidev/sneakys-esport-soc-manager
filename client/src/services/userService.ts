import { parseResponse } from './api';

export interface UserProfile {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  social_links: Record<string, string>;
  real_name: string | null;
  show_real_name: boolean;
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
  rank_label: string | null;
  role_label: string | null;
  tracker_url: string | null;
  main_character_ids: number[];
  characters: GameCharacter[];
}

export interface CommitteeRole {
  role_id: number;
  role_name: string;
  role_order: number;
  uni_name?: string;
}

export interface ExhibitionResult {
  match_id: number;
  challenger_team_id: number;
  challenged_team_id: number;
  challenger_name: string;
  challenged_name: string;
  winner_team_id: number | null;
  score: string | null;
  game_name: string;
  game_image_url: string | null;
  scheduled_at: string | null;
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
  real_name: string | null;
}

export interface SpotlightPayload {
  game_id: number | null;
  spotlight_headline: string | null; // sent as 'headline' to API
}

export interface FocalPayload {
  focal_x: number;
  focal_y: number;
}

export interface GameProfilePayload {
  game_id: number;
  rank_label: string | null;
  role_label: string | null;
  main_character_ids: number[];
  tracker_url?: string | null;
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
    body: JSON.stringify({ game_id: payload.game_id, headline: payload.spotlight_headline }),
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
    body: JSON.stringify({ full_page: profile_bg_full_page }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function upsertGameProfile(payload: GameProfilePayload): Promise<{ success: boolean }> {
  const res = await fetch('/api/users/me/game-profile', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      game_id: payload.game_id,
      rank_label: payload.rank_label,
      role_label: payload.role_label,
      main_character_ids: payload.main_character_ids,
      tracker_url: payload.tracker_url ?? null,
    }),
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

export async function uploadBannerImage(file: File): Promise<{ banner_image_url: string }> {
  const fd = new FormData();
  fd.append('image', file);
  const res = await fetch('/api/users/me/banner-image', {
    method: 'POST',
    credentials: 'include',
    body: fd,
  });
  return parseResponse<{ banner_image_url: string }>(res);
}

export async function removeBannerImage(): Promise<{ success: boolean }> {
  const res = await fetch('/api/users/me/banner-image', {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function uploadProfileBg(file: File): Promise<{ profile_bg_url: string }> {
  const fd = new FormData();
  fd.append('image', file);
  const res = await fetch('/api/users/me/profile-bg', {
    method: 'POST',
    credentials: 'include',
    body: fd,
  });
  return parseResponse<{ profile_bg_url: string }>(res);
}

export async function removeProfileBg(): Promise<{ success: boolean }> {
  const res = await fetch('/api/users/me/profile-bg', {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getDashboard(): Promise<Record<string, unknown>> {
  const res = await fetch('/api/dashboard', { credentials: 'include' });
  return parseResponse<Record<string, unknown>>(res);
}
