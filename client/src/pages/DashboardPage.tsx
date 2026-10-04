import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import homeTheme from '../config/homeTheme';
import { useAuth } from '../contexts/AuthContext';
import { AuthError } from '../services/api';
import Navbar from '../components/Navbar';
import * as userService from '../services/userService';
import * as publicService from '../services/publicService';
import * as notificationsService from '../services/notificationsService';

// ─── Interfaces ─────────────────────────────────────────────────────────────

interface Team {
  team_id: number;
  team_name: string;
  game_name: string;
  logo_url: string | null;
}

interface Trial {
  trial_session_id: number;
  title: string | null;
  game_name: string;
  game_image_url: string | null;
  signup_deadline: string | null;
  uni_slug: string;
}

interface Event {
  event_id: number;
  title: string;
  event_date: string;
  location: string | null;
  game_name: string | null;
  event_type: string;
  my_rsvp_status: 'going' | 'tentative' | null;
  rsvp_going_count: number;
  rsvp_tentative_count: number;
}

interface Scrim {
  scrim_id: number;
  our_team_name: string;
  opponent_name: string;
  scheduled_at: string;
  game_name: string;
  format: string | null;
}

interface Notification {
  notification_id: number;
  notification_type: string;
  title: string;
  body: string | null;
  link_url: string | null;
  is_read: boolean;
  created_at: string;
}

interface DashboardStats {
  teams_count: number;
  scrims_played: number;
  trials_participated: number;
}

interface DashboardData {
  my_teams: Team[];
  open_trials: Trial[];
  upcoming_events: Event[];
  upcoming_scrims: Scrim[];
  stats: DashboardStats;
  recent_notifications: Notification[];
  uni_slug: string | null;
  uni_id: number | null;
  support_server_invite: string | null;
  in_support_server: boolean;
}

// ─── Utility ─────────────────────────────────────────────────────────────────

function toPath(url: string): string {
  try { return new URL(url).pathname; } catch { return url; }
}

