import { parseResponse } from './api';

export interface ChangelogEntry {
  changelog_id: number;
  version: string;
  title: string;
  content: string;
  created_at: string;
  published_by_username: string | null;
}

// ─── Public ───────────────────────────────────────────────────────────────────

export async function getChangelog(): Promise<{ entries: ChangelogEntry[] }> {
  const res = await fetch('/api/changelog');
  return parseResponse<{ entries: ChangelogEntry[] }>(res);
}

// ─── Admin ────────────────────────────────────────────────────────────────────

export async function getAdminChangelog(): Promise<{ entries: ChangelogEntry[] }> {
  const res = await fetch('/api/admin/changelog', { credentials: 'include' });
  return parseResponse<{ entries: ChangelogEntry[] }>(res);
}

export async function publishChangelog(payload: {
  version: string;
  title: string;
  content: string;
}): Promise<{ entry: ChangelogEntry }> {
  const res = await fetch('/api/admin/changelog', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ entry: ChangelogEntry }>(res);
}

export async function updateChangelog(
  changelogId: number,
  payload: { version: string; title: string; content: string },
): Promise<{ entry: ChangelogEntry }> {
  const res = await fetch(`/api/admin/changelog/${changelogId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ entry: ChangelogEntry }>(res);
}

export async function deleteChangelogEntry(changelogId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/changelog/${changelogId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}
