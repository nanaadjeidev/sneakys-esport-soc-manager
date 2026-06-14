import { parseResponse } from './api';

// ─── Common Types ────────────────────────────────────────────────────────────

export interface AdminUser {
  user_id: number;
  username: string;
  display_name: string;
  email: string | null;
  avatar_url: string | null;
  is_admin: boolean;
  is_alumni: boolean;
  is_premium: boolean;
  premium_since: string | null;
  uni_id: number | null;
  uni_name: string | null;
  secondary_uni_id: number | null;
  secondary_university_name: string | null;
  created_at: string;
}

export interface AdminUniversity {
  uni_id: number;
  uni_name: string;
  email_domain: string;
  email_domains: string[];
  society_name: string | null;
  logo_url: string | null;
  url_slug: string | null;
  president_discord_id: string | null;
  is_premium: boolean;
  premium_since: string | null;
  is_hidden: boolean;
  is_disabled: boolean;
  member_count: number;
  created_at: string;
}

export interface AdminGame {
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  is_active: boolean;
}

export interface AdminRole {
  role_id: number;
  role_name: string;
  uni_id: number;
  display_order: number;
}

export interface AdminPermission {
  permission_id: number;
  permission_name: string;
  description: string | null;
}

export interface AdminStats {
  user_count: number;
  university_count: number;
  team_count: number;
  trial_count: number;
  scrim_count: number;
  template_count: number;
  report_count: number;
  open_report_count: number;
}

export interface AuditLog {
  log_id: number;
  admin_user_id: number;
  admin_username: string;
  action: string;
  target_type: string | null;
  target_id: number | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface ServerLog {
  log_id: number;
  level: string;
  message: string;
  meta: Record<string, unknown> | null;
  created_at: string;
}

export interface Report {
  report_id: number;
  reporter_user_id: number;
  reporter_username: string;
  reported_type: string;
  reported_id: number;
  reason: string;
  status: string;
  resolved_by: number | null;
  resolved_at: string | null;
  created_at: string;
}

export interface Backup {
  id: string;
  filename: string;
  size_bytes: number;
  created_at: string;
}

export interface DiskStatus {
  available_bytes: number;
  total_bytes: number;
}

export interface ServerStatsData {
  process: {
    uptime_seconds: number;
    uptime_human: string;
    node_version: string;
    platform: string;
    arch: string;
  };
  memory: {
    heap_used_bytes: number;
    heap_total_bytes: number;
    rss_bytes: number;
  };
  cpu: {
    load_1: number;
    load_5: number;
    load_15: number;
  };
  disk: {
    total_bytes: number;
    free_bytes: number;
    used_bytes: number;
  };
  backups: {
    folder_size_bytes: number;
    file_count: number;
  };
  docker: { available: boolean; detection_method: string } | null;
}

export interface AdminTeam {
  team_id: number;
  team_name: string;
  game_name: string;
  uni_name: string;
  is_active: boolean;
  player_count: number;
  created_at: string;
}

export interface AdminTemplate {
  template_id: number;
  name: string;
  game_name: string;
  creator_username: string | null;
  is_official: boolean;
  is_flagged: boolean;
  favourite_count: number;
  created_at: string;
}

export interface CommitteeRoleHistory {
  history_id: number;
  user_id: number;
  username: string;
  role_name: string;
  started_at: string;
  ended_at: string | null;
}

export interface UniversityCommitteeMember {
  user_id: number;
  username: string;
  display_name: string;
  role_name: string;
  started_at: string;
}

// ─── User Management ─────────────────────────────────────────────────────────

export async function getAdminUsers(params: URLSearchParams): Promise<{ users: AdminUser[]; pagination: { page: number; limit: number; total: number; pages: number } }> {
  const res = await fetch(`/api/admin/users?${params}`, { credentials: 'include' });
  return parseResponse<{ users: AdminUser[]; pagination: { page: number; limit: number; total: number; pages: number } }>(res);
}

export async function getAdminUser(userId: number): Promise<{ user: AdminUser } | null> {
  const res = await fetch(`/api/admin/users/${userId}`, { credentials: 'include' });
  return parseResponse<{ user: AdminUser }>(res);
}

export async function updateUserUniversity(userId: number, uniId: number | null): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/users/${userId}/university`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uni_id: uniId }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function updateUserSecondaryUniversity(userId: number, secondaryUniId: number | null): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/users/${userId}/secondary-university`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secondary_uni_id: secondaryUniId }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function updateUserEmail(userId: number, universityEmail: string): Promise<{ user: { user_id: number; username: string; university_email: string; verified: boolean } }> {
  const res = await fetch(`/api/admin/users/${userId}/university-email`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ university_email: universityEmail }),
  });
  return parseResponse<{ user: { user_id: number; username: string; university_email: string; verified: boolean } }>(res);
}

