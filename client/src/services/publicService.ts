import { parseResponse } from './api';

export interface UniversityProfile {
  uni_id: number;
  uni_name: string;
  society_name: string | null;
  logo_url: string | null;
  url_slug: string | null;
  banner_image_url: string | null;
  hero_image_url: string | null;
  description: string | null;
  is_premium: boolean;
  page_config: UniversityPageConfig | null;
  sections: UniversitySection[];
}

export interface UniversityPageConfig {
  primary_color: string | null;
  secondary_color: string | null;
  theme: string | null;
  hero_focal_x: number;
  hero_focal_y: number;
}

export interface UniversitySection {
  section_id: number;
  section_type: string;
  title: string | null;
  config: Record<string, unknown>;
  col_span: 'full' | 'half' | 'sidebar';
  sidebar_side: 'left' | 'right' | null;
  display_order: number;
  is_visible: boolean;
}

export interface PublicTeam {
  team_id: number;
  team_name: string;
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  logo_url: string | null;
  is_active: boolean;
  category_id: number | null;
  category_name: string | null;
  category_rank: number | null;
  player_count: number;
  exhibition_wins: number;
  exhibition_losses: number;
  exhibition_draws: number;
}

export interface PublicEvent {
  event_id: number;
  title: string;
  description: string | null;
  start_date: string;
  end_date: string | null;
  location: string | null;
  event_type: string;
  banner_url: string | null;
  discord_event_id: string | null;
  rsvp_count: number;
  user_rsvp: boolean | null;
}

export interface PublicArticle {
  article_id: number;
  title: string;
  slug: string;
  summary: string | null;
  content: string | null;
  banner_url: string | null;
  published_at: string | null;
  author_username: string | null;
}

