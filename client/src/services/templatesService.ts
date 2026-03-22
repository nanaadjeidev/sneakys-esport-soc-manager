import { parseResponse } from './api';

export interface Template {
  template_id: number;
  name: string;
  description: string | null;
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  created_by: number | null;
  creator_username: string | null;
  is_official: boolean;
  is_flagged: boolean;
  favourite_count: number;
  is_favourite: boolean;
  created_at: string;
  updated_at: string;
  roles: TemplateRole[];
  metrics: TemplateMetric[];
}

export interface TemplateRole {
  role_id: number;
  role_name: string;
  description: string | null;
  max_players: number | null;
  display_order: number;
}

export interface TemplateMetric {
  metric_id: number;
  metric_name: string;
  description: string | null;
  metric_type: string;
  min_value: number | null;
  max_value: number | null;
  display_order: number;
}

export interface TemplateGame {
  game_id: number;
  game_name: string;
  game_image_url: string | null;
}

export interface TemplatesPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface TemplatesResponse {
  templates: Template[];
  total: number;
  pagination: TemplatesPagination;
}

export interface CreateTemplatePayload {
  name: string;
  description: string | null;
  game_id: number;
  roles: Omit<TemplateRole, 'role_id'>[];
  metrics: Omit<TemplateMetric, 'metric_id'>[];
}

export interface ImportTemplatePayload {
  template_id: number;
}

export async function getTemplates(params: URLSearchParams): Promise<TemplatesResponse> {
  const res = await fetch(`/api/templates?${params}`, { credentials: 'include' });
  return parseResponse<TemplatesResponse>(res);
}

export async function getOfficialTemplates(params: URLSearchParams): Promise<TemplatesResponse> {
  const res = await fetch(`/api/templates/official?${params}`, { credentials: 'include' });
  return parseResponse<TemplatesResponse>(res);
}

export async function getTemplateGames(): Promise<{ games: TemplateGame[] }> {
  const res = await fetch('/api/templates/games', { credentials: 'include' });
  return parseResponse<{ games: TemplateGame[] }>(res);
}

export async function getTemplate(templateId: number): Promise<Template | null> {
  const res = await fetch(`/api/templates/${templateId}`, { credentials: 'include' });
  return parseResponse<Template>(res);
}

export async function createTemplate(payload: CreateTemplatePayload): Promise<{ template: Template }> {
  const res = await fetch('/api/templates', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ template: Template }>(res);
}

export async function updateTemplate(templateId: number, payload: Partial<CreateTemplatePayload>): Promise<{ template: Template }> {
  const res = await fetch(`/api/templates/${templateId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ template: Template }>(res);
}

export async function deleteTemplate(templateId: number): Promise<void> {
  const res = await fetch(`/api/templates/${templateId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function toggleTemplateFavourite(templateId: number): Promise<{ is_favourite: boolean }> {
  const res = await fetch(`/api/templates/${templateId}/favourite`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ is_favourite: boolean }>(res);
}

export async function exportTemplate(templateId: number): Promise<Blob> {
  const res = await fetch(`/api/templates/${templateId}/export`, { credentials: 'include' });
  if (!res.ok) throw new Error('Export failed');
  return res.blob();
}

export async function importTemplate(payload: ImportTemplatePayload): Promise<{ template: Template }> {
  const res = await fetch('/api/templates/import', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ template: Template }>(res);
}

export async function importTemplateData(templateData: unknown): Promise<{ message?: string; template?: Template }> {
  const res = await fetch('/api/templates/import', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ template_data: templateData }),
  });
  return parseResponse<{ message?: string; template?: Template }>(res);
}

export interface RawCreateTemplatePayload {
  template_name: string;
  template_description?: string;
  game_id: number;
  custom_role_config?: Record<string, unknown>;
  custom_fields?: unknown[];
  character_role_mappings?: Record<string, number[]>;
}

export async function createTemplateRaw(payload: RawCreateTemplatePayload): Promise<{ template: Template }> {
  const res = await fetch('/api/templates', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ template: Template }>(res);
}

export async function reportTemplate(templateId: number, reason: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/templates/${templateId}/report`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export interface CustomField {
  field_id: string;
  label: string;
  type: string;
  required: boolean;
  options?: string[];
  showOnCard?: boolean;
  isPrimaryRank?: boolean;
  cardOrder?: number;
  isCore?: boolean;
}

export interface TemplateSettings {
  version: number;
  [key: string]: unknown;
}

export interface TemplatePayload {
  template_name: string;
  game_id: number;
  game_name?: string;
  template_description?: string;
  custom_fields?: CustomField[];
  custom_role_config?: Record<string, { count: number; displayName?: string; strictness?: number; description?: string }>;
  character_role_mappings?: Record<string, number[]>;
  settings?: TemplateSettings;
  is_featured?: boolean;
}
