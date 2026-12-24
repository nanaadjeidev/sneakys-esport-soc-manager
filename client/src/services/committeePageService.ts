import { parseResponse } from './api';
import type { PageConfig, PageConfigPayload, PageSection } from '../types/universityProfile';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface AchievementPayload {
  competition: string;
  game_id: number | null;
  season: string | null;
  placement: string;
  team_name: string | null;
  team_id: number | null;
  link_url: string | null;
  display_order: number;
  is_visible: boolean;
}

export interface PageEvent {
  event_id: number;
  uni_id: number;
  title: string;
  description: string | null;
  event_date: string;
  end_date: string | null;
  location: string | null;
  game_id: number | null;
  event_type: 'event' | 'tournament' | 'social' | 'tryout';
  link_url: string | null;
  is_visible: boolean;
  created_by: number | null;
  created_at: string;
  updated_at: string;
  discord_event_id: string | null;
  discord_event_sync: boolean;
}

export interface PageEventPayload {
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

export interface PageArticle {
  article_id: number;
  uni_id: number;
  title: string;
  slug: string;
  content: string;
  author_id: number;
  is_published: boolean;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  author_name?: string;
  cover_image_url?: string | null;
}

export interface PageArticlePayload {
  title: string;
  content: string;
  is_published?: boolean;
  cover_image_url?: string | null;
}

// ─── Page Config ─────────────────────────────────────────────────────────────

export async function getPageConfig(uniId: number): Promise<{ config: PageConfig | null }> {
  const res = await fetch(`/api/committee/${uniId}/page/config`, { credentials: 'include' });
  return parseResponse<{ config: PageConfig | null }>(res);
}

export async function updatePageConfig(uniId: number, payload: PageConfigPayload): Promise<{ success: boolean }> {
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

export async function getPageAchievements(uniId: number): Promise<{ achievements: any[] }> {
  const res = await fetch(`/api/committee/${uniId}/page/achievements`, { credentials: 'include' });
  return parseResponse<{ achievements: any[] }>(res);
}

export async function createPageAchievement(uniId: number, payload: AchievementPayload): Promise<{ achievement: any }> {
  const res = await fetch(`/api/committee/${uniId}/page/achievements`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ achievement: any }>(res);
}

export async function updatePageAchievement(uniId: number, id: number, payload: AchievementPayload): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/page/achievements/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deletePageAchievement(uniId: number, id: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/page/achievements/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export interface NsePreviewAchievement {
  placement: string;
  competition: string;
  game_name: string | null;
  game_id: number | null;
  season: string | null;
  link_url: string;
}

export async function bulkDeleteAchievements(uniId: number, ids: number[]): Promise<{ deleted: number }> {
  const res = await fetch(`/api/committee/${uniId}/page/achievements/bulk-delete`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
  return parseResponse<{ deleted: number }>(res);
}

export async function bulkCreateAchievements(uniId: number, achievements: AchievementPayload[]): Promise<{ achievements: any[]; count: number; skipped?: number }> {
  const res = await fetch(`/api/committee/${uniId}/page/achievements/bulk`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ achievements }),
  });
  return parseResponse<{ achievements: any[]; count: number }>(res);
}

export async function previewNseAchievements(uniId: number, nse_url: string): Promise<{ achievements: NsePreviewAchievement[]; count: number }> {
  const res = await fetch(`/api/committee/${uniId}/page/achievements/import-nse`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nse_url }),
  });
  return parseResponse<{ achievements: NsePreviewAchievement[]; count: number }>(res);
}

// ─── Events ──────────────────────────────────────────────────────────────────

export async function getPageEvents(uniId: number): Promise<{ events: PageEvent[]; trial_events?: any[] }> {
  const res = await fetch(`/api/committee/${uniId}/page/events`, { credentials: 'include' });
  return parseResponse<{ events: PageEvent[]; trial_events?: any[] }>(res);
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

export async function updatePageEvent(uniId: number, id: number, payload: PageEventPayload): Promise<{ event?: PageEvent; success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/page/events/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ event?: PageEvent; success: boolean }>(res);
}

export async function deletePageEvent(uniId: number, id: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/page/events/${id}`, {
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

export async function getPageArticle(uniId: number, id: number): Promise<{ article: PageArticle }> {
  const res = await fetch(`/api/committee/${uniId}/page/articles/${id}`, { credentials: 'include' });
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

export async function updatePageArticle(uniId: number, id: number, payload: PageArticlePayload): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/page/articles/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function publishPageArticle(uniId: number, id: number, isPublished: boolean): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/page/articles/${id}/publish`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ is_published: isPublished }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deletePageArticle(uniId: number, id: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/page/articles/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

// ─── Images ──────────────────────────────────────────────────────────────────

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
