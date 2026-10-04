import { parseResponse } from './api';

// ─── Common Types ────────────────────────────────────────────────────────────

export interface CommitteePermissions {
  permissions: string[];
}

export interface CommitteeRole {
  role_id: number;
  role_name: string;
  display_order: number;
  discord_role_id: string | null;
  permissions: string[];
  is_president?: boolean;
}

export interface CommitteeMember {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role_id: number;
  role_name: string;
  started_at: string;
  is_president: boolean;
}

export interface CommitteeTeam {
  team_id: number;
  team_name: string;
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  logo_url: string | null;
  is_active: boolean;
  captain_user_id: number | null;
  captain_username: string | null;
  category_id: number | null;
  category_name: string | null;
  player_count: number;
}

export interface CommitteeTeamPlayer {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  player_role: string | null;
  is_captain: boolean;
  is_active: boolean;
  joined_at: string;
}

export interface TeamPendingInvite {
  id: number;
  discord_username: string;
  invited_at: string;
  invited_by_name: string | null;
}

export interface DiscordRole {
  id: string;
  name: string;
  color: string;
  position: number;
}

export interface TeamCategory {
  category_id: number;
  uni_id: number;
  game_id: number | null;
  name: string;
  display_order: number;
}

export interface CommitteeTask {
  task_id: number;
  title: string;
  description: string | null;
  status: string;
  assigned_to: number | null;
  assigned_username: string | null;
  due_date: string | null;
  created_at: string;
}

export interface TrialSession {
  trial_session_id: number;
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  status: string;
  custom_title: string | null;
  custom_description: string | null;
  created_at: string;
  template_id: number | null;
  template_name: string | null;
}

export interface TrialSignup {
  signup_id: number;
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  ign: string;
  rank_id: number | null;
  rank_name: string | null;
  role_id: number | null;
  role_name: string | null;
  character_ids: number[];
  notes: string | null;
  no_show: boolean;
  no_show_marked_at: string | null;
  created_at: string;
}

export interface TrialObserverToken {
  token_id: string;
  label: string | null;
  token: string;
  created_at: string;
  expires_at: string | null;
  is_revoked: boolean;
}

export interface WelfareTicket {
  ticket_id: number;
  ticket_ref: string;
  subject: string;
  description: string;
  category: string;
  urgency: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  is_anonymous: boolean;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  discord_thread_id: string | null;
  discord_guild_id: string | null;
  subject_user_id: number | null;
  subject_username: string | null;
  subject_display_name: string | null;
  reporter_id: number | null;
  reporter_username: string | null;
  reporter_display_name: string | null;
  assigned_to: number | null;
  assigned_display_name: string | null;
  linked_profiles: { profile_id: number; display_name: string }[] | null;
}

export interface WelfareSubjectProfile {
  profile_id: number;
  uni_id: number;
  display_name: string;
  real_name: string | null;
  student_id: string | null;
  linked_user_id: number | null;
  linked_user_display_name: string | null;
  linked_username: string | null;
  is_registered: boolean;
  pending_linked_username: string | null;
  aliases: string | null;
  notes: string | null;
  created_by: number | null;
  created_at: string;
  updated_at: string;
  ticket_count: number;
}

export interface ProfileEvidenceItem extends WelfareAttachment {
  ticket_ref: string;
  ticket_subject: string;
}

export interface WelfareAttachment {
  attachment_id: number;
  ticket_id: number;
  original_name: string;
  mime_type: string;
  file_size: number;
  created_at: string;
  uploader_name: string | null;
}

export interface WelfareNote {
  note_id: number;
  content: string;
  author_username: string;
  created_at: string;
}

export interface DiscordStatus {
  linked: boolean;
  guild_id: string | null;
  guild_name: string | null;
  guild_icon: string | null;
}

export interface DiscordChannel {
  id: string;
  name: string;
  type: number;
  parent_id: string | null;
}

export interface DiscordRoleMapping {
  committee_role_id: number;
  discord_role_id: string | null;
  role_name: string;
}

export interface DiscordGuildUser {
  discord_user_id: string;
  username: string;
  display_name: string | null;
  avatar: string | null;
  has_platform_account: boolean;
}

export interface DiscordEvent {
  discord_event_id: string;
  name: string;
  description: string | null;
  scheduled_start_time: string;
  scheduled_end_time: string | null;
  entity_metadata: { location?: string } | null;
  already_imported: boolean;
}

export interface DiscordAnnouncement {
  message_id: string;
  content: string;
  author_name: string;
  author_avatar: string | null;
  posted_at: string;
  is_hidden: boolean;
}

export interface DiscordDefaults {
  welcome_channel_id: string | null;
  announcement_channel_id: string | null;
  trial_category_id: string | null;
}

export interface HandoverPayload {
  target_user_id: number;
  confirm_username: string;
}

export interface AuditLogEntry {
  log_id: number;
  action_type: string;
  target_type: string | null;
  target_id: number | null;
  details: any;
  created_at: string;
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  target_username: string | null;
  target_display_name: string | null;
}

export interface UniversityUser {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_verified: boolean;
}

// ─── Permissions & Roles ─────────────────────────────────────────────────────

export async function getMyPermissions(uniId: number): Promise<CommitteePermissions> {
  const res = await fetch(`/api/committee/${uniId}/my-permissions`, { credentials: 'include' });
  return parseResponse<CommitteePermissions>(res);
}

export async function getMyRoles(uniId: number): Promise<{ roles: CommitteeRole[] }> {
  const res = await fetch(`/api/committee/${uniId}/my-roles`, { credentials: 'include' });
  return parseResponse<{ roles: CommitteeRole[] }>(res);
}

export async function getRoles(uniId: number): Promise<{ roles: CommitteeRole[] }> {
  const res = await fetch(`/api/committee/${uniId}/roles`, { credentials: 'include' });
  return parseResponse<{ roles: CommitteeRole[] }>(res);
}

export async function createRole(uniId: number, roleName: string): Promise<{ role: CommitteeRole }> {
  const res = await fetch(`/api/committee/${uniId}/roles`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role_name: roleName }),
  });
  return parseResponse<{ role: CommitteeRole }>(res);
}

