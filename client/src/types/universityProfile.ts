// ============================================================================
// University Public Profile Types
// ============================================================================

export type SectionType =
  | 'hero'
  | 'teams_grid'
  | 'achievement_list'
  | 'events_feed'
  | 'rich_text'
  | 'custom_image'
  | 'discord_widget'
  | 'discord_announcements'
  | 'committee_grid'
  | 'countdown'
  | 'faq'
  | 'alumni'
  | 'games_showcase'
  | 'gallery'
  | 'video_embed'
  | 'twitch_live'
  | 'social_wall'
  | 'custom_html'
  | 'trophy_cabinet'
  | 'match_results'
  | 'youtube_live';

export interface PublicCommitteeMember {
  role_id: number;
  role_name: string;
  role_order: number;
  user_id: number;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  custom_description?: string | null;
}

export interface CommitteeYear {
  year_id: number;
  year_label: string;
  is_current?: boolean;
  started_at?: string;
  ended_at?: string | null;
  members?: PublicCommitteeMember[];
}

export interface PublicCommitteeResponse {
  current_year: CommitteeYear | null;
  committee: PublicCommitteeMember[];
  past_years: CommitteeYear[];
}

export interface SocialLinks {
  discord?: string;
  twitter?: string;
  instagram?: string;
  twitch?: string;
  youtube?: string;
  website?: string;
}

export interface TeamsVisibility {
  hidden_team_ids?: number[];
  anonymous_team_ids?: number[];
  hidden_member_ids?: Record<string, number[]>; // team_id (string) → user_ids to hide
}

export interface ContactInfo {
  email?: string | null;
  discord_invite?: string | null;
  discord_username?: string | null;
  website?: string | null;
  other?: string | null;
}

export interface PageConfig {
  uni_id: number;
  hero_title: string | null;
  hero_subtitle: string | null;
  hero_image_url: string | null;
  hero_focal_x?: number | null;
  hero_focal_y?: number | null;
  about_text: string | null;
  accent_color: string | null;
  bg_color?: string | null;
  card_color?: string | null;
  text_color?: string | null;
  discord_widget_url?: string | null;
  left_sidebar_width?: number | null;
  right_sidebar_width?: number | null;
  social_links: SocialLinks;
  teams_visibility: TeamsVisibility;
  show_public_member_list?: boolean | null;
  hide_members_only_from_alumni?: boolean | null;
  title_style?: string | null;
  subtitle_style?: string | null;
  contact_info?: ContactInfo | null;
  committee_tab_layout?: string | null;
  updated_at: string;
}

export interface PageSection {
  section_id: number | string; // string for temp client-side IDs
  uni_id: number;
  section_type: SectionType;
  position: number;
  is_visible: boolean;
  config: Record<string, unknown>;
  created_at?: string;
  // col_span and audience are stored inside config JSONB
}

export interface UniversityProfile {
  uni_id: number;
  uni_name: string;
  society_name: string | null;
  email_domain: string;
  logo_url: string | null;
  url_slug: string | null;
  is_premium?: boolean;
  config: PageConfig | null;
  sections: PageSection[];
}

export interface PublicTeamMember {
  user_id: number;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  player_role: string | null;
  is_captain: boolean;
}

export interface PublicTeam {
  team_id: number;
  team_name: string;
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  logo_url: string | null;
  is_active: boolean;
  team_type: 'student' | 'alumni';
  team_rating: string | null;
  captain_name: string | null; // null when anonymous
  captain_username: string | null;
  captain_avatar: string | null;
  member_count: number;
  members: PublicTeamMember[];
  nse_link?: string | null;
  nuel_link?: string | null;
  category_id?: number | null;
  category_name?: string | null;
  category_rank?: number | null;
}

export interface PublicEvent {
  event_id: number;
  uni_id: number;
  title: string;
  description: string | null;
  event_date: string;
  end_date: string | null;
  location: string | null;
  game_id: number | null;
  game_name: string | null;
  game_image_url: string | null;
  banner_image_url: string | null;
  event_type: 'event' | 'tournament' | 'social' | 'tryout' | 'trial';
  link_url: string | null;
  is_members_only?: boolean;
  is_trial?: boolean;
  game_slug?: string | null; // for trial links
}

export interface PublicAchievement {
  achievement_id: number;
  uni_id: number;
  competition: string;
  game_id: number | null;
  game_name: string | null;
  game_image_url?: string | null;
  season: string | null;
  placement: string;
  team_name: string | null;
  team_id: number | null;
  link_url: string | null;
  display_order: number;
  is_visible?: boolean;
}

export interface ArticleSummary {
  article_id: number;
  uni_id: number;
  title: string;
  slug: string;
  cover_image_url: string | null;
  author_id: number | null;
  author_name: string | null;
  is_published: boolean;
  published_at: string | null;
  created_at: string;
}

export interface ArticleFull extends ArticleSummary {
  content: string | null;
}

// ============================================================================
// Committee Payload Types
// ============================================================================

export interface PageConfigPayload {
  hero_title?: string | null;
  hero_subtitle?: string | null;
  hero_image_url?: string | null;
  hero_focal_x?: number | null;
  hero_focal_y?: number | null;
  about_text?: string | null;
  accent_color?: string | null;
  bg_color?: string | null;
  card_color?: string | null;
  text_color?: string | null;
  discord_widget_url?: string | null;
  left_sidebar_width?: number | null;
  right_sidebar_width?: number | null;
  social_links?: SocialLinks;
  teams_visibility?: TeamsVisibility;
  title_style?: string | null;
  subtitle_style?: string | null;
  committee_tab_layout?: string | null;
}

export interface SectionPayload {
  section_id?: number | string;
  section_type: SectionType;
  position: number;
  is_visible: boolean;
  config: Record<string, unknown>;
}

export interface AchievementPayload {
  competition: string;
  game_id?: number | null;
  season?: string | null;
  placement: string;
  team_name?: string | null;
  team_id?: number | null;
  link_url?: string | null;
  display_order?: number;
  is_visible?: boolean;
}

export interface EventPayload {
  title: string;
  description?: string | null;
  event_date: string;
  end_date?: string | null;
  location?: string | null;
  game_id?: number | null;
  event_type: 'event' | 'tournament' | 'social' | 'tryout';
  link_url?: string | null;
  is_visible?: boolean;
  create_discord_event?: boolean;
  discord_event_sync?: boolean;
}

export interface ArticlePayload {
  title: string;
  content?: string | null;
  cover_image_url?: string | null;
  is_published?: boolean;
}