function relativeTime(dateStr: string): string {
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function formatEventDate(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatScrimDate(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ─── Sub-components ──────────────────────────────────────────────────────────

interface StatCardProps {
  label: string;
  value: number | string;
  icon: React.ReactNode;
}

function StatCard({ label, value, icon }: StatCardProps) {
  return (
    <div
      className="flex items-center gap-4 p-4 rounded-xl"
      style={{ backgroundColor: homeTheme.background.secondary, border: `1px solid ${homeTheme.accents.primary}22` }}
    >
      <div
        className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
        style={{ backgroundColor: `${homeTheme.accents.primary}22` }}
      >
        <span style={{ color: homeTheme.accents.primary }}>{icon}</span>
      </div>
      <div>
        <p className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>{value}</p>
        <p className="text-xs font-medium" style={{ color: homeTheme.text.muted }}>{label}</p>
      </div>
    </div>
  );
}

interface SectionCardProps {
  title: string;
  icon: React.ReactNode;
  children?: React.ReactNode;
  empty?: boolean;
  emptyText?: string;
}

function SectionCard({ title, icon, children, empty, emptyText }: SectionCardProps) {
  return (
    <div
      className="rounded-xl overflow-hidden"
      style={{ backgroundColor: homeTheme.background.secondary, border: `1px solid ${homeTheme.accents.primary}22` }}
    >
      <div
        className="flex items-center gap-2 px-5 py-4 border-b"
        style={{ borderColor: `${homeTheme.accents.primary}22` }}
      >
        <span style={{ color: homeTheme.accents.primary }}>{icon}</span>
        <h2 className="font-semibold text-sm uppercase tracking-wide" style={{ color: homeTheme.text.secondary }}>{title}</h2>
      </div>
      {empty ? (
        <p className="px-5 py-6 text-sm text-center" style={{ color: homeTheme.text.muted }}>{emptyText}</p>
      ) : (
        <div className="divide-y" style={{ borderColor: `${homeTheme.accents.primary}11` }}>
          {children}
        </div>
      )}
    </div>
  );
}

interface SkeletonLineProps {
  w?: string;
  h?: string;
}

function SkeletonLine({ w = 'w-full', h = 'h-4' }: SkeletonLineProps) {
  return (
    <div
      className={`${w} ${h} rounded animate-pulse`}
      style={{ backgroundColor: `${homeTheme.accents.primary}11` }}
    />
  );
}

// ─── RSVP Button pair ────────────────────────────────────────────────────────

interface RsvpButtonsProps {
  event: Event;
  uniSlug: string;
  currentStatus: 'going' | 'tentative' | null;
  onRsvp: (event: Event, status: 'going' | 'tentative') => void;
  loading: boolean;
}

function RsvpButtons({ event, uniSlug, currentStatus, onRsvp, loading }: RsvpButtonsProps) {
  const isFuture = new Date(event.event_date) > new Date();
  if (!isFuture || !uniSlug) return null;

  const btnStyle = (status: 'going' | 'tentative') => ({
    backgroundColor: currentStatus === status ? `${homeTheme.accents.primary}33` : `${homeTheme.accents.primary}11`,
    color: currentStatus === status ? homeTheme.accents.primary : homeTheme.text.muted,
    border: `1px solid ${currentStatus === status ? homeTheme.accents.primary : `${homeTheme.accents.primary}22`}`,
  });

  return (
    <div className="flex gap-2 mt-2 flex-wrap">
      <button
        onClick={() => onRsvp(event, 'going')}
        disabled={loading}
        className="px-3 py-1 rounded-lg text-xs font-medium transition-all"
        style={btnStyle('going')}
      >
        Going {event.rsvp_going_count > 0 ? `(${event.rsvp_going_count})` : ''}
      </button>
      <button
        onClick={() => onRsvp(event, 'tentative')}
        disabled={loading}
        className="px-3 py-1 rounded-lg text-xs font-medium transition-all"
        style={btnStyle('tentative')}
      >
        Interested {event.rsvp_tentative_count > 0 ? `(${event.rsvp_tentative_count})` : ''}
      </button>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [uniDisabled, setUniDisabled] = useState(false);
  const [discordBannerDismissed, setDiscordBannerDismissed] = useState(
    () => localStorage.getItem('support_server_banner_dismissed') === 'true'
  );

  // RSVP local state overrides (eventId → status | null)
  const [rsvpOverrides, setRsvpOverrides] = useState<Record<number, 'going' | 'tentative' | null>>({});
  const [rsvpLoadingMap, setRsvpLoadingMap] = useState<Record<number, boolean>>({});

  // Notification mark-read
  const [readIds, setReadIds] = useState<Set<number>>(new Set());

  // Redirect if not authenticated once auth check resolves
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      navigate('/');
    }
  }, [authLoading, isAuthenticated, navigate]);

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true);
      const data = await userService.getDashboard();
      setData(data as unknown as DashboardData);
    } catch (e: unknown) {
      if (e instanceof AuthError && e.message === 'university_disabled') {
        setUniDisabled(true);
      } else {
        setError(e instanceof Error ? e.message : 'Failed to load dashboard');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) fetchDashboard();
  }, [isAuthenticated, fetchDashboard]);

  // ── RSVP ──────────────────────────────────────────────────────────────────
  const handleRsvp = async (event: Event, newStatus: 'going' | 'tentative') => {
    const eventId = event.event_id;
    const current = rsvpOverrides.hasOwnProperty(eventId)
      ? rsvpOverrides[eventId]
      : event.my_rsvp_status;

    setRsvpLoadingMap(m => ({ ...m, [eventId]: true }));

    try {
      if (current === newStatus) {
        // Un-RSVP
        if (data?.uni_slug) {
          await publicService.rsvpEvent(data.uni_slug, eventId, null);
          setRsvpOverrides(o => ({ ...o, [eventId]: null }));
        }
      } else {
        if (data?.uni_slug) {
          await publicService.rsvpEvent(data.uni_slug, eventId, newStatus);
          setRsvpOverrides(o => ({ ...o, [eventId]: newStatus }));
        }
      }
    } catch {
      // Non-fatal - keep UI consistent
    } finally {
      setRsvpLoadingMap(m => ({ ...m, [eventId]: false }));
    }
  };

  // ── Mark notification read ────────────────────────────────────────────────
  const markNotifRead = async (notifId: number) => {
    setReadIds(s => new Set([...s, notifId]));
    try {
      await notificationsService.markNotificationsRead([notifId]);
    } catch {
      // Non-fatal
    }
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  if (authLoading || (!data && loading)) {
    return (
      <div className="min-h-screen" style={{ backgroundColor: homeTheme.background.primary }}>
        <Navbar />
        <div className="max-w-6xl mx-auto px-4 pb-12 space-y-6" style={{ paddingTop: 'var(--navbar-height, 96px)' }}>
          <SkeletonLine w="w-48" h="h-8" />
          <div className="grid grid-cols-3 gap-4">
            <SkeletonLine h="h-20" />
            <SkeletonLine h="h-20" />
            <SkeletonLine h="h-20" />
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            <div className="md:col-span-2 space-y-4">
              <SkeletonLine h="h-40" />
              <SkeletonLine h="h-40" />
            </div>
            <div className="space-y-4">
              <SkeletonLine h="h-40" />
              <SkeletonLine h="h-40" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (uniDisabled) {
    return (
      <div className="min-h-screen" style={{ backgroundColor: homeTheme.background.primary }}>
        <Navbar />
        <div className="max-w-lg mx-auto px-4 pt-32 text-center">
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-5"
            style={{ backgroundColor: 'rgba(239,68,68,0.15)' }}
          >
            <svg className="w-8 h-8" fill="none" stroke="#ef4444" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
            </svg>
          </div>
          <p className="text-xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
            Dashboard Unavailable
          </p>
          <p className="text-sm" style={{ color: homeTheme.text.muted }}>
            Your university has been disabled on this platform. Please contact your society committee or a platform administrator for more information.
          </p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen" style={{ backgroundColor: homeTheme.background.primary }}>
        <Navbar />
        <div className="max-w-lg mx-auto px-4 pt-32 text-center">
          <p className="font-semibold mb-2" style={{ color: '#f87171' }}>
            Failed to load dashboard
          </p>
          <p className="text-sm mb-6" style={{ color: homeTheme.text.muted }}>{error}</p>
          <button
            onClick={fetchDashboard}
            className="px-5 py-2 rounded-lg text-sm font-medium"
            style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const { my_teams, open_trials, upcoming_events, upcoming_scrims, stats, recent_notifications, uni_slug,
          support_server_invite, in_support_server } = data;
  const unreadNotifs = recent_notifications.filter(n => !readIds.has(n.notification_id));

  const showDiscordBanner = !!support_server_invite && !in_support_server && !discordBannerDismissed;

  const dismissDiscordBanner = () => {
    localStorage.setItem('support_server_banner_dismissed', 'true');
    setDiscordBannerDismissed(true);
  };

  return (
    <div className="min-h-screen" style={{ backgroundColor: homeTheme.background.primary }}>
      <Navbar />

      {/* Page header */}
      <div
        className="border-b"
        style={{
          background: `linear-gradient(135deg, ${homeTheme.background.secondary} 0%, ${homeTheme.background.primary} 100%)`,
          borderColor: `${homeTheme.accents.primary}22`,
        }}
      >
        <div className="max-w-6xl mx-auto px-4 pb-8" style={{ paddingTop: 'var(--navbar-height, 96px)' }}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold" style={{ color: homeTheme.text.primary }}>Dashboard</h1>
              <p className="mt-1 text-sm" style={{ color: homeTheme.text.muted }}>
                Welcome back, <span style={{ color: homeTheme.text.primary }}>{user?.display_name || user?.username}</span>
              </p>
            </div>
            <div className="flex gap-2 flex-wrap">
              {user?.username && (
                <Link
                  to={`/user/${user.username}`}
                  className="px-4 py-2 rounded-lg text-sm font-medium transition-all"
                  style={{
                    backgroundColor: `${homeTheme.accents.primary}22`,
                    color: homeTheme.accents.primary,
                    border: `1px solid ${homeTheme.accents.primary}44`,
                  }}
                >
                  Edit Profile
                </Link>
              )}
              <Link
                to="/settings"
                className="px-4 py-2 rounded-lg text-sm font-medium transition-all"
                style={{
                  backgroundColor: homeTheme.background.secondary,
                  color: homeTheme.text.secondary,
                  border: `1px solid ${homeTheme.accents.primary}22`,
                }}
              >
                Settings
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">

        {/* Stats row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            label="Teams"
            value={stats.teams_count}
            icon={
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            }
          />
          <StatCard
            label="Scrims Played"
            value={stats.scrims_played}
            icon={
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            }
          />
          <StatCard
            label="Trials Entered"
            value={stats.trials_participated}
            icon={
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
              </svg>
            }
          />
        </div>

        {/* Discord support server banner */}
        {showDiscordBanner && (
          <div
            className="flex items-center gap-4 p-4 rounded-xl"
            style={{
              backgroundColor: '#5865f211',
              border: '1px solid #5865f244',
            }}
          >
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: '#5865f222' }}
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="#5865f2" aria-hidden="true">
                <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.015.043.03.056a19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>
                Join the community Discord
              </p>
              <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                Connect with other esport society members, get support, and stay up to date.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={support_server_invite}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                style={{ backgroundColor: '#5865f2', color: '#fff' }}
              >
                Join Server
              </a>
              <button
                onClick={dismissDiscordBanner}
                className="p-1.5 rounded-lg"
                style={{ color: homeTheme.text.muted, backgroundColor: `${homeTheme.accents.primary}11` }}
                aria-label="Dismiss"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Main content grid */}
        <div className="grid md:grid-cols-3 gap-6">

          {/* Left column (wider) */}
          <div className="md:col-span-2 space-y-6">

            {/* Notifications */}
            {unreadNotifs.length > 0 && (
              <SectionCard
                title="Notifications"
                icon={
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                }
              >
                {unreadNotifs.map(n => (
                  <div
                    key={n.notification_id}
                    className="flex items-start gap-3 px-5 py-4 transition-colors"
                    style={{ backgroundColor: `${homeTheme.accents.primary}08` }}
                  >
                    <div
                      className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                      style={{ backgroundColor: homeTheme.accents.primary }}
                    />
                    <div className="flex-1 min-w-0">
                      {n.link_url ? (
                        <Link
                          to={toPath(n.link_url!)}
                          onClick={() => markNotifRead(n.notification_id)}
                          className="text-sm font-medium hover:underline"
                          style={{ color: homeTheme.text.primary }}
                        >
                          {n.title}
                        </Link>
                      ) : (
                        <p className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>{n.title}</p>
                      )}
                      <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>{n.body}</p>
                      <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>{relativeTime(n.created_at)}</p>
                    </div>
                    <button
                      onClick={() => markNotifRead(n.notification_id)}
                      className="text-xs shrink-0 px-2 py-1 rounded-lg transition-all"
                      style={{ color: homeTheme.text.muted, backgroundColor: `${homeTheme.accents.primary}11` }}
                    >
                      Dismiss
                    </button>
                  </div>
                ))}
              </SectionCard>
            )}

            {/* Upcoming Events */}
            <SectionCard
              title="Upcoming Events"
              icon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              }
              empty={upcoming_events.length === 0}
              emptyText="No upcoming events at your university."
            >
              {upcoming_events.map(event => {
                const rsvpStatus = rsvpOverrides.hasOwnProperty(event.event_id)
                  ? rsvpOverrides[event.event_id]
                  : event.my_rsvp_status;
                return (
                  <div key={event.event_id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-sm" style={{ color: homeTheme.text.primary }}>{event.title}</p>
                        <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                          {formatEventDate(event.event_date)}
                          {event.location && ` · ${event.location}`}
                        </p>
                        {event.game_name && (
                          <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>{event.game_name}</p>
                        )}
                      </div>
                      <span
                        className="text-xs px-2 py-0.5 rounded-full font-medium shrink-0"
                        style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                      >
                        {event.event_type}
                      </span>
                    </div>
                    {uni_slug && (
                      <RsvpButtons
                        event={event}
                        uniSlug={uni_slug}
                        currentStatus={rsvpStatus as 'going' | 'tentative' | null}
                        onRsvp={handleRsvp}
                        loading={!!rsvpLoadingMap[event.event_id]}
                      />
                    )}
                  </div>
                );
              })}
            </SectionCard>

            {/* Upcoming Scrims */}
            <SectionCard
              title="Upcoming Scrims"
              icon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              }
              empty={upcoming_scrims.length === 0}
              emptyText="No confirmed scrims in the next 30 days."
            >
              {upcoming_scrims.map(scrim => (
                <div key={scrim.scrim_id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
                  <div className="min-w-0">
                    <p className="font-medium text-sm" style={{ color: homeTheme.text.primary }}>
                      {scrim.our_team_name}
                      <span className="mx-2 font-normal" style={{ color: homeTheme.text.muted }}>vs</span>
                      {scrim.opponent_name}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                      {formatScrimDate(scrim.scheduled_at)} · {scrim.game_name}
                      {scrim.format && ` · ${scrim.format}`}
                    </p>
                  </div>
                  <span
                    className="text-xs px-2 py-0.5 rounded-full font-medium shrink-0"
                    style={{ backgroundColor: '#10b98122', color: '#10b981' }}
                  >
                    Accepted
                  </span>
                </div>
              ))}
            </SectionCard>

          </div>

          {/* Right column */}
          <div className="space-y-6">

            {/* My Teams */}
            <SectionCard
              title="My Teams"
              icon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              }
              empty={my_teams.length === 0}
              emptyText="You are not on any teams yet."
            >
              {my_teams.map(team => (
                <Link
                  key={team.team_id}
                  to={`/team/${team.team_id}`}
                  className="flex items-center gap-3 px-5 py-4 transition-colors hover:opacity-80"
                >
                  {team.logo_url ? (
                    <img src={team.logo_url} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" />
                  ) : (
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-sm font-bold"
                      style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                    >
                      {team.team_name.charAt(0)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate" style={{ color: homeTheme.text.primary }}>{team.team_name}</p>
                    <p className="text-xs" style={{ color: homeTheme.text.muted }}>{team.game_name}</p>
                  </div>
                </Link>
              ))}
            </SectionCard>

            {/* Open Trials */}
            <SectionCard
              title="Open Trials"
              icon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                </svg>
              }
              empty={open_trials.length === 0}
              emptyText={data.uni_id ? 'No open trials at your university.' : 'Join a university to see open trials.'}
            >
              {open_trials.map(trial => (
                <Link
                  key={trial.trial_session_id}
                  to={`/university/${trial.uni_slug}/${encodeURIComponent(trial.game_name.toLowerCase().replace(/ /g, '-'))}/trials`}
                  className="flex items-center gap-3 px-5 py-4 transition-colors hover:opacity-80"
                >
                  {trial.game_image_url ? (
                    <img src={trial.game_image_url} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" />
                  ) : (
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${homeTheme.accents.primary}22` }}
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.accents.primary }}>
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                      </svg>
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm truncate" style={{ color: homeTheme.text.primary }}>
                      {trial.title || trial.game_name}
                    </p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {trial.game_image_url && (
                        <img src={trial.game_image_url} alt="" className="w-3.5 h-3.5 rounded object-cover shrink-0" />
                      )}
                      <p className="text-xs truncate" style={{ color: homeTheme.text.muted }}>
                        {trial.game_name}
                        {trial.signup_deadline && (
                          <span className="ml-1.5">
                            &middot; Deadline: {formatEventDate(trial.signup_deadline)}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                </Link>
              ))}
            </SectionCard>

          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