export async function updateRole(uniId: number, roleId: number, payload: Partial<CommitteeRole>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/roles/${roleId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deleteRole(uniId: number, roleId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/roles/${roleId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function updateRoleOrder(uniId: number, roleId: number, roleOrder: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/roles/${roleId}/order`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role_order: roleOrder }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getRolePermissions(uniId: number, roleId: number): Promise<{ permissions: string[] }> {
  const res = await fetch(`/api/committee/${uniId}/roles/${roleId}/permissions`, { credentials: 'include' });
  return parseResponse<{ permissions: string[] }>(res);
}

export async function addRolePermission(uniId: number, roleId: number, permissionType: string, gameId: number | null): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/roles/${roleId}/permissions`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ permission_type: permissionType, game_id: gameId }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function removeRolePermission(uniId: number, roleId: number, permissionId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/roles/${roleId}/permissions/${permissionId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function getDiscordRoleMappings(uniId: number): Promise<{ mappings: DiscordRoleMapping[] }> {
  const res = await fetch(`/api/committee/${uniId}/roles/discord-mappings`, { credentials: 'include' });
  return parseResponse<{ mappings: DiscordRoleMapping[] }>(res);
}

export async function saveDiscordRoleMappings(uniId: number, mappings: { role_id: number; discord_role_id: string | null; discord_sync_add: boolean; discord_sync_remove: boolean }[]): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/roles/discord-mappings`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mappings }),
  });
  return parseResponse<{ success: boolean }>(res);
}

// ─── Members ─────────────────────────────────────────────────────────────────

export async function getAllMembers(uniId: number): Promise<{ members: CommitteeMember[] }> {
  const res = await fetch(`/api/committee/${uniId}/all-members`, { credentials: 'include' });
  return parseResponse<{ members: CommitteeMember[] }>(res);
}

export async function getMembers(uniId: number): Promise<{ members: UniversityUser[] }> {
  const res = await fetch(`/api/committee/${uniId}/members`, { credentials: 'include' });
  return parseResponse<{ members: UniversityUser[] }>(res);
}

export async function assignMemberRole(uniId: number, userId: number, roleId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/members`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: userId, role_id: roleId }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function removeMemberRole(uniId: number, userId: number, roleId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/members/${userId}/${roleId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

// ─── Pending Committee Invites ────────────────────────────────────────────────

export interface PendingInvite {
  id: number;
  discord_username: string;
  role_id: number;
  role_name: string;
  invited_by_name: string | null;
  created_at: string;
}

export async function getPendingInvites(uniId: number): Promise<{ invites: PendingInvite[] }> {
  const res = await fetch(`/api/committee/${uniId}/members/pending`, { credentials: 'include' });
  return parseResponse<{ invites: PendingInvite[] }>(res);
}

export async function addPendingInvite(uniId: number, discordUsername: string, roleId: number): Promise<{ success: boolean; id: number }> {
  const res = await fetch(`/api/committee/${uniId}/members/pending`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ discord_username: discordUsername, role_id: roleId }),
  });
  return parseResponse<{ success: boolean; id: number }>(res);
}

export async function cancelPendingInvite(uniId: number, inviteId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/members/pending/${inviteId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function updatePendingInvite(uniId: number, inviteId: number, roleId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/members/pending/${inviteId}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role_id: roleId }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function updateMemberDescription(uniId: number, userId: number, roleId: number, custom_description: string | null): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/members/${userId}/${roleId}/description`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ custom_description }),
  });
  return parseResponse<{ success: boolean }>(res);
}

// ─── Committee Years ──────────────────────────────────────────────────────────

export interface CommitteeYear {
  year_id: number;
  year_label: string;
  is_current: boolean;
  started_at: string;
  ended_at: string | null;
}

export async function getCommitteeYears(uniId: number): Promise<{ years: CommitteeYear[] }> {
  const res = await fetch(`/api/committee/${uniId}/years`, { credentials: 'include' });
  return parseResponse<{ years: CommitteeYear[] }>(res);
}

export async function createCommitteeYear(uniId: number, year_label: string, set_current: boolean): Promise<{ year: CommitteeYear }> {
  const res = await fetch(`/api/committee/${uniId}/years`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ year_label, set_current }),
  });
  return parseResponse<{ year: CommitteeYear }>(res);
}

export async function renameCommitteeYear(uniId: number, yearId: number, year_label: string): Promise<{ year: CommitteeYear }> {
  const res = await fetch(`/api/committee/${uniId}/years/${yearId}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ year_label }),
  });
  return parseResponse<{ year: CommitteeYear }>(res);
}

export async function performYearHandover(uniId: number, new_year_label: string): Promise<{ success: boolean; new_year: CommitteeYear; roles_ended: number }> {
  const res = await fetch(`/api/committee/${uniId}/years/year-handover`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ new_year_label, confirm: true }),
  });
  return parseResponse<{ success: boolean; new_year: CommitteeYear; roles_ended: number }>(res);
}

// ─── Teams ───────────────────────────────────────────────────────────────────

export async function getCommitteeTeams(uniId: number, roleParam?: string): Promise<{ teams: CommitteeTeam[] }> {
  const query = roleParam ? `?${roleParam}` : '';
  const res = await fetch(`/api/committee/${uniId}/teams${query}`, { credentials: 'include' });
  return parseResponse<{ teams: CommitteeTeam[] }>(res);
}

export async function createTeam(uniId: number, payload: { team_name: string; game_id: number }): Promise<{ team: CommitteeTeam }> {
  const res = await fetch(`/api/committee/${uniId}/teams`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ team: CommitteeTeam }>(res);
}

