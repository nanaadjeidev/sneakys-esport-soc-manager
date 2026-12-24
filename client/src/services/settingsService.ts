import { parseResponse } from './api';

export interface UserSettings {
  user_id: number;
  username: string;
  display_name: string;
  email: string | null;
  university_email: string | null;
  personal_email: string | null;
  uni_id: number | null;
  uni_name: string | null;
  secondary_uni_id: number | null;
  secondary_uni_name: string | null;
  active_uni_id: number | null;
  pronouns: string | null;
  show_real_name: boolean;
  real_name: string | null;
  notification_preferences: Record<string, boolean>;
}

export async function getSettings(): Promise<UserSettings | null> {
  const res = await fetch('/api/settings', { credentials: 'include' });
  return parseResponse<UserSettings>(res);
}

export async function updatePersonalEmail(personal_email: string): Promise<{ message: string }> {
  const res = await fetch('/api/settings/personal-email', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ personal_email }),
  });
  return parseResponse<{ message: string }>(res);
}

export async function updatePrivacy(payload: { show_real_name?: boolean; pronouns?: string | null }): Promise<{ message: string }> {
  const res = await fetch('/api/settings/privacy', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ message: string }>(res);
}

export async function updateActiveUniversity(active_uni_id: number): Promise<{ message: string }> {
  const res = await fetch('/api/settings/active-university', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ active_uni_id }),
  });
  return parseResponse<{ message: string }>(res);
}

export async function updateHideFromMemberList(hide_from_member_list: boolean): Promise<{ message: string }> {
  const res = await fetch('/api/settings/privacy', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hide_from_member_list }),
  });
  return parseResponse<{ message: string }>(res);
}

export async function updateEmailNotificationPreferences(notification_preferences: Record<string, boolean>): Promise<{ message: string }> {
  const res = await fetch('/api/settings/notifications', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ notification_preferences }),
  });
  return parseResponse<{ message: string }>(res);
}

export async function updatePushNotificationPreferences(push_preferences: Record<string, boolean>): Promise<{ message: string }> {
  const res = await fetch('/api/settings/push-preferences', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ push_preferences }),
  });
  return parseResponse<{ message: string }>(res);
}

export async function updateDiscordNotificationPreferences(discord_preferences: Record<string, boolean>): Promise<{ message: string }> {
  const res = await fetch('/api/settings/discord-preferences', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ discord_preferences }),
  });
  return parseResponse<{ message: string }>(res);
}

export async function downloadDataExport(): Promise<void> {
  const res = await fetch('/api/settings/data-export', { credentials: 'include' });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error ?? 'Failed to export data');
  }
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match ? match[1] : 'data-export.json';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