export async function promoteUserAdmin(userId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/users/${userId}/promote-admin`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function demoteUserAdmin(userId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/users/${userId}/demote-admin`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function verifyUserStudent(userId: number, universityEmail: string, uniId: number): Promise<{ user: { user_id: number; username: string; university_email: string; uni_id: number; verified: boolean } }> {
  const res = await fetch(`/api/admin/users/${userId}/verify-student`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ university_email: universityEmail, uni_id: uniId }),
  });
  return parseResponse<{ user: { user_id: number; username: string; university_email: string; uni_id: number; verified: boolean } }>(res);
}

export async function unverifyUser(userId: number): Promise<{ user: { user_id: number; verified: boolean } }> {
  const res = await fetch(`/api/admin/users/${userId}/unverify`, {
    method: 'PATCH',
    credentials: 'include',
  });
  return parseResponse<{ user: { user_id: number; verified: boolean } }>(res);
}

export async function toggleUserAlumni(userId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/users/${userId}/toggle-alumni`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function setUserPremium(userId: number, grant: boolean): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/users/${userId}/premium`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getUniversityUsers(uniId: number): Promise<{ users: AdminUser[] }> {
  const res = await fetch(`/api/admin/university-users/${uniId}`, { credentials: 'include' });
  return parseResponse<{ users: AdminUser[] }>(res);
}

// ─── University Management ───────────────────────────────────────────────────

export async function getAdminUniversities(): Promise<{ universities: AdminUniversity[] }> {
  const res = await fetch('/api/admin/universities', { credentials: 'include' });
  return parseResponse<{ universities: AdminUniversity[] }>(res);
}

export async function updateUniversity(uniId: number, payload: Partial<AdminUniversity>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/universities/${uniId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function setUniversityPremium(uniId: number, grant: boolean): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/universities/${uniId}/premium`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function setUniversityHidden(uniId: number, hide: boolean): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/universities/${uniId}/hide`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hide }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function setUniversityDisabled(uniId: number, disable: boolean): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/universities/${uniId}/disable`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ disable }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getUniversityCommittee(uniId: number): Promise<{ committee: UniversityCommitteeMember[] }> {
  const res = await fetch(`/api/admin/universities/${uniId}/committee`, { credentials: 'include' });
  return parseResponse<{ committee: UniversityCommitteeMember[] }>(res);
}

export async function getUniversityRoles(uniId: number): Promise<{ roles: AdminRole[] }> {
  const res = await fetch(`/api/admin/universities/${uniId}/roles`, { credentials: 'include' });
  return parseResponse<{ roles: AdminRole[] }>(res);
}

export async function createUniversityRole(uniId: number, roleName: string, isPresident = false): Promise<{ role: AdminRole }> {
  const res = await fetch(`/api/admin/universities/${uniId}/roles`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role_name: roleName, is_president: isPresident }),
  });
  return parseResponse<{ role: AdminRole }>(res);
}

export async function getUniversityRolePermissions(uniId: number, roleId: number): Promise<{ permissions: AdminPermission[] }> {
  const res = await fetch(`/api/admin/universities/${uniId}/roles/${roleId}/permissions`, { credentials: 'include' });
  return parseResponse<{ permissions: AdminPermission[] }>(res);
}

export async function addRolePermission(uniId: number, roleId: number, permissionId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/universities/${uniId}/roles/${roleId}/permissions`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ permission_id: permissionId }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function addRolePermissionByType(
  uniId: number,
  roleId: number,
  permissionType: string,
  gameId: number | null,
): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/universities/${uniId}/roles/${roleId}/permissions`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ permission_type: permissionType, game_id: gameId }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function removeRolePermission(uniId: number, roleId: number, permissionId: number): Promise<void> {
  const res = await fetch(`/api/admin/universities/${uniId}/roles/${roleId}/permissions/${permissionId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function uploadUniversityLogo(file: File): Promise<{ logo_url: string }> {
  const form = new FormData();
  form.append('logo', file);
  const res = await fetch('/api/admin/upload/logo', {
    method: 'POST',
    credentials: 'include',
    body: form,
  });
  const data = await parseResponse<{ success: boolean; path: string; filename: string }>(res);
  return { logo_url: data.path };
}

export async function addUniversity(payload: {
  uni_name: string;
  email_domain?: string;
  email_domains?: string[];
  logo_url?: string;
  society_name?: string | null;
  url_slug?: string;
  open_enrollment?: boolean;
  president_discord_id?: string;
}): Promise<{ university: AdminUniversity }> {
  const res = await fetch('/api/admin/universities', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ university: AdminUniversity }>(res);
}

export async function deleteUniversity(uniId: number): Promise<void> {
  const res = await fetch(`/api/admin/universities/${uniId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function deleteUser(userId: number): Promise<void> {
  const res = await fetch(`/api/admin/users/${userId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

// ─── Committee Role Assignment ───────────────────────────────────────────────

export async function assignCommitteeRole(payload: { user_id: number; role_id: number; uni_id: number }): Promise<{ success: boolean }> {
  const res = await fetch('/api/admin/committee-roles/assign', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function endCommitteeRole(payload: { user_id: number; role_id: number; uni_id: number }): Promise<{ success: boolean }> {
  const res = await fetch('/api/admin/committee-roles/end', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getCommitteeRoleHistory(roleId: number): Promise<{ history: CommitteeRoleHistory[] }> {
  const res = await fetch(`/api/admin/committee-roles/history?role_id=${roleId}`, { credentials: 'include' });
  return parseResponse<{ history: CommitteeRoleHistory[] }>(res);
}

// ─── Game Management ─────────────────────────────────────────────────────────

export async function getAdminGames(): Promise<{ games: AdminGame[] }> {
  const res = await fetch('/api/admin/games', { credentials: 'include' });
  return parseResponse<{ games: AdminGame[] }>(res);
}

export interface AdminGameDetail extends AdminGame {
  team_size: number | null;
  role_config: Record<string, unknown>;
}

export async function getAdminGame(gameId: number): Promise<{ game: AdminGameDetail }> {
  const res = await fetch(`/api/admin/games/${gameId}`, { credentials: 'include' });
  return parseResponse<{ game: AdminGameDetail }>(res);
}

export async function updateAdminGame(gameId: number, payload: Partial<AdminGame>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/games/${gameId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

// ─── Team Management ─────────────────────────────────────────────────────────

export async function getAdminTeams(params?: URLSearchParams): Promise<{ teams: AdminTeam[] }> {
  const url = params ? `/api/admin/teams?${params}` : '/api/admin/teams';
  const res = await fetch(url, { credentials: 'include' });
  return parseResponse<{ teams: AdminTeam[] }>(res);
}

export async function addAdminTeam(payload: {
  team_name: string;
  team_rating?: string | null;
  nse_link?: string | null;
  nuel_link?: string | null;
  uni_id: number;
  game_id: number;
  captain_id?: number | null;
}): Promise<{ team: AdminTeam }> {
  const res = await fetch('/api/admin/teams', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ team: AdminTeam }>(res);
}

export async function updateAdminTeamFull(teamId: number, payload: {
  team_name?: string;
  team_rating?: string | null;
  nse_link?: string | null;
  nuel_link?: string | null;
  captain_id?: number | null;
}): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/teams/${teamId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function updateAdminTeam(teamId: number, payload: { is_active?: boolean }): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/teams/${teamId}/active`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deleteAdminTeam(teamId: number): Promise<void> {
  const res = await fetch(`/api/admin/teams/${teamId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

// ─── Template Management ─────────────────────────────────────────────────────

export async function getAdminTemplates(params: URLSearchParams): Promise<{ templates: AdminTemplate[]; total: number }> {
  const res = await fetch(`/api/admin/templates?${params}`, { credentials: 'include' });
  return parseResponse<{ templates: AdminTemplate[]; total: number }>(res);
}

export async function updateAdminTemplateFlags(templateId: number, flags: { is_official?: boolean; is_flagged?: boolean }): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/templates/${templateId}/flags`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(flags),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deleteAdminTemplate(templateId: number): Promise<void> {
  const res = await fetch(`/api/admin/templates/${templateId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

// ─── Reports ─────────────────────────────────────────────────────────────────

export async function getAdminReports(params: URLSearchParams): Promise<{ reports: Report[]; total: number }> {
  const res = await fetch(`/api/admin/reports?${params}`, { credentials: 'include' });
  return parseResponse<{ reports: Report[]; total: number }>(res);
}

export async function resolveReport(reportId: number, resolution: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/reports/${reportId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resolution }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function updateReport(reportId: number, payload: { status: string; resolution_note?: string }): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/reports/${reportId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

// ─── Audit Logs ──────────────────────────────────────────────────────────────

export async function getAdminAuditLogs(params: URLSearchParams): Promise<{ logs: AuditLog[]; total: number }> {
  const res = await fetch(`/api/admin/audit-logs?${params}`, { credentials: 'include' });
  return parseResponse<{ logs: AuditLog[]; total: number }>(res);
}

// ─── Server Logs ─────────────────────────────────────────────────────────────

export async function getServerLogs(params: URLSearchParams): Promise<{ logs: ServerLog[]; total: number }> {
  const res = await fetch(`/api/admin/server-logs?${params}`, { credentials: 'include' });
  return parseResponse<{ logs: ServerLog[]; total: number }>(res);
}

export async function deleteOldServerLogs(olderThanDays: number): Promise<{ deleted: number }> {
  const res = await fetch(`/api/admin/server-logs?older_than_days=${olderThanDays}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<{ deleted: number }>(res);
}

// ─── Admin Stats ─────────────────────────────────────────────────────────────

export async function getAdminStats(): Promise<AdminStats> {
  const res = await fetch('/api/admin/analytics', { credentials: 'include' });
  return parseResponse<AdminStats>(res);
}

// ─── Backups ─────────────────────────────────────────────────────────────────

export async function getBackups(): Promise<{ backups: Backup[] }> {
  const res = await fetch('/api/admin/backups', { credentials: 'include' });
  return parseResponse<{ backups: Backup[] }>(res);
}

export async function getDiskStatus(): Promise<DiskStatus> {
  const res = await fetch('/api/admin/backups/disk-status', { credentials: 'include' });
  return parseResponse<DiskStatus>(res);
}

export async function triggerBackup(): Promise<{ backup: Backup }> {
  const res = await fetch('/api/admin/backups/trigger', {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ backup: Backup }>(res);
}

export async function downloadBackup(id: string | number): Promise<Blob> {
  const res = await fetch(`/api/admin/backups/${id}`, { credentials: 'include' });
  if (!res.ok) throw new Error('Download failed');
  return res.blob();
}

export async function deleteBackup(id: number): Promise<void> {
  const res = await fetch(`/api/admin/backups/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

// ─── Server Stats ─────────────────────────────────────────────────────────────

export async function getServerStats(): Promise<ServerStatsData> {
  const res = await fetch('/api/admin/server-stats', { credentials: 'include' });
  return parseResponse<ServerStatsData>(res);
}

// ─── Reverification Campaigns ─────────────────────────────────────────────────

export interface ReverificationStats {
  pending_count: string;
  verified_count: string;
  alumni_count: string;
  total_count: string;
}

export async function getReverificationStats(uniId: number): Promise<{ stats: ReverificationStats }> {
  const res = await fetch(`/api/admin/universities/${uniId}/reverification`, { credentials: 'include' });
  return parseResponse<{ stats: ReverificationStats }>(res);
}

export async function startReverificationCampaign(uniId: number): Promise<{ success: boolean; flagged_count: number }> {
  const res = await fetch(`/api/admin/universities/${uniId}/reverification/start`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean; flagged_count: number }>(res);
}

export async function convertUnverifiedToAlumni(uniId: number): Promise<{ success: boolean; converted_count: number }> {
  const res = await fetch(`/api/admin/universities/${uniId}/reverification/convert`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean; converted_count: number }>(res);
}

export async function clearReverificationCampaign(uniId: number): Promise<{ success: boolean; cleared_count: number }> {
  const res = await fetch(`/api/admin/universities/${uniId}/reverification/clear`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean; cleared_count: number }>(res);
}

export async function getAllReverificationStats(): Promise<{ stats: ReverificationStats }> {
  const res = await fetch('/api/admin/reverification/all', { credentials: 'include' });
  return parseResponse<{ stats: ReverificationStats }>(res);
}

export async function startAllReverificationCampaign(): Promise<{ success: boolean; flagged_count: number }> {
  const res = await fetch('/api/admin/reverification/all/start', { method: 'POST', credentials: 'include' });
  return parseResponse<{ success: boolean; flagged_count: number }>(res);
}

export async function convertAllUnverifiedToAlumni(): Promise<{ success: boolean; converted_count: number }> {
  const res = await fetch('/api/admin/reverification/all/convert', { method: 'POST', credentials: 'include' });
  return parseResponse<{ success: boolean; converted_count: number }>(res);
}

export async function clearAllReverificationCampaign(): Promise<{ success: boolean; cleared_count: number }> {
  const res = await fetch('/api/admin/reverification/all/clear', { method: 'POST', credentials: 'include' });
  return parseResponse<{ success: boolean; cleared_count: number }>(res);
}

// ─── Character Management ─────────────────────────────────────────────────────

export interface AdminCharacter {
  character_id: number;
  character_name: string;
  character_type: string | null;
  icon_url: string | null;
  icon_main_url: string | null;
  is_active: boolean;
  display_order: number;
  created_at: string;
  game_name?: string;
}

export async function getAdminCharacters(gameId: number): Promise<{ characters: AdminCharacter[] }> {
  const res = await fetch(`/api/admin/games/${gameId}/characters`, { credentials: 'include' });
  return parseResponse<{ characters: AdminCharacter[] }>(res);
}

export async function createAdminCharacter(gameId: number, payload: {
  character_name: string;
  character_type?: string | null;
  icon_url?: string | null;
  icon_main_url?: string | null;
  display_order?: number;
}): Promise<{ success: boolean; character: AdminCharacter }> {
  const res = await fetch(`/api/admin/games/${gameId}/characters`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean; character: AdminCharacter }>(res);
}

export async function updateAdminCharacter(gameId: number, characterId: number, payload: {
  character_name?: string;
  character_type?: string | null;
  icon_url?: string | null;
  icon_main_url?: string | null;
  display_order?: number;
  is_active?: boolean;
}): Promise<{ success: boolean; character: AdminCharacter }> {
  const res = await fetch(`/api/admin/games/${gameId}/characters/${characterId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean; character: AdminCharacter }>(res);
}

export async function deleteAdminCharacter(gameId: number, characterId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/admin/games/${gameId}/characters/${characterId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function uploadCharacterIcon(file: File): Promise<{ success: boolean; path: string; filename: string }> {
  const formData = new FormData();
  formData.append('icon', file);
  const res = await fetch('/api/admin/upload/character-icon', {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });
  return parseResponse<{ success: boolean; path: string; filename: string }>(res);
}