export async function updateTeam(uniId: number, teamId: number, payload: Partial<CommitteeTeam>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/teams/${teamId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deleteTeam(uniId: number, teamId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/teams/${teamId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function getTeamPlayers(uniId: number, teamId: number): Promise<{ players: CommitteeTeamPlayer[] }> {
  const res = await fetch(`/api/committee/${uniId}/teams/${teamId}/players`, { credentials: 'include' });
  return parseResponse<{ players: CommitteeTeamPlayer[] }>(res);
}

export async function addTeamPlayer(uniId: number, teamId: number, userId: number, playerRole?: string | null): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/teams/${teamId}/players`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: userId, player_role: playerRole ?? null }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function removeTeamPlayer(uniId: number, teamId: number, userId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/teams/${teamId}/players/${userId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function updateTeamPlayerRole(uniId: number, teamId: number, userId: number, playerRole: string | null): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/teams/${teamId}/players/${userId}/role`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ player_role: playerRole }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function setTeamCaptain(uniId: number, teamId: number, userId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/teams/${teamId}/captain`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: userId }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function setTeamDiscordRole(uniId: number, teamId: number, discordRoleId: string | null, discordRoleGuildId?: string | null): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/teams/${teamId}/discord-role`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ discord_role_id: discordRoleId, discord_role_guild_id: discordRoleGuildId ?? null }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function setTeamScrimChannel(uniId: number, teamId: number, scrimChannelId: string | null): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/teams/${teamId}/scrim-channel`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scrim_channel_id: scrimChannelId }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function setTeamScrimNotifications(
  uniId: number,
  teamId: number,
  notifications: { open_requests: boolean; incoming_challenges: boolean }
): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/teams/${teamId}/scrim-notifications`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scrim_notifications: notifications }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getTeamPendingInvites(uniId: number, teamId: number): Promise<{ invites: TeamPendingInvite[] }> {
  const res = await fetch(`/api/committee/${uniId}/teams/${teamId}/pending-invites`, { credentials: 'include' });
  return parseResponse<{ invites: TeamPendingInvite[] }>(res);
}

export async function addTeamPendingInvite(uniId: number, teamId: number, discordUsername: string): Promise<{ success: boolean; direct_add: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/teams/${teamId}/pending-invites`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ discord_username: discordUsername }),
  });
  return parseResponse<{ success: boolean; direct_add: boolean }>(res);
}

export async function removeTeamPendingInvite(uniId: number, teamId: number, inviteId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/teams/${teamId}/pending-invites/${inviteId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function getDiscordRoles(uniId: number): Promise<{ roles: DiscordRole[] }> {
  const res = await fetch(`/api/committee/${uniId}/discord/roles`, { credentials: 'include' });
  return parseResponse<{ roles: DiscordRole[] }>(res);
}

export async function assignTeamCategory(uniId: number, teamId: number, categoryId: number | null, categoryRank?: number | null): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/teams/${teamId}/category`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ category_id: categoryId, category_rank: categoryRank ?? null }),
  });
  return parseResponse<{ success: boolean }>(res);
}

// ─── Team Categories ─────────────────────────────────────────────────────────

export async function getTeamCategories(uniId: number): Promise<{ categories: TeamCategory[] }> {
  const res = await fetch(`/api/committee/${uniId}/team-categories`, { credentials: 'include' });
  return parseResponse<{ categories: TeamCategory[] }>(res);
}

export async function createTeamCategory(uniId: number, payload: { name: string; game_id?: number | null }): Promise<{ category: TeamCategory }> {
  const res = await fetch(`/api/committee/${uniId}/team-categories`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ category: TeamCategory }>(res);
}

