import { parseResponse } from './api';

export interface AuthUser {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_admin: boolean;
  uni_id: number | null;
  url_slug: string | null;
  active_uni_id: number | null;
  is_verified: boolean;
}

export interface AuthUserResponse {
  user: AuthUser;
}

export interface OpenUniversity {
  uni_id: number;
  uni_name: string;
  society_name: string | null;
  university_email_domain: string;
}

export interface OpenUniversitiesResponse {
  universities: OpenUniversity[];
}

export interface VerifyCodeResponse {
  success: boolean;
  message?: string;
  university?: string;
  user?: {
    university_email?: string;
    uni_id?: number;
    [key: string]: unknown;
  };
}

export interface JoinUniversityResponse {
  success: boolean;
  message?: string;
}

export interface DiscordGuild {
  id: string;
  name: string;
  icon: string | null;
}

export interface DiscordGuildsResponse {
  guilds: DiscordGuild[];
}

export async function getAuthUser(): Promise<AuthUserResponse | null> {
  const res = await fetch('/api/auth/user', { credentials: 'include' });
  return parseResponse<AuthUserResponse>(res);
}

export async function getAuthMe(): Promise<AuthUser | null> {
  const res = await fetch('/api/auth/me', { credentials: 'include' });
  return parseResponse<AuthUser>(res);
}

export async function logout(): Promise<void> {
  const res = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
  });
  return parseResponse<void>(res);
}

export async function getOpenUniversities(): Promise<OpenUniversitiesResponse> {
  const res = await fetch('/api/auth/open-universities');
  return parseResponse<OpenUniversitiesResponse>(res);
}

export class UniversityNotFoundError extends Error {
  constructor(domain: string) {
    super(`No university with the email domain "@${domain}" is registered on this platform.`);
    this.name = 'UniversityNotFoundError';
  }
}

export class RateLimitError extends Error {
  retryAfter: number;
  constructor(retryAfter: number) {
    super(`Too many requests - please wait ${retryAfter}s before trying again`);
    this.name = 'RateLimitError';
    this.retryAfter = retryAfter;
  }
}

export async function sendVerificationCode(
  universityEmail: string,
  personalEmail?: string | null,
): Promise<{ message: string; university?: string }> {
  const res = await fetch('/api/auth/send-verification-code', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ universityEmail, personalEmail: personalEmail || null }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (data.errorType === 'UNIVERSITY_NOT_FOUND') {
      const domain = universityEmail.split('@')[1] || universityEmail;
      throw new UniversityNotFoundError(domain);
    }
    if (res.status === 429 && data.retryAfter) {
      throw new RateLimitError(data.retryAfter);
    }
    throw new Error(data.error || 'Failed to send verification code');
  }
  return res.json();
}

export async function verifyCode(code: string): Promise<VerifyCodeResponse> {
  const res = await fetch('/api/auth/verify-code', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return parseResponse<VerifyCodeResponse>(res);
}

export async function joinOpenUniversity(uni_id: number, personal_email: string): Promise<JoinUniversityResponse> {
  const res = await fetch('/api/auth/join-open-university', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uni_id, personal_email }),
  });
  return parseResponse<JoinUniversityResponse>(res);
}

export async function getDiscordGuilds(): Promise<DiscordGuildsResponse> {
  const res = await fetch('/api/auth/discord-guilds', { credentials: 'include' });
  return parseResponse<DiscordGuildsResponse>(res);
}

export function initiateDiscordLogin(): void {
  window.location.href = '/api/auth/discord';
}

// ─── Alumni Application ───────────────────────────────────────────────────────

export interface UniversityListItem {
  uni_id: number;
  uni_name: string;
  email_domain: string;
  email_domains?: string[];
  logo_url: string | null;
}

export async function getUniversitiesList(): Promise<{ universities: UniversityListItem[] }> {
  const res = await fetch('/api/auth/universities-list', { credentials: 'include' });
  return parseResponse<{ universities: UniversityListItem[] }>(res);
}

export async function submitAlumniApplication(
  uni_id: number,
  message?: string
): Promise<{ success: boolean; university: string }> {
  const res = await fetch('/api/auth/alumni-apply', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uni_id, message: message || null }),
  });
  return parseResponse<{ success: boolean; university: string }>(res);
}
