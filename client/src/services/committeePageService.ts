import { parseResponse } from './api';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface PageConfig {
  primary_color: string | null;
  secondary_color: string | null;
  theme: string | null;
  hero_focal_x: number;
  hero_focal_y: number;
  banner_image_url: string | null;
  hero_image_url: string | null;
  description: string | null;
}

export interface PageSection {
  section_id: number;
  section_type: string;
  title: string | null;
  config: Record<string, unknown>;
  col_span: 'full' | 'half' | 'sidebar';
  sidebar_side: 'left' | 'right' | null;
  display_order: number;
  is_visible: boolean;
  is_internal: boolean;
}

export interface Achievement {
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

export interface AchievementPayload {
  competition: string;
  placement: string;
  season?: string | null;
  team_name?: string | null;
  link_url?: string | null;
  game_id?: number | null;
  team_id?: number | null;
}

export interface PageEvent {
  event_id: number;
  title: string;
  description: string | null;
  start_date: string;
  end_date: string | null;
  location: string | null;
  event_type: string;
  banner_url: string | null;
  discord_event_id: string | null;
  is_visible: boolean;
}

export interface PageEventPayload {
  title: string;
  description?: string | null;
  start_date: string;
  end_date?: string | null;
  location?: string | null;
  event_type?: string;
}

export interface PageArticle {
  article_id: number;
  title: string;
  slug: string;
  summary: string | null;
  content: string | null;
  banner_url: string | null;
  is_published: boolean;
  published_at: string | null;
  author_user_id: number;
  author_username: string;
  created_at: string;
  updated_at: string;
}

export interface PageArticlePayload {
  title: string;
  summary?: string | null;
  content?: string | null;
}

// ─── Page Config ─────────────────────────────────────────────────────────────

export async function getPageConfig(uniId: number): Promise<PageConfig> {
  const res = await fetch(`/api/committee/${uniId}/page/config`, { credentials: 'include' });
  return parseResponse<PageConfig>(res);
}

export async function updatePageConfig(uniId: number, payload: Partial<PageConfig>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/page/config`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

// ─── Page Sections ───────────────────────────────────────────────────────────

export async function getPageSections(uniId: number): Promise<{ sections: PageSection[] }> {
  const res = await fetch(`/api/committee/${uniId}/page/sections`, { credentials: 'include' });
  return parseResponse<{ sections: PageSection[] }>(res);
}

export async function updatePageSections(uniId: number, sections: Partial<PageSection>[]): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/page/sections`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sections }),
  });
  return parseResponse<{ success: boolean }>(res);
}

// ─── Achievements ────────────────────────────────────────────────────────────

export async function getAchievements(uniId: number): Promise<{ achievements: Achievement[] }> {
  const res = await fetch(`/api/committee/${uniId}/page/achievements`, { credentials: 'include' });
  return parseResponse<{ achievements: Achievement[] }>(res);
}

export async function createAchievement(uniId: number, payload: AchievementPayload): Promise<{ achievement: Achievement }> {
  const res = await fetch(`/api/committee/${uniId}/page/achievements`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ achievement: Achievement }>(res);
}

export async function updateAchievement(uniId: number, achievementId: number, payload: AchievementPayload): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/page/achievements/${achievementId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deleteAchievement(uniId: number, achievementId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/page/achievements/${achievementId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

// ─── Events ──────────────────────────────────────────────────────────────────

export async function getPageEvents(uniId: number): Promise<{ events: PageEvent[] }> {
  const res = await fetch(`/api/committee/${uniId}/page/events`, { credentials: 'include' });
  return parseResponse<{ events: PageEvent[] }>(res);
}

export async function createPageEvent(uniId: number, payload: PageEventPayload): Promise<{ event: PageEvent }> {
  const res = await fetch(`/api/committee/${uniId}/page/events`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ event: PageEvent }>(res);
}

export async function updatePageEvent(uniId: number, eventId: number, payload: PageEventPayload): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/page/events/${eventId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deletePageEvent(uniId: number, eventId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/page/events/${eventId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

// ─── Articles ────────────────────────────────────────────────────────────────

export async function getPageArticles(uniId: number): Promise<{ articles: PageArticle[] }> {
  const res = await fetch(`/api/committee/${uniId}/page/articles`, { credentials: 'include' });
  return parseResponse<{ articles: PageArticle[] }>(res);
}

export async function getPageArticle(uniId: number, articleId: number): Promise<{ article: PageArticle }> {
  const res = await fetch(`/api/committee/${uniId}/page/articles/${articleId}`, { credentials: 'include' });
  return parseResponse<{ article: PageArticle }>(res);
}

export async function createPageArticle(uniId: number, payload: PageArticlePayload): Promise<{ article: PageArticle }> {
  const res = await fetch(`/api/committee/${uniId}/page/articles`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ article: PageArticle }>(res);
}

export async function updatePageArticle(uniId: number, articleId: number, payload: PageArticlePayload): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/page/articles/${articleId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function publishPageArticle(uniId: number, articleId: number, publish: boolean): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/page/articles/${articleId}/publish`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ publish }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deletePageArticle(uniId: number, articleId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/page/articles/${articleId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

// ─── Image Upload ────────────────────────────────────────────────────────────

export async function uploadPageImage(uniId: number, file: File, imageType: string): Promise<{ url: string }> {
  const form = new FormData();
  form.append('image', file);
  form.append('type', imageType);
  const res = await fetch(`/api/committee/${uniId}/page/upload-image`, {
    method: 'POST',
    credentials: 'include',
    body: form,
  });
  return parseResponse<{ url: string }>(res);
}