export async function updateTeamCategory(uniId: number, categoryId: number, payload: Partial<TeamCategory>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/team-categories/${categoryId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deleteTeamCategory(uniId: number, categoryId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/team-categories/${categoryId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

// ─── Tasks ───────────────────────────────────────────────────────────────────

export async function getTasks(uniId: number, params?: { status?: string; assigned_to?: string | number; meeting_id?: number }): Promise<{ tasks: CommitteeTask[] }> {
  const qs = new URLSearchParams();
  if (params?.status && params.status !== 'all') qs.set('status', params.status);
  if (params?.assigned_to && params.assigned_to !== 'all') qs.set('assigned_to', String(params.assigned_to));
  if (params?.meeting_id) qs.set('meeting_id', String(params.meeting_id));
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`/api/committee/${uniId}/tasks${query}`, { credentials: 'include' });
  return parseResponse<{ tasks: CommitteeTask[] }>(res);
}

export async function createTask(uniId: number, payload: { title: string; description?: string | null; assigned_to?: number | null; due_date?: string | null; meeting_id?: number | null }): Promise<{ task: CommitteeTask }> {
  const res = await fetch(`/api/committee/${uniId}/tasks`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ task: CommitteeTask }>(res);
}

export async function updateTask(uniId: number, taskId: number, payload: Partial<CommitteeTask>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/tasks/${taskId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deleteTask(uniId: number, taskId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/tasks/${taskId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

// ─── Trials ──────────────────────────────────────────────────────────────────

export async function getTrials(uniId: number): Promise<{ trials: TrialSession[] }> {
  const res = await fetch(`/api/committee/${uniId}/trials`, { credentials: 'include' });
  return parseResponse<{ trials: TrialSession[] }>(res);
}

export interface DemoTrialSummary {
  trial_session_id: number;
  title: string;
  game_id: number;
  game_name: string;
  status: string;
  created_at: string;
  demo_expires_at: string | null;
  player_count: number;
}

export async function getDemoTrials(uniId: number): Promise<{ demos: DemoTrialSummary[] }> {
  const res = await fetch(`/api/committee/${uniId}/trials/demo`, { credentials: 'include' });
  return parseResponse<{ demos: DemoTrialSummary[] }>(res);
}

export async function createDemoTrial(uniId: number, payload: { game_id: number; player_count: number; title?: string; template_id?: number | null }): Promise<{ trial_session_id: number; message: string }> {
  const res = await fetch(`/api/committee/${uniId}/trials/demo`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ trial_session_id: number; message: string }>(res);
}

export async function getActiveTrialForGame(uniId: number, gameId: number): Promise<{ trial: TrialSession } | null> {
  const res = await fetch(`/api/committee/${uniId}/trials/${gameId}/active`, { credentials: 'include' });
  return parseResponse<{ trial: TrialSession }>(res);
}

export async function getTrialDetail(uniId: number, trialSessionId: number): Promise<{ trial: TrialSession & { signups: TrialSignup[] } } | null> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/detail`, { credentials: 'include' });
  return parseResponse<{ trial: TrialSession & { signups: TrialSignup[] } }>(res);
}

export async function createTrial(uniId: number, payload: Record<string, unknown>): Promise<{ success: boolean; trial_session_id: number; public_url: string; message: string }> {
  const res = await fetch(`/api/committee/${uniId}/trials`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean; trial_session_id: number; public_url: string; message: string }>(res);
}

export async function updateTrial(uniId: number, trialSessionId: number, payload: Record<string, unknown>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deleteTrial(uniId: number, trialSessionId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function closeTrial(uniId: number, trialSessionId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/close`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function exportTrial(uniId: number, trialSessionId: number): Promise<Blob> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/export`, { credentials: 'include' });
  if (!res.ok) throw new Error('Export failed');
  return res.blob();
}

export async function getTrialSignups(uniId: number, trialSessionId: number): Promise<{ signups: TrialSignup[]; stats: Record<string, unknown> }> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/signups`, { credentials: 'include' });
  return parseResponse<{ signups: TrialSignup[]; stats: Record<string, unknown> }>(res);
}

export async function updateSignup(uniId: number, signupId: number, payload: Record<string, unknown>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/trials/signups/${signupId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function markSignupNoShow(uniId: number, trialSessionId: number, signupId: number, noShow: boolean): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/signups/${signupId}/no-show`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ no_show: noShow }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getSignupDetail(uniId: number, signupId: number): Promise<{ signup: Record<string, unknown>; comments: unknown[] }> {
  const res = await fetch(`/api/committee/${uniId}/trials/signups/${signupId}`, { credentials: 'include' });
  return parseResponse<{ signup: Record<string, unknown>; comments: unknown[] }>(res);
}

export async function updateSignupDetail(uniId: number, signupId: number, payload: Record<string, unknown>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/trials/signups/${signupId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function addSignupComment(uniId: number, signupId: number, comment: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/trials/signups/${signupId}/comments`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ comment }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getTrialObservers(uniId: number, trialSessionId: number): Promise<{ tokens: TrialObserverToken[] }> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/observers`, { credentials: 'include' });
  return parseResponse<{ tokens: TrialObserverToken[] }>(res);
}

export async function createTrialObserver(uniId: number, trialSessionId: number, options: { label: string | null; expires_in_hours?: number }): Promise<{ token: TrialObserverToken }> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/observers`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options),
  });
  return parseResponse<{ token: TrialObserverToken }>(res);
}

export async function deleteTrialObserver(uniId: number, trialSessionId: number, tokenId: number | string): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/observers/${tokenId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

// ─── Welfare ─────────────────────────────────────────────────────────────────

export async function getWelfareTickets(uniId: number, params: URLSearchParams): Promise<{ tickets: WelfareTicket[]; total: number; uni_is_premium?: boolean; welfare_forum_channel_id?: string | null; discord_guild_id?: string | null; committee_guild_id?: string | null; uni_slug?: string | null }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-tickets?${params}`, { credentials: 'include' });
  return parseResponse<{ tickets: WelfareTicket[]; total: number; uni_is_premium?: boolean; welfare_forum_channel_id?: string | null; discord_guild_id?: string | null; committee_guild_id?: string | null; uni_slug?: string | null }>(res);
}

export async function getUnlinkedWelfareTickets(uniId: number): Promise<{ tickets: WelfareTicket[] }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-tickets?unlinked=true&limit=100`, { credentials: 'include' });
  return parseResponse<{ tickets: WelfareTicket[] }>(res);
}

export async function createWelfareTicket(uniId: number, payload: { subject: string; description: string; category?: string; urgency?: string; subject_username?: string }): Promise<{ ticket: WelfareTicket }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-tickets`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ ticket: WelfareTicket }>(res);
}

export async function createWelfareDiscordThread(uniId: number, ticketId: number): Promise<{ discord_thread_id: string; discord_guild_id: string }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-tickets/${ticketId}/create-thread`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ discord_thread_id: string; discord_guild_id: string }>(res);
}

export async function updateWelfareTicket(uniId: number, ticketId: number, payload: Record<string, unknown>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-tickets/${ticketId}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getWelfareTicketActivity(uniId: number, ticketId: number): Promise<{ activity: unknown[] }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-tickets/${ticketId}/activity`, { credentials: 'include' });
  return parseResponse<{ activity: unknown[] }>(res);
}

export async function addWelfareNote(uniId: number, ticketId: number, content: string): Promise<{ activity: unknown }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-tickets/${ticketId}/notes`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  });
  return parseResponse<{ activity: unknown }>(res);
}

export async function importWelfareFromDiscord(uniId: number): Promise<{ imported: number }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-tickets/import-discord`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ imported: number }>(res);
}

// ─── Welfare attachments ──────────────────────────────────────────────────────

export async function getWelfareAttachments(uniId: number, ticketId: number): Promise<{ attachments: WelfareAttachment[] }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-tickets/${ticketId}/attachments`, { credentials: 'include' });
  return parseResponse<{ attachments: WelfareAttachment[] }>(res);
}

export async function uploadWelfareAttachment(uniId: number, ticketId: number, file: File): Promise<{ attachment: WelfareAttachment }> {
  const body = new FormData();
  body.append('file', file);
  const res = await fetch(`/api/committee/${uniId}/welfare-tickets/${ticketId}/attachments`, {
    method: 'POST',
    credentials: 'include',
    body,
  });
  return parseResponse<{ attachment: WelfareAttachment }>(res);
}

export function welfareAttachmentFileUrl(uniId: number, ticketId: number, attachmentId: number): string {
  return `/api/committee/${uniId}/welfare-tickets/${ticketId}/attachments/${attachmentId}/file`;
}

export async function deleteWelfareAttachment(uniId: number, ticketId: number, attachmentId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/welfare-tickets/${ticketId}/attachments/${attachmentId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

// ─── Welfare subject profiles ─────────────────────────────────────────────────

export async function getWelfareSubjectProfiles(uniId: number): Promise<{ profiles: WelfareSubjectProfile[] }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-subject-profiles`, { credentials: 'include' });
  return parseResponse<{ profiles: WelfareSubjectProfile[] }>(res);
}

export async function createWelfareSubjectProfile(
  uniId: number,
  payload: { display_name: string; linked_username?: string | null; notes?: string | null }
): Promise<{ profile: WelfareSubjectProfile }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-subject-profiles`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ profile: WelfareSubjectProfile }>(res);
}