export interface PublicAchievement {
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

export interface CommitteeMember {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role_id: number;
  role_name: string;
  role_order: number;
  custom_description?: string | null;
}

export interface DiscordAnnouncement {
  message_id: string;
  content: string;
  author_name: string;
  author_avatar: string | null;
  posted_at: string;
}

export interface PlatformStats {
  total_users: number;
  total_universities: number;
  total_teams: number;
  total_trials_run: number;
  total_matches_played: number;
}

export interface Game {
  game_id: number;
  game_name: string;
  game_image_url: string | null;
}

export interface InternalSection {
  section_id: number;
  section_type: string;
  title: string | null;
  config: Record<string, unknown>;
  col_span: 'full' | 'half' | 'sidebar';
  sidebar_side: 'left' | 'right' | null;
  display_order: number;
}

export async function getUniversityProfile(slug: string): Promise<UniversityProfile | null> {
  const res = await fetch(`/api/university/${slug}`);
  return parseResponse<UniversityProfile>(res);
}

export async function getUniversityTeams(slug: string): Promise<{ teams: PublicTeam[] } | null> {
  const res = await fetch(`/api/university/${slug}/teams`);
  return parseResponse<{ teams: PublicTeam[] }>(res);
}

export async function getUniversityEvents(slug: string): Promise<{ events: PublicEvent[] } | null> {
  const res = await fetch(`/api/university/${slug}/events`);
  return parseResponse<{ events: PublicEvent[] }>(res);
}

export async function getUniversityArticles(slug: string): Promise<{ articles: PublicArticle[] } | null> {
  const res = await fetch(`/api/university/${slug}/articles`);
  return parseResponse<{ articles: PublicArticle[] }>(res);
}

export async function getUniversityArticle(slug: string, articleSlug: string): Promise<{ article: PublicArticle } | null> {
  const res = await fetch(`/api/university/${slug}/articles/${articleSlug}`);
  return parseResponse<{ article: PublicArticle }>(res);
}

export async function getUniversityAchievements(slug: string): Promise<{ achievements: PublicAchievement[] } | null> {
  const res = await fetch(`/api/university/${slug}/achievements`);
  return parseResponse<{ achievements: PublicAchievement[] }>(res);
}

export async function getUniversityMembers(slug: string): Promise<{ members: unknown[] } | null> {
  const res = await fetch(`/api/university/${slug}/members`);
  return parseResponse<{ members: unknown[] }>(res);
}

export async function getUniversityMembersAuth(slug: string): Promise<{ members: unknown[] } | null> {
  const res = await fetch(`/api/university/${slug}/members`, { credentials: 'include' });
  return parseResponse<{ members: unknown[] }>(res);
}

export async function getUniversityInternalSections(slug: string): Promise<{ sections: InternalSection[] } | null> {
  const res = await fetch(`/api/university/${slug}/internal-sections`, { credentials: 'include' });
  return parseResponse<{ sections: InternalSection[] }>(res);
}

export interface CommitteeYearPublic {
  year_id: number;
  year_label: string;
  ended_at?: string | null;
  members?: CommitteeMember[];
}

export interface UniversityCommitteeResponse {
  current_year: CommitteeYearPublic | null;
  committee: CommitteeMember[];
  past_years: CommitteeYearPublic[];
}

export async function getUniversityCommittee(slug: string): Promise<UniversityCommitteeResponse | null> {
  const res = await fetch(`/api/university/${slug}/committee`);
  return parseResponse<UniversityCommitteeResponse>(res);
}

export async function getUniversityAnnouncements(slug: string): Promise<{ channels: unknown[] } | null> {
  const res = await fetch(`/api/university/${slug}/announcements`);
  return parseResponse<{ channels: unknown[] }>(res);
}

export async function rsvpEvent(slug: string, eventId: number, status: 'going' | 'tentative' | null): Promise<{ success: boolean }> {
  if (status === null) {
    // DELETE = un-RSVP
    const res = await fetch(`/api/university/${slug}/events/${eventId}/rsvp`, {
      method: 'DELETE',
      credentials: 'include',
    });
    return parseResponse<{ success: boolean }>(res);
  }
  const res = await fetch(`/api/university/${slug}/events/${eventId}/rsvp`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export interface WelfareConcernPayload {
  subject: string;
  description: string;
  category?: string;
  urgency?: string;
  subject_username?: string;
  is_anonymous?: boolean;
}

export async function submitWelfareConcern(slug: string, payload: WelfareConcernPayload): Promise<{ success: boolean; ticket_ref?: string }> {
  const res = await fetch(`/api/university/${slug}/report-player`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean; ticket_ref?: string }>(res);
}

export async function reportMatchResult(matchResult: Record<string, unknown>): Promise<{ success: boolean; message?: string }> {
  const res = await fetch('/api/report-match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(matchResult),
  });
  return parseResponse<{ success: boolean; message?: string }>(res);
}

export async function reportPlayer(slug: string, reportedUserId: number, reason: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/university/${slug}/report-player`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reported_user_id: reportedUserId, reason }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function reportUniversity(slug: string, reason: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/university/${slug}/report`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getPlatformStats(): Promise<PlatformStats> {
  const res = await fetch('/api/stats');
  return parseResponse<PlatformStats>(res);
}

export async function getGames(): Promise<{ games: Game[] }> {
  const res = await fetch('/api/games');
  return parseResponse<{ games: Game[] }>(res);
}

export async function getGameCharacters(gameId: number): Promise<{ characters: { character_id: number; character_name: string; icon_url: string | null }[] }> {
  const res = await fetch(`/api/games/${gameId}/characters`);
  return parseResponse<{ characters: { character_id: number; character_name: string; icon_url: string | null }[] }>(res);
}

export interface UniversityListItem {
  uni_id: number;
  uni_name: string;
  society_name: string | null;
  email_domain: string;
  logo_url: string | null;
  url_slug: string | null;
  team_count: string;
  member_count: string;
  is_premium: boolean;
}

export async function getUniversities(): Promise<{ universities: UniversityListItem[] }> {
  const res = await fetch('/api/universities');
  return parseResponse<{ universities: UniversityListItem[] }>(res);
}