export async function updateWelfareSubjectProfile(
  uniId: number,
  profileId: number,
  payload: { display_name?: string; linked_username?: string | null; notes?: string | null }
): Promise<{ profile: WelfareSubjectProfile }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-subject-profiles/${profileId}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ profile: WelfareSubjectProfile }>(res);
}

export async function deleteWelfareSubjectProfile(uniId: number, profileId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/welfare-subject-profiles/${profileId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function getWelfareProfileTickets(uniId: number, profileId: number): Promise<{ tickets: WelfareTicket[] }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-subject-profiles/${profileId}/tickets`, { credentials: 'include' });
  return parseResponse<{ tickets: WelfareTicket[] }>(res);
}

export async function getWelfareProfileEvidence(uniId: number, profileId: number): Promise<{ attachments: ProfileEvidenceItem[] }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-subject-profiles/${profileId}/evidence`, { credentials: 'include' });
  return parseResponse<{ attachments: ProfileEvidenceItem[] }>(res);
}

export async function getTicketsNotLinkedToProfile(uniId: number, profileId: number): Promise<{ tickets: WelfareTicket[] }> {
  const res = await fetch(`/api/committee/${uniId}/welfare-tickets?not_linked_to_profile=${profileId}&limit=200`, { credentials: 'include' });
  return parseResponse<{ tickets: WelfareTicket[] }>(res);
}

export async function linkWelfareTicketToProfile(uniId: number, ticketId: number, profileId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/welfare-tickets/${ticketId}/link-profile`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile_id: profileId }),
  });
  return parseResponse<void>(res);
}

export async function unlinkWelfareTicketFromProfile(uniId: number, ticketId: number, profileId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/welfare-tickets/${ticketId}/link-profile/${profileId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

// ─── Discord ─────────────────────────────────────────────────────────────────

export async function getDiscordStatus(uniId: number): Promise<DiscordStatus> {
  const res = await fetch(`/api/committee/${uniId}/discord/status`, { credentials: 'include' });
  return parseResponse<DiscordStatus>(res);
}

export class BotNotInGuildError extends Error {
  inviteUrl: string;
  constructor(inviteUrl: string) {
    super('bot_not_in_guild');
    this.name = 'BotNotInGuildError';
    this.inviteUrl = inviteUrl;
  }
}

export async function linkDiscordGuild(uniId: number, guildId: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/discord/link`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ guild_id: guildId }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (data.error === 'bot_not_in_guild') {
      throw new BotNotInGuildError(data.inviteUrl);
    }
  }
  return parseResponse<{ success: boolean }>(res);
}

export async function unlinkDiscordGuild(uniId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/discord/link`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export interface DiscordChannelEntry {
  id: string;
  name: string;
  parentId?: string | null;
  categoryName?: string | null;
  guild_id?: string;
  guild_name?: string;
  guild_type?: 'main' | 'game';
  game_id?: number | null;
  game_name?: string | null;
}

export interface DiscordChannelMap {
  categories: DiscordChannelEntry[];
  voiceChannels: DiscordChannelEntry[];
  textChannels: DiscordChannelEntry[];
  forumChannels?: DiscordChannelEntry[];
  usedCategoryIds?: string[];
  // Multi-server fields
  allCategories?: DiscordChannelEntry[];
  allVoiceChannels?: DiscordChannelEntry[];
  allTextChannels?: DiscordChannelEntry[];
  allForumChannels?: DiscordChannelEntry[];
}

export interface GameDiscordServer {
  id: number;
  game_id: number;
  game_name: string;
  guild_id: string;
  guild_name: string | null;
  guild_icon: string | null;
  linked_at: string;
  bot_present?: boolean;
}

export async function getDiscordChannels(uniId: number): Promise<DiscordChannelMap> {
  const res = await fetch(`/api/committee/${uniId}/discord/channels`, { credentials: 'include' });
  return parseResponse<DiscordChannelMap>(res);
}

export async function getGameDiscordServers(uniId: number): Promise<{ servers: GameDiscordServer[] }> {
  const res = await fetch(`/api/committee/${uniId}/discord/game-servers`, { credentials: 'include' });
  return parseResponse<{ servers: GameDiscordServer[] }>(res);
}

export async function linkGameDiscordServer(uniId: number, gameId: number, guildId: string): Promise<{ success: boolean; server: GameDiscordServer }> {
  const res = await fetch(`/api/committee/${uniId}/discord/game-servers`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ game_id: gameId, guild_id: guildId }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (data.error === 'bot_not_in_guild') {
      throw new BotNotInGuildError(data.inviteUrl);
    }
  }
  return parseResponse<{ success: boolean; server: GameDiscordServer }>(res);
}

export async function unlinkGameDiscordServer(uniId: number, gameId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/discord/game-servers/${gameId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function getGameDiscordChannels(uniId: number, gameId: number): Promise<DiscordChannelMap & { guild_id: string; guild_name: string; game_id: number; game_name: string }> {
  const res = await fetch(`/api/committee/${uniId}/discord/game-servers/${gameId}/channels`, { credentials: 'include' });
  return parseResponse<DiscordChannelMap & { guild_id: string; guild_name: string; game_id: number; game_name: string }>(res);
}

export async function getGameDiscordRoles(uniId: number, gameId: number): Promise<{ roles: DiscordRole[]; guild_id: string; guild_name: string }> {
  const res = await fetch(`/api/committee/${uniId}/discord/game-servers/${gameId}/roles`, { credentials: 'include' });
  return parseResponse<{ roles: DiscordRole[]; guild_id: string; guild_name: string }>(res);
}

export async function getDiscordCommitteeChannels(uniId: number): Promise<DiscordChannelMap> {
  const res = await fetch(`/api/committee/${uniId}/discord/committee-channels`, { credentials: 'include' });
  return parseResponse<DiscordChannelMap>(res);
}

export async function getDiscordEvents(uniId: number): Promise<{ events: DiscordEvent[] }> {
  const res = await fetch(`/api/committee/${uniId}/discord/events`, { credentials: 'include' });
  return parseResponse<{ events: DiscordEvent[] }>(res);
}

export async function importDiscordEvent(uniId: number, discordEventId: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/discord/events/${discordEventId}/import`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getDiscordAnnouncements(uniId: number): Promise<{ messages: DiscordAnnouncement[] }> {
  const res = await fetch(`/api/committee/${uniId}/discord/announcement-messages`, { credentials: 'include' });
  return parseResponse<{ messages: DiscordAnnouncement[] }>(res);
}

export async function hideDiscordMessage(uniId: number, messageId: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/discord/hide-message/${messageId}`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function hideDiscordMessageWithChannel(uniId: number, channelId: string, messageId: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/discord/hide-message`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ channel_id: channelId, message_id: messageId }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function bulkHideDiscordMessages(uniId: number, messageIds: string[]): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/discord/hide-message`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message_ids: messageIds }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getDiscordDefaults(uniId: number): Promise<{ defaults: DiscordDefaults }> {
  const res = await fetch(`/api/committee/${uniId}/discord/defaults`, { credentials: 'include' });
  return parseResponse<{ defaults: DiscordDefaults }>(res);
}

export async function saveDiscordDefaults(uniId: number, payload: Record<string, unknown>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/discord/defaults`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function unhideDiscordMessage(uniId: number, messageId: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/discord/hide-message/${messageId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function linkCommitteeDiscord(uniId: number, guildId: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/discord/committee-link`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ guild_id: guildId }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (data.error === 'bot_not_in_guild') {
      throw new BotNotInGuildError(data.inviteUrl);
    }
  }
  return parseResponse<{ success: boolean }>(res);
}

export async function unlinkCommitteeDiscord(uniId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/discord/committee-link`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function syncAllDiscordUsers(uniId: number): Promise<{ synced: number }> {
  const res = await fetch(`/api/committee/${uniId}/discord/users/sync-all`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ synced: number }>(res);
}

export async function notifyUnsignedMembers(uniId: number): Promise<{ notified: number; already_registered: number; dm_failed: number }> {
  const res = await fetch(`/api/committee/${uniId}/discord/notify-unsigned`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ notified: number; already_registered: number; dm_failed: number }>(res);
}

export async function createDiscordAnnouncementsChannel(uniId: number, payload: Record<string, unknown>): Promise<{ success: boolean; channelId: string; channelName: string }> {
  const res = await fetch(`/api/committee/${uniId}/discord/create-announcements`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean; channelId: string; channelName: string }>(res);
}

export async function createDiscordCategory(uniId: number, payload: Record<string, unknown>): Promise<{ success: boolean; categoryId: string; categoryName: string }> {
  const res = await fetch(`/api/committee/${uniId}/discord/create-category`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean; categoryId: string; categoryName: string }>(res);
}

export async function createDiscordStagingVoice(uniId: number, payload: Record<string, unknown>): Promise<{ success: boolean; voiceChannelId: string; channelName: string }> {
  const res = await fetch(`/api/committee/${uniId}/discord/create-staging-voice`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean; voiceChannelId: string; channelName: string }>(res);
}

// ─── Events ──────────────────────────────────────────────────────────────────

export async function getEvents(uniId: number): Promise<{ events: unknown[] }> {
  const res = await fetch(`/api/committee/${uniId}/events`, { credentials: 'include' });
  return parseResponse<{ events: unknown[] }>(res);
}

export async function createEvent(uniId: number, payload: Record<string, unknown>): Promise<{ event: { event_id: number } & Record<string, unknown> }> {
  const res = await fetch(`/api/committee/${uniId}/events`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ event: { event_id: number } & Record<string, unknown> }>(res);
}

export async function updateEvent(uniId: number, eventId: number, payload: Record<string, unknown>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/events/${eventId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function deleteEvent(uniId: number, eventId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/events/${eventId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function uploadEventBanner(uniId: number, eventId: number, file: File): Promise<{ banner_image_url: string }> {
  const form = new FormData();
  form.append('banner', file);
  const res = await fetch(`/api/committee/${uniId}/events/${eventId}/banner`, {
    method: 'POST',
    credentials: 'include',
    body: form,
  });
  return parseResponse<{ banner_image_url: string }>(res);
}

export async function removeEventBanner(uniId: number, eventId: number): Promise<void> {
  const res = await fetch(`/api/committee/${uniId}/events/${eventId}/banner`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function getEventRsvps(uniId: number, eventId: number): Promise<{ going: unknown[]; tentative: unknown[] }> {
  const res = await fetch(`/api/committee/${uniId}/events/${eventId}/rsvps`, { credentials: 'include' });
  return parseResponse<{ going: unknown[]; tentative: unknown[] }>(res);
}

export async function addEventReminders(uniId: number, eventId: number, offsets: Array<{ hours_before: number; label: string }>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/events/${eventId}/reminders`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ offsets }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function sendEventBlast(uniId: number, eventId: number, message: string): Promise<{ recipients: number }> {
  const res = await fetch(`/api/committee/${uniId}/events/${eventId}/blast`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  return parseResponse<{ recipients: number }>(res);
}

// ─── Handover ────────────────────────────────────────────────────────────────

export async function performHandover(uniId: number, payload: HandoverPayload): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/handover`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

// ─── Audit Log ───────────────────────────────────────────────────────────────

export async function getAuditLog(uniId: number, limit: number, offset: number): Promise<{ logs: AuditLogEntry[]; total: number }> {
  const res = await fetch(`/api/committee/${uniId}/audit-log?limit=${limit}&offset=${offset}`, { credentials: 'include' });
  return parseResponse<{ logs: AuditLogEntry[]; total: number }>(res);
}

// ─── Trial Session Live Management ───────────────────────────────────────────

export interface PreTrialDiscordConfig {
  guildId: string | null;
  defaultGuildId?: string | null;
  defaultCategoryId?: string;
  defaultStagingVoiceId?: string;
  defaultAnnouncementsId?: string;
}

export interface PreTrialMetric {
  id?: string;
  field_id?: string;
  name?: string;
  label?: string;
  roles?: string[];
  weight?: number;
}

export interface PreTrialTemplateSettings {
  metrics?: PreTrialMetric[];
  metric_weight?: number;
}

export interface PreTrialData {
  trial: TrialSession | null;
  teamSize: number | null;
  roleNames: string[];
  hasPrimaryRank: boolean;
  templateSettings: PreTrialTemplateSettings | null;
  discordConfig: PreTrialDiscordConfig | null;
  signups: Record<string, unknown>[];
}

export async function getPreTrialData(uniId: number, trialSessionId: number): Promise<PreTrialData> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/pre-trial`, { credentials: 'include' });
  return parseResponse<PreTrialData>(res);
}

export async function startTrial(uniId: number, trialSessionId: number, payload: Record<string, unknown>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/start`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getActiveTrialSession(uniId: number, trialSessionId: number): Promise<Record<string, unknown>> {
  const res = await fetch(`/api/committee/${uniId}/trials/session/${trialSessionId}/active`, { credentials: 'include' });
  return parseResponse<Record<string, unknown>>(res);
}

export async function saveTeams(uniId: number, trialSessionId: number, payload: Record<string, unknown>): Promise<{ success: boolean; createdTeams: any[]; warnings: string[] }> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/save-teams`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean; createdTeams: any[]; warnings: string[] }>(res);
}

export async function summonToStaging(uniId: number, trialSessionId: number, payload: Record<string, unknown>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/summon-to-staging`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getLobbyState(uniId: number, trialSessionId: number): Promise<Record<string, unknown>> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/lobby-state`, { credentials: 'include' });
  return parseResponse<Record<string, unknown>>(res);
}

export async function saveLobbyState(uniId: number, trialSessionId: number, payload: Record<string, unknown>): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/lobby-state`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function regenerateTeams(uniId: number, trialSessionId: number, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/regenerate-teams`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<Record<string, unknown>>(res);
}

export async function advanceToNextRound(uniId: number, trialSessionId: number, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/next-round`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<Record<string, unknown>>(res);
}

export async function finishTrial(uniId: number, trialSessionId: number, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/finish-trial`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<Record<string, unknown>>(res);
}

export async function closeTrialSession(uniId: number, trialSessionId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/close`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

// ─── Discord Trial Channel Setup ─────────────────────────────────────────────

export interface DiscordTrialCategory {
  id: string;
  name: string;
}

export interface DiscordTrialVoiceChannel {
  id: string;
  name: string;
  parentId?: string | null;
}

export async function getDiscordTrialChannels(uniId: number): Promise<DiscordChannelMap> {
  const res = await fetch(`/api/committee/${uniId}/discord/channels`, { credentials: 'include' });
  return parseResponse<DiscordChannelMap>(res);
}

export async function setTrialDiscordCategory(uniId: number, trialSessionId: string, categoryId: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/discord/trials/${trialSessionId}/set-category`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ categoryId }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function createTrialStagingChannel(uniId: number, trialSessionId: string): Promise<{ stagingVoiceId: string }> {
  const res = await fetch(`/api/committee/${uniId}/discord/trials/${trialSessionId}/create-staging`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ stagingVoiceId: string }>(res);
}

export async function addManualSignup(uniId: number, trialSessionId: number, payload: {
  player_name: string;
  player_email?: string | null;
  discord_username?: string | null;
  rank_id?: number | null;
  status?: 'pending' | 'accepted' | 'rejected' | 'waitlist';
  custom_responses?: Record<string, unknown>;
  evaluator_notes?: string | null;
}): Promise<{ success: boolean; signup_id: number }> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/signups/manual`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean; signup_id: number }>(res);
}

export interface TrialDiscordMember {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string;
  already_added: boolean;
  has_platform_account: boolean;
}

export interface TrialDiscordRole {
  id: string;
  name: string;
  color: string;
  position: number;
}

export async function getTrialDiscordRoles(uniId: number, trialSessionId: number): Promise<{ roles: TrialDiscordRole[] }> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/discord-roles`, { credentials: 'include' });
  return parseResponse<{ roles: TrialDiscordRole[] }>(res);
}

export async function searchTrialDiscordMembers(uniId: number, trialSessionId: number, params: { q?: string; roleId?: string | null }): Promise<{ members: TrialDiscordMember[]; total: number; truncated: boolean }> {
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.roleId) query.set('role_id', params.roleId);
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/discord-members?${query.toString()}`, { credentials: 'include' });
  return parseResponse<{ members: TrialDiscordMember[]; total: number; truncated: boolean }>(res);
}

export async function addDiscordSignups(uniId: number, trialSessionId: number, payload: {
  discord_user_ids: string[];
  status?: 'pending' | 'accepted' | 'rejected' | 'waitlist';
  rank_id?: number | null;
  evaluator_notes?: string | null;
}): Promise<{ success: boolean; added: { signup_id: number; discord_user_id: string; player_name: string }[]; skipped: { discord_user_id: string; reason: 'already_added' | 'not_in_server' }[] }> {
  const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/signups/discord`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse(res);
}

export async function setTrialStagingChannel(uniId: number, trialSessionId: string, stagingVoiceId: string): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/discord/trials/${trialSessionId}/set-staging`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stagingVoiceId }),
  });
  return parseResponse<{ success: boolean }>(res);
}

// ─── Meetings ─────────────────────────────────────────────────────────────────

export interface Meeting {
  meeting_id: number;
  series_id: number | null;
  uni_id: number;
  title: string;
  scheduled_at: string;
  started_at: string | null;
  ended_at: string | null;
  status: 'upcoming' | 'in_progress' | 'completed' | 'cancelled';
  voice_channel_id: string | null;
  notify_channel_id: string | null;
  notes: string | null;
  notes_posted: boolean;
  manual_attendees: string[];
  created_by: number | null;
  created_at: string;
  creator_name: string | null;
  creator_username: string | null;
  recurrence: 'once' | 'weekly' | 'biweekly' | 'triweekly' | null;
  invitee_count?: number;
  present_count?: number;
  apology_count?: number;
  absent_count?: number;
  pending_count?: number;
}

export interface MeetingInvitee {
  invitee_id: number;
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  attendance: 'pending' | 'present' | 'apology' | 'absent';
  updated_at: string;
}

export interface MeetingReminder {
  reminder_id: number;
  remind_at: string;
  offset_label: string | null;
  sent: boolean;
  sent_at: string | null;
}

export interface CreateMeetingPayload {
  title: string;
  scheduled_at: string;
  recurrence: 'once' | 'weekly' | 'biweekly' | 'triweekly';
  voice_channel_id?: string | null;
  notify_channel_id?: string | null;
  invitee_user_ids: number[];
  manual_attendees?: string[];
  reminders: { hours_before: number; label: string }[];
}

export async function getMeetings(
  uniId: number,
  status: 'upcoming' | 'past' | 'all' = 'all',
  limit = 50,
  offset = 0
): Promise<{ meetings: Meeting[]; total: number }> {
  const res = await fetch(
    `/api/committee/${uniId}/meetings?status=${status}&limit=${limit}&offset=${offset}`,
    { credentials: 'include' }
  );
  return parseResponse<{ meetings: Meeting[]; total: number }>(res);
}

export async function getMeeting(
  uniId: number,
  meetingId: number
): Promise<{ meeting: Meeting; invitees: MeetingInvitee[]; reminders: MeetingReminder[] }> {
  const res = await fetch(`/api/committee/${uniId}/meetings/${meetingId}`, { credentials: 'include' });
  return parseResponse<{ meeting: Meeting; invitees: MeetingInvitee[]; reminders: MeetingReminder[] }>(res);
}

export async function createMeeting(
  uniId: number,
  payload: CreateMeetingPayload
): Promise<{ success: boolean; meetings: Meeting[]; series_id: number | null }> {
  const res = await fetch(`/api/committee/${uniId}/meetings`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ success: boolean; meetings: Meeting[]; series_id: number | null }>(res);
}

export async function updateMeeting(
  uniId: number,
  meetingId: number,
  data: Partial<Pick<Meeting, 'title' | 'scheduled_at' | 'voice_channel_id' | 'notify_channel_id' | 'notes' | 'started_at' | 'ended_at'>>
): Promise<{ success: boolean; meeting: Meeting }> {
  const res = await fetch(`/api/committee/${uniId}/meetings/${meetingId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return parseResponse<{ success: boolean; meeting: Meeting }>(res);
}

export async function deleteMeeting(uniId: number, meetingId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/meetings/${meetingId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function startMeeting(uniId: number, meetingId: number): Promise<{ success: boolean; meeting: Meeting }> {
  const res = await fetch(`/api/committee/${uniId}/meetings/${meetingId}/start`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean; meeting: Meeting }>(res);
}

export async function endMeeting(uniId: number, meetingId: number): Promise<{ success: boolean; meeting: Meeting }> {
  const res = await fetch(`/api/committee/${uniId}/meetings/${meetingId}/end`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean; meeting: Meeting }>(res);
}

export async function updateAttendance(
  uniId: number,
  meetingId: number,
  userId: number,
  attendance: 'pending' | 'present' | 'apology' | 'absent'
): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/meetings/${meetingId}/invitees/${userId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ attendance }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function addMeetingReminders(
  uniId: number,
  meetingId: number,
  reminders: { hours_before: number; label: string }[]
): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/meetings/${meetingId}/reminders`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reminders }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function postMeetingNotes(uniId: number, meetingId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/meetings/${meetingId}/post-notes`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<{ success: boolean }>(res);
}

export function getMeetingCalendarUrl(uniId: number, meetingId: number): string {
  return `/api/committee/${uniId}/meetings/${meetingId}/calendar.ics`;
}

export function getMeetingMinutesUrl(uniId: number, meetingId: number): string {
  return `/api/committee/${uniId}/meetings/${meetingId}/export.docx`;
}

// ─── Members Portal ───────────────────────────────────────────────────────────

export interface PortalMember {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  university_email: string | null;
  is_alumni: boolean;
  needs_reverification: boolean;
  verified: boolean;
  created_at: string;
  is_primary: boolean;
}

export interface AlumniApplication {
  application_id: number;
  status: 'pending' | 'approved' | 'rejected';
  message: string | null;
  applied_at: string;
  reviewed_at: string | null;
  review_notes: string | null;
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  discord_id: string | null;
  reviewed_by_username: string | null;
  reviewed_by_display_name: string | null;
}

export interface PortalMembersResponse {
  members: PortalMember[];
  total: number;
  page: number;
  limit: number;
}

export async function getPortalMembers(
  uniId: number,
  params: { page?: number; limit?: number; search?: string; filter?: 'all' | 'student' | 'alumni' }
): Promise<PortalMembersResponse> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.search) query.set('search', params.search);
  if (params.filter) query.set('filter', params.filter);
  const qs = query.toString();
  const res = await fetch(`/api/committee/${uniId}/portal-members${qs ? `?${qs}` : ''}`, {
    credentials: 'include',
  });
  return parseResponse(res);
}

export async function removePortalMember(uniId: number, userId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/portal-members/${userId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseResponse(res);
}

export async function markMemberAlumni(uniId: number, userId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/portal-members/${userId}/alumni`, {
    method: 'PATCH',
    credentials: 'include',
  });
  return parseResponse(res);
}

export async function getAlumniApplications(
  uniId: number,
  status: 'pending' | 'approved' | 'rejected' = 'pending'
): Promise<{ applications: AlumniApplication[] }> {
  const res = await fetch(`/api/committee/${uniId}/alumni-applications?status=${status}`, {
    credentials: 'include',
  });
  return parseResponse(res);
}

export async function reviewAlumniApplication(
  uniId: number,
  applicationId: number,
  action: 'approved' | 'rejected',
  reviewNotes?: string
): Promise<{ success: boolean; action: string }> {
  const res = await fetch(`/api/committee/${uniId}/alumni-applications/${applicationId}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, review_notes: reviewNotes || null }),
  });
  return parseResponse(res);
}

// ─── Quick role setup wizard ──────────────────────────────────────────────────

export async function getRoleSetupStatus(uniId: number): Promise<{ show: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/roles/setup-status`, { credentials: 'include' });
  return parseResponse(res);
}

export async function dismissRoleSetup(uniId: number): Promise<{ success: boolean }> {
  const res = await fetch(`/api/committee/${uniId}/roles/setup-dismiss`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse(res);
}

export interface BulkRoleEntry {
  role_name: string;
  role_description?: string;
  role_order?: number;
  permissions?: string[];
}

export async function bulkCreateRoles(uniId: number, roles: BulkRoleEntry[]): Promise<{ created: { role_id: number; role_name: string }[] }> {
  const res = await fetch(`/api/committee/${uniId}/roles/bulk-create`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ roles }),
  });
  return parseResponse(res);
}
