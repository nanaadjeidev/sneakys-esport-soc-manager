import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import homeTheme from '../config/homeTheme';
import * as settingsService from '../services/settingsService';
import * as notificationsService from '../services/notificationsService';
import * as authService from '../services/authService';

// ─── Notification config ────────────────────────────────────────────────────

const NOTIF_GROUPS = [
  {
    label: 'Teams',
    items: [
      { key: 'team_invites',  label: 'Team invitations' },
      { key: 'team_added',    label: 'Added to a team' },
    ],
  },
  {
    label: 'Matches & Scrims',
    items: [
      { key: 'scrim_challenge',    label: 'Scrim / exhibition challenges' },
      { key: 'scrim_start_request', label: 'Match start requests' },
      { key: 'match_results',      label: 'Match results' },
      { key: 'scrim_result',       label: 'Scrim / exhibition results' },
    ],
  },
  {
    label: 'Trials',
    items: [
      { key: 'trial_updates',             label: 'Trial session updates' },
      { key: 'trial_signup_confirmation', label: 'Trial signup confirmations' },
    ],
  },
  {
    label: 'Committee & Tasks',
    items: [
      { key: 'announcements',      label: 'University announcements' },
      { key: 'committee_position', label: 'Committee role changes' },
      { key: 'task_assigned',      label: 'Task assigned to you' },
    ],
  },
  {
    label: 'Events',
    items: [
      { key: 'event_rsvp_update', label: 'Event RSVP confirmations' },
      { key: 'event_reminder',    label: 'Event reminders' },
    ],
  },
  {
    label: 'Welfare & Reports',
    items: [
      { key: 'welfare_ticket_assigned', label: 'Welfare ticket assigned to you' },
      { key: 'report_received',         label: 'Report submission confirmation' },
    ],
  },
];

const ALL_KEYS = NOTIF_GROUPS.flatMap(g => g.items.map(i => i.key));

const DEFAULT_PREFS: Record<string, boolean> = Object.fromEntries(ALL_KEYS.map(k => [k, true]));

// ─── Small components ────────────────────────────────────────────────────────

interface ToggleProps {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  'aria-label'?: string;
}

const Toggle = ({ checked, onChange, disabled = false, 'aria-label': ariaLabel }: ToggleProps) => (
  <button
    type="button"
    onClick={() => !disabled && onChange(!checked)}
    aria-label={ariaLabel}
    className={`w-8 h-[18px] rounded-full relative flex-shrink-0 transition-colors ${
      disabled ? 'cursor-not-allowed opacity-30' : 'cursor-pointer'
    }`}
    style={{
      backgroundColor: disabled
        ? 'rgba(255,255,255,0.15)'
        : checked
          ? '#6366f1'
          : 'rgba(255,255,255,0.15)',
    }}
  >
    <div
      className="absolute top-0.5 w-[14px] h-[14px] rounded-full bg-white shadow transition-all"
      style={{ left: checked && !disabled ? '17px' : '2px' }}
    />
  </button>
);

interface CardProps { title: string; children: React.ReactNode; id?: string; }

const Card = ({ title, children, id }: CardProps) => (
  <div
    id={id}
    className="rounded-2xl p-6 space-y-4"
    style={{ backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border)' }}
  >
    <h2 className="text-base font-semibold" style={{ color: homeTheme.text.primary }}>{title}</h2>
    {children}
  </div>
);

interface FeedbackProps { ok: boolean; msg: string; }

const Feedback = ({ ok, msg }: FeedbackProps) => {
  if (!msg) return null;
  return <p className="text-sm mt-1" style={{ color: ok ? '#4ade80' : '#f87171' }}>{msg}</p>;
};

interface InfoBannerProps { icon: React.ReactNode; children: React.ReactNode; color?: 'indigo' | 'amber' | 'red' | 'green'; }

const InfoBanner = ({ icon, children, color = 'indigo' }: InfoBannerProps) => {
  const colors = {
    indigo: { bg: 'rgba(99,102,241,0.08)', border: 'rgba(99,102,241,0.25)', text: '#a5b4fc' },
    amber:  { bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.25)', text: '#fbbf24' },
    red:    { bg: 'rgba(239,68,68,0.08)',  border: 'rgba(239,68,68,0.25)',  text: '#f87171' },
    green:  { bg: 'rgba(74,222,128,0.08)', border: 'rgba(74,222,128,0.25)', text: '#4ade80' },
  }[color];
  return (
    <div
      className="flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm"
      style={{ backgroundColor: colors.bg, border: `1px solid ${colors.border}`, color: colors.text }}
    >
      {icon}
      <span>{children}</span>
    </div>
  );
};

interface SaveState { saving: boolean; saved: boolean; }

const SaveIndicator = ({ saving, saved }: SaveState) => {
  if (saving) return (
    <span className="text-xs flex items-center gap-1" style={{ color: homeTheme.text.muted }}>
      <div className="w-3 h-3 rounded-full border border-indigo-400 border-t-transparent animate-spin" />
      Saving…
    </span>
  );
  if (saved) return (
    <span className="text-xs flex items-center gap-1 text-green-400">
      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
      </svg>
      Saved
    </span>
  );
  return null;
};

const inputCls = 'w-full px-3 py-2 rounded-lg border focus:outline-none focus:border-indigo-400 text-sm placeholder-gray-400';
const inputStyle = { backgroundColor: 'var(--bg-tertiary)', borderColor: 'var(--border)', color: 'var(--text-primary)' };

// ─── Channel header icons ────────────────────────────────────────────────────

const EmailIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

const PushIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
  </svg>
);

const DiscordIcon = () => (
  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
    <path d="M20.317 4.37a19.791 19.791 0 00-4.885-1.515.074.074 0 00-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 00-5.487 0 12.64 12.64 0 00-.617-1.25.077.077 0 00-.079-.037A19.736 19.736 0 003.677 4.37a.07.07 0 00-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 00.031.057 19.9 19.9 0 005.993 3.03.078.078 0 00.084-.028 14.09 14.09 0 001.226-1.994.076.076 0 00-.041-.106 13.107 13.107 0 01-1.872-.892.077.077 0 01-.008-.128 10.2 10.2 0 00.372-.292.074.074 0 01.077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 01.078.01c.12.098.246.198.373.292a.077.077 0 01-.006.127 12.299 12.299 0 01-1.873.892.077.077 0 00-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 00.084.028 19.839 19.839 0 006.002-3.03.077.077 0 00.032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 00-.031-.03z" />
  </svg>
);

// ─── Main page ───────────────────────────────────────────────────────────────

type Settings = settingsService.UserSettings & {
  hide_from_member_list?: boolean;
  notification_preferences?: Record<string, boolean>;
  push_preferences?: Record<string, boolean>;
  discord_preferences?: Record<string, boolean>;
  university_email?: string;
  uni_name?: string;
  verified?: boolean;
};

type OpenUniversity = authService.OpenUniversity;

const SettingsPage = () => {
  const { user, isAuthenticated, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);

  // Personal email
  const [personalEmail, setPersonalEmail] = useState('');
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{ ok: boolean; msg: string }>({ ok: false, msg: '' });

  // Privacy
  const [hideFromMemberList, setHideFromMemberList] = useState(false);
  const [privacySaving, setPrivacySaving] = useState(false);
  const [privacyFeedback, setPrivacyFeedback] = useState<{ ok: boolean; msg: string }>({ ok: false, msg: '' });

  // University verification
  const [verifyStage, setVerifyStage] = useState<'idle' | 'code_sent' | 'success'>('idle');
  const [uniEmail, setUniEmail] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [uniSaving, setUniSaving] = useState(false);
  const [uniFeedback, setUniFeedback] = useState<{ ok: boolean; msg: string }>({ ok: false, msg: '' });

  // Active university (dual enrollment)
  const [activeUniSaving, setActiveUniSaving] = useState(false);
  const [activeUniFeedback, setActiveUniFeedback] = useState<{ ok: boolean; msg: string }>({ ok: false, msg: '' });

  // Open enrollment
  const [openUniversities, setOpenUniversities] = useState<OpenUniversity[]>([]);
  const [testerEmail, setTesterEmail] = useState('');
  const [testerSaving, setTesterSaving] = useState(false);
  const [testerFeedback, setTesterFeedback] = useState<{ ok: boolean; msg: string }>({ ok: false, msg: '' });

  // Push subscription
  const [pushSupported, setPushSupported] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<{ ok: boolean; msg: string }>({ ok: false, msg: '' });

  // Unified notification preferences - one object per channel
  const [emailPrefs,   setEmailPrefs]   = useState<Record<string, boolean>>(DEFAULT_PREFS);
  const [pushPrefs,    setPushPrefs]     = useState<Record<string, boolean>>(DEFAULT_PREFS);
  const [discordPrefs, setDiscordPrefs] = useState<Record<string, boolean>>(DEFAULT_PREFS);

  // Save-state per channel
  const [emailSaveState,   setEmailSaveState]   = useState<SaveState>({ saving: false, saved: false });
  const [pushSaveState,    setPushSaveState]     = useState<SaveState>({ saving: false, saved: false });
  const [discordSaveState, setDiscordSaveState] = useState<SaveState>({ saving: false, saved: false });

  // Collapsible notification groups (collapsed = in this set)
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const toggleGroup = (label: string) =>
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      next.has(label) ? next.delete(label) : next.add(label);
      return next;
    });

  // Data export
  const [exportLoading, setExportLoading] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<{ ok: boolean; msg: string }>({ ok: false, msg: '' });

  // Delete account
  const [deleteStage, setDeleteStage] = useState<'idle' | 'confirm'>('idle');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const uniSectionRef = useRef<HTMLDivElement>(null);

  // Scroll to + briefly highlight the notifications section when arriving via email link.
  // Must depend on isLoading - the element doesn't exist while the loading spinner is shown.
  useEffect(() => {
    if (isLoading) return;
    if (window.location.hash !== '#email-notifications') return;
    const el = document.getElementById('email-notifications');
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.style.transition = 'box-shadow 0.3s ease';
    el.style.boxShadow = `0 0 0 2px ${homeTheme.accents.primary}88`;
    const t = setTimeout(() => { el.style.boxShadow = ''; }, 2000);
    return () => clearTimeout(t);
  }, [isLoading]);
  const emailSaveTimer   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushSaveTimer    = useRef<ReturnType<typeof setTimeout> | null>(null);
  const discordSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isAuthenticated) { navigate('/'); return; }
    setIsLoading(true);
    setError(null);
    settingsService.getSettings()
      .then(d => {
        if (!d) return;
        setSettings(d as Settings);
        setPersonalEmail(d.personal_email || '');
        setHideFromMemberList(!!(d as Settings).hide_from_member_list);
        setEmailPrefs({ ...DEFAULT_PREFS, ...((d as Settings).notification_preferences || {}) });
        setPushPrefs({ ...DEFAULT_PREFS, ...((d as Settings).push_preferences || {}) });
        setDiscordPrefs({ ...DEFAULT_PREFS, ...((d as Settings).discord_preferences || {}) });
        if (!d.uni_id) {
          setTimeout(() => uniSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
        }
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Failed to load settings');
      })
      .finally(() => setIsLoading(false));
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    authService.getOpenUniversities()
      .then(d => setOpenUniversities(d.universities || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    setPushSupported(true);
    navigator.serviceWorker.register('/sw.js').then(async (reg) => {
      const existing = await reg.pushManager.getSubscription();
      setPushEnabled(!!existing);
    }).catch(() => {});
  }, [isAuthenticated]);

  // ── Auto-save helpers (debounced per channel) ──────────────────────────────

  const scheduleSave = useCallback((channel: 'email' | 'push' | 'discord', prefs: Record<string, boolean>) => {
    const timerRef = { email: emailSaveTimer, push: pushSaveTimer, discord: discordSaveTimer }[channel];
    const setSaveState = { email: setEmailSaveState, push: setPushSaveState, discord: setDiscordSaveState }[channel];
    const saveFn = {
      email:   (p: Record<string, boolean>) => settingsService.updateEmailNotificationPreferences(p),
      push:    (p: Record<string, boolean>) => settingsService.updatePushNotificationPreferences(p),
      discord: (p: Record<string, boolean>) => settingsService.updateDiscordNotificationPreferences(p),
    }[channel];

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      setSaveState({ saving: true, saved: false });
      try {
        await saveFn(prefs);
        setSaveState({ saving: false, saved: true });
        setTimeout(() => setSaveState({ saving: false, saved: false }), 2500);
      } catch {
        setSaveState({ saving: false, saved: false });
      }
    }, 600);
  }, []);

  const toggleEmail = useCallback((key: string, val: boolean) => {
    setEmailPrefs(prev => {
      const next = { ...prev, [key]: val };
      scheduleSave('email', next);
      return next;
    });
  }, [scheduleSave]);

  const togglePush = useCallback((key: string, val: boolean) => {
    setPushPrefs(prev => {
      const next = { ...prev, [key]: val };
      scheduleSave('push', next);
      return next;
    });
  }, [scheduleSave]);

  const toggleDiscord = useCallback((key: string, val: boolean) => {
    setDiscordPrefs(prev => {
      const next = { ...prev, [key]: val };
      scheduleSave('discord', next);
      return next;
    });
  }, [scheduleSave]);

  // ── Save personal email ────────────────────────────────────────────────────

  const savePersonalEmail = async () => {
    setEmailSaving(true);
    setEmailFeedback({ ok: false, msg: '' });
    try {
      await settingsService.updatePersonalEmail(personalEmail);
      setEmailFeedback({ ok: true, msg: 'Email saved.' });
      setSettings(prev => prev ? { ...prev, personal_email: personalEmail } : prev);
    } catch (e) {
      setEmailFeedback({ ok: false, msg: e instanceof Error ? e.message : 'Failed' });
    } finally {
      setEmailSaving(false);
    }
  };

  // ── Toggle push subscription ───────────────────────────────────────────────

  const handleTogglePushSubscription = async () => {
    setPushLoading(true);
    setPushFeedback({ ok: false, msg: '' });
    try {
      const reg = await navigator.serviceWorker.ready;
      if (pushEnabled) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await notificationsService.deletePushSubscription(sub.endpoint);
          await sub.unsubscribe();
        }
        setPushEnabled(false);
        setPushFeedback({ ok: true, msg: 'Push notifications disabled.' });
      } else {
        const { public_key } = await notificationsService.getPushSubscriptionKey();
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') throw new Error('Notification permission denied');
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: public_key });
        const json = sub.toJSON();
        await notificationsService.createPushSubscription({
          endpoint: json.endpoint!,
          keys: json.keys as Record<string, string>,
        });
        setPushEnabled(true);
        setPushFeedback({ ok: true, msg: 'Push notifications enabled.' });
      }
    } catch (e) {
      setPushFeedback({ ok: false, msg: e instanceof Error ? e.message : 'Failed' });
    } finally {
      setPushLoading(false);
    }
  };

  // ── Save privacy ───────────────────────────────────────────────────────────

  const savePrivacy = async () => {
    setPrivacySaving(true);
    setPrivacyFeedback({ ok: false, msg: '' });
    try {
      await settingsService.updateHideFromMemberList(hideFromMemberList);
      setPrivacyFeedback({ ok: true, msg: 'Privacy settings saved.' });
    } catch (e) {
      setPrivacyFeedback({ ok: false, msg: e instanceof Error ? e.message : 'Failed' });
    } finally {
      setPrivacySaving(false);
    }
  };

  const handleDataExport = async () => {
    setExportLoading(true);
    setExportFeedback({ ok: false, msg: '' });
    try {
      await settingsService.downloadDataExport();
      setExportFeedback({ ok: true, msg: 'Your data has been downloaded.' });
    } catch (e) {
      setExportFeedback({ ok: false, msg: e instanceof Error ? e.message : 'Failed to export data' });
    } finally {
      setExportLoading(false);
    }
  };

  // ── University verification ────────────────────────────────────────────────

  const sendVerificationCode = async () => {
    if (!uniEmail.trim()) return;
    setUniSaving(true);
    setUniFeedback({ ok: false, msg: '' });
    try {
      await authService.sendVerificationCode(uniEmail);
      setVerifyStage('code_sent');
      setUniFeedback({ ok: true, msg: `Code sent to ${uniEmail}. Check your inbox (and spam folder).` });
    } catch (e) {
      setUniFeedback({ ok: false, msg: e instanceof Error ? e.message : 'Failed to send code' });
    } finally {
      setUniSaving(false);
    }
  };

  const submitVerificationCode = async () => {
    if (!verifyCode.trim()) return;
    setUniSaving(true);
    setUniFeedback({ ok: false, msg: '' });
    try {
      const data = await authService.verifyCode(verifyCode.trim());
      setVerifyStage('success');
      setUniFeedback({ ok: true, msg: `Verified! You are now registered with ${data.university}.` });
      setSettings(prev => prev ? ({
        ...prev,
        university_email: data.user?.university_email || uniEmail,
        uni_name: data.university ?? null,
        uni_id: data.user?.uni_id ?? prev.uni_id,
        verified: true,
      } as Settings) : prev);
      setUniEmail('');
      setVerifyCode('');
      await refreshUser();
    } catch (e) {
      setUniFeedback({ ok: false, msg: e instanceof Error ? e.message : 'Verification failed' });
    } finally {
      setUniSaving(false);
    }
  };

  const joinAsTester = async () => {
    if (!openUniversities.length || !testerEmail.trim()) {
      setTesterFeedback({ ok: false, msg: 'Please enter an email address to join.' });
      return;
    }
    setTesterSaving(true);
    setTesterFeedback({ ok: false, msg: '' });
    try {
      await authService.joinOpenUniversity(openUniversities[0].uni_id, testerEmail);
      await refreshUser();
      setSettings(prev => prev ? ({
        ...prev,
        uni_id: openUniversities[0].uni_id,
        uni_name: openUniversities[0].uni_name,
        verified: true,
      }) : prev);
      setTesterFeedback({ ok: true, msg: `Joined ${openUniversities[0].uni_name} as a tester!` });
    } catch (e) {
      setTesterFeedback({ ok: false, msg: e instanceof Error ? e.message : 'Failed to join' });
    } finally {
      setTesterSaving(false);
    }
  };

  const resetVerifyFlow = () => {
    setVerifyStage('idle');
    setUniEmail('');
    setVerifyCode('');
    setUniFeedback({ ok: false, msg: '' });
  };

  const saveActiveUniversity = async (uniId: number) => {
    setActiveUniSaving(true);
    setActiveUniFeedback({ ok: false, msg: '' });
    try {
      await settingsService.updateActiveUniversity(uniId);
      setSettings(prev => prev ? { ...prev, active_uni_id: uniId } : prev);
      setActiveUniFeedback({ ok: true, msg: 'Active university updated.' });
      await refreshUser();
    } catch (e) {
      setActiveUniFeedback({ ok: false, msg: e instanceof Error ? e.message : 'Failed' });
    } finally {
      setActiveUniSaving(false);
    }
  };

  const deleteAccount = async () => {
    setDeleteLoading(true);
    setDeleteError('');
    try {
      const res = await fetch('/api/users/me', { method: 'DELETE', credentials: 'include' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to delete account');
      }
      navigate('/');
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'Failed to delete account');
      setDeleteLoading(false);
    }
  };

  if (!isAuthenticated) return null;
  if (isLoading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg-primary)' }}>
      <div className="w-10 h-10 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
    </div>
  );

  if (error) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background: 'var(--bg-primary)' }}>
      <p className="text-red-400 text-lg">{error}</p>
      <button onClick={() => window.location.reload()} className="text-indigo-400 hover:underline text-sm">Retry</button>
    </div>
  );

  const hasEmail = !!settings?.personal_email;
  const hasDiscord = true; // always true - users sign in via Discord

  // ── Computed channel availability ──────────────────────────────────────────

  const channelMeta = {
    email: {
      label: 'Email',
      icon: <EmailIcon />,
      available: hasEmail,
      unavailableReason: 'Set a personal email above to receive email notifications.',
      saveState: emailSaveState,
    },
    push: {
      label: 'Push',
      icon: <PushIcon />,
      available: pushSupported && pushEnabled,
      unavailableReason: pushSupported
        ? 'Enable browser push notifications below to use this channel.'
        : 'Your browser does not support push notifications.',
      saveState: pushSaveState,
    },
    discord: {
      label: 'Discord DM',
      icon: <DiscordIcon />,
      available: hasDiscord,
      unavailableReason: null,
      saveState: discordSaveState,
    },
  };

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      {/* Header */}
      <div className="w-full" style={{ height: 100, background: 'linear-gradient(135deg, #4f46e533 0%, #7c3aedcc 50%, #4f46e588 100%)' }}>
        <div className="max-w-3xl mx-auto px-4 sm:px-8 h-full flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="text-white/60 hover:text-white transition-colors text-sm flex items-center gap-1"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back
          </button>
          <h1 className="text-2xl font-bold text-white">Account Settings</h1>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-8 space-y-6">

        {/* ── Account ── */}
        <Card title="Account">
          <div className="space-y-1">
            <p className="text-xs font-medium text-white/40 uppercase tracking-wider">Discord</p>
            <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
              {user?.display_name} (@{user?.username})
            </p>
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Linked via Discord OAuth. To change your Discord account, log out and sign in with a different account.
            </p>
          </div>

          <div className="border-t border-white/10 pt-4 space-y-2">
            <label className="block text-xs font-medium text-white/50">Personal Email (optional)</label>
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Used for email notifications and account recovery. Not shown publicly.
            </p>
            <div className="flex gap-2">
              <input
                className={inputCls}
                style={inputStyle}
                type="email"
                value={personalEmail}
                onChange={e => setPersonalEmail(e.target.value)}
                placeholder="you@example.com"
              />
              <button
                onClick={savePersonalEmail}
                disabled={emailSaving}
                className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50 shrink-0"
                style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
              >
                {emailSaving ? 'Saving…' : 'Save'}
              </button>
            </div>
            <Feedback {...emailFeedback} />
          </div>
        </Card>

        {/* ── Notifications ── */}
        <Card title="Notifications" id="email-notifications">
          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
            Choose how you want to be notified for each event type. Changes save automatically.
          </p>

          {/* Channel status banners */}
          <div className="space-y-2">
            {!hasEmail && (
              <InfoBanner color="amber" icon={
                <svg className="w-4 h-4 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
              }>
                <strong>Email</strong> notifications are disabled - add a personal email in Account settings above.
              </InfoBanner>
            )}
            {pushSupported && !pushEnabled && (
              <div
                className="flex items-center justify-between gap-3 rounded-xl px-4 py-3"
                style={{ backgroundColor: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.25)' }}
              >
                <div className="flex items-start gap-2.5">
                  <PushIcon />
                  <div>
                    <p className="text-sm font-medium" style={{ color: '#a5b4fc' }}>Push notifications are off</p>
                    <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                      Enable to receive instant browser notifications.
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleTogglePushSubscription}
                  disabled={pushLoading}
                  className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium text-white disabled:opacity-50 transition-opacity"
                  style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
                >
                  {pushLoading ? 'Working…' : 'Enable'}
                </button>
              </div>
            )}
            {pushSupported && pushEnabled && (
              <div
                className="flex items-center justify-between gap-3 rounded-xl px-4 py-3"
                style={{ backgroundColor: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.2)' }}
              >
                <div className="flex items-center gap-2.5">
                  <PushIcon />
                  <p className="text-sm" style={{ color: '#4ade80' }}>Push notifications are enabled</p>
                </div>
                <button
                  onClick={handleTogglePushSubscription}
                  disabled={pushLoading}
                  className="shrink-0 text-xs px-3 py-1.5 rounded-lg border transition-colors disabled:opacity-50"
                  style={{ borderColor: 'rgba(255,255,255,0.15)', color: homeTheme.text.muted }}
                >
                  {pushLoading ? 'Working…' : 'Disable'}
                </button>
              </div>
            )}
            {!pushSupported && (
              <InfoBanner color="amber" icon={
                <svg className="w-4 h-4 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
              }>
                <strong>Push</strong> notifications are not supported in this browser.
              </InfoBanner>
            )}
            <Feedback {...pushFeedback} />
          </div>

          {/* Notification table */}
          <div className="mt-2 rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
            {/* Column headers - desktop only */}
            <div
              className="hidden sm:grid items-center px-4 py-3"
              style={{
                gridTemplateColumns: '1fr 80px 80px 100px',
                backgroundColor: 'rgba(255,255,255,0.04)',
                borderBottom: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              <span className="text-xs font-medium uppercase tracking-wider" style={{ color: homeTheme.text.muted }}>
                Event
              </span>
              {(['email', 'push', 'discord'] as const).map(ch => (
                <div key={ch} className="flex flex-col items-center gap-1">
                  <span style={{ color: channelMeta[ch].available ? '#a5b4fc' : 'rgba(255,255,255,0.2)' }}>
                    {channelMeta[ch].icon}
                  </span>
                  <span
                    className="text-[10px] font-medium"
                    style={{ color: channelMeta[ch].available ? homeTheme.text.secondary : 'rgba(255,255,255,0.2)' }}
                  >
                    {channelMeta[ch].label}
                  </span>
                  <SaveIndicator {...channelMeta[ch].saveState} />
                </div>
              ))}
            </div>

            {/* Rows by group */}
            {NOTIF_GROUPS.map((group, gi) => {
              const isCollapsed = collapsedGroups.has(group.label);
              return (
              <div key={group.label}>
                {/* Group label - acts as a collapse toggle */}
                <button
                  type="button"
                  onClick={() => toggleGroup(group.label)}
                  className="w-full flex items-center justify-between px-4 py-2 text-left"
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.02)',
                    borderTop: gi > 0 ? '1px solid rgba(255,255,255,0.06)' : undefined,
                  }}
                >
                  <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: homeTheme.text.muted }}>
                    {group.label}
                  </span>
                  <svg
                    className={`w-3 h-3 transition-transform ${isCollapsed ? '' : 'rotate-180'}`}
                    fill="none" stroke="currentColor" viewBox="0 0 24 24"
                    style={{ color: homeTheme.text.muted }}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                {!isCollapsed && group.items.map(({ key, label }) => (
                  <div
                    key={key}
                    className="px-4 py-3"
                    style={{ borderTop: '1px solid rgba(255,255,255,0.04)' }}
                  >
                    {/* Mobile layout - label above, toggles in a row */}
                    <div className="sm:hidden">
                      <span className="text-sm block mb-2.5" style={{ color: homeTheme.text.secondary }}>{label}</span>
                      <div className="flex gap-5 flex-wrap">
                        {([
                          { ch: 'email' as const,   checked: !!emailPrefs[key],   onChange: (v: boolean) => toggleEmail(key, v),   disabled: !hasEmail },
                          { ch: 'push' as const,    checked: !!pushPrefs[key],    onChange: (v: boolean) => togglePush(key, v),    disabled: !pushEnabled },
                          { ch: 'discord' as const, checked: !!discordPrefs[key], onChange: (v: boolean) => toggleDiscord(key, v), disabled: false },
                        ]).map(({ ch, checked, onChange, disabled }) => (
                          <div key={ch} className="flex items-center gap-2">
                            <span className="text-xs" style={{ color: channelMeta[ch].available ? homeTheme.text.muted : 'rgba(255,255,255,0.2)' }}>
                              {channelMeta[ch].label}
                            </span>
                            <Toggle
                              checked={checked}
                              onChange={onChange}
                              disabled={disabled}
                              aria-label={`${channelMeta[ch].label} notifications for ${label}`}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                    {/* Desktop layout - 4-column grid */}
                    <div className="hidden sm:grid items-center" style={{ gridTemplateColumns: '1fr 80px 80px 100px' }}>
                      <span className="text-sm" style={{ color: homeTheme.text.secondary }}>{label}</span>
                      <div className="flex justify-center">
                        <Toggle checked={!!emailPrefs[key]} onChange={v => toggleEmail(key, v)} disabled={!hasEmail} aria-label={`Email notifications for ${label}`} />
                      </div>
                      <div className="flex justify-center">
                        <Toggle checked={!!pushPrefs[key]} onChange={v => togglePush(key, v)} disabled={!pushEnabled} aria-label={`Push notifications for ${label}`} />
                      </div>
                      <div className="flex justify-center">
                        <Toggle checked={!!discordPrefs[key]} onChange={v => toggleDiscord(key, v)} aria-label={`Discord DM notifications for ${label}`} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            );
            })}
          </div>

          {/* Discord DM info */}
          <InfoBanner color="indigo" icon={<DiscordIcon />}>
            Discord DM notifications are sent by the platform bot. If your Discord privacy settings block DMs from server members, you will receive an in-app notification explaining why.
          </InfoBanner>
        </Card>

        {/* ── Privacy ── */}
        <Card title="Privacy">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                Hide me from public member lists
              </p>
              <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                Your name will not appear on your university's public Members page. You will still be visible to committee members.
              </p>
            </div>
            <Toggle checked={hideFromMemberList} onChange={setHideFromMemberList} />
          </div>
          <div className="pt-2">
            <button
              onClick={savePrivacy}
              disabled={privacySaving}
              className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
            >
              {privacySaving ? 'Saving…' : 'Save Privacy Settings'}
            </button>
            <Feedback {...privacyFeedback} />
          </div>

          {/* Data export */}
          <div className="pt-4 border-t" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
            <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
              Download your data
            </p>
            <p className="text-xs mb-3" style={{ color: homeTheme.text.muted }}>
              Export a copy of all personal data we hold for your account, including your profile, team memberships, trial signups, notifications, and game profiles. The file downloads as JSON.
            </p>
            <button
              onClick={handleDataExport}
              disabled={exportLoading}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50"
              style={{ backgroundColor: 'rgba(255,255,255,0.07)', color: homeTheme.text.secondary, border: '1px solid rgba(255,255,255,0.1)' }}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              {exportLoading ? 'Preparing…' : 'Download my data'}
            </button>
            <Feedback {...exportFeedback} />
          </div>

          {/* Privacy policy link */}
          <div className="pt-3">
            <a
              href="/privacy"
              className="text-xs underline"
              style={{ color: homeTheme.text.muted }}
            >
              View our Privacy Policy
            </a>
          </div>
        </Card>

        {/* ── University ── */}
        <div ref={uniSectionRef}>
          <Card title="University Verification">
            <div
              className="rounded-lg px-4 py-3 space-y-1"
              style={{
                backgroundColor: settings?.verified
                  ? 'rgba(99,102,241,0.1)'
                  : settings?.uni_id
                    ? 'rgba(234,179,8,0.08)'
                    : 'rgba(255,255,255,0.05)',
                border: `1px solid ${settings?.verified
                  ? 'rgba(99,102,241,0.3)'
                  : settings?.uni_id
                    ? 'rgba(234,179,8,0.3)'
                    : 'rgba(255,255,255,0.1)'}`,
              }}
            >
              {settings?.uni_id ? (
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>{settings.uni_name}</p>
                    <p className="text-xs" style={{ color: homeTheme.text.secondary }}>
                      Registered email: {settings.university_email || 'Not set'}
                    </p>
                  </div>
                  {settings.verified ? (
                    <span className="shrink-0 flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(99,102,241,0.2)', color: '#a5b4fc' }}>
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      Verified
                    </span>
                  ) : (
                    <span className="shrink-0 text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(234,179,8,0.15)', color: '#fbbf24' }}>
                      Unverified
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                  Not associated with any university.
                </p>
              )}
            </div>

            {verifyStage === 'idle' && (
              <div className="space-y-3">
                <label className="block text-xs font-medium text-white/50">
                  {settings?.uni_id ? 'Change or re-verify your university email' : 'Add your university email'}
                </label>
                <div className="flex gap-2">
                  <input
                    className={inputCls}
                    style={{ ...inputStyle, fontSize: 16 }}
                    type="email"
                    value={uniEmail}
                    onChange={e => setUniEmail(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && sendVerificationCode()}
                    placeholder="student@university.ac.uk"
                  />
                  <button
                    onClick={sendVerificationCode}
                    disabled={!uniEmail.trim() || uniSaving}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-40 shrink-0"
                    style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
                  >
                    {uniSaving ? 'Sending…' : 'Send Code'}
                  </button>
                </div>
                <Feedback {...uniFeedback} />
              </div>
            )}

            {verifyStage === 'code_sent' && (
              <div className="space-y-3">
                <div className="rounded-lg p-3 text-xs" style={{ backgroundColor: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)' }}>
                  <span style={{ color: homeTheme.text.secondary }}>Code sent to </span>
                  <span style={{ color: homeTheme.text.primary, fontWeight: 600 }}>{uniEmail}</span>
                  <span style={{ color: homeTheme.text.secondary }}>. Check your inbox and spam folder.</span>
                </div>
                <label className="block text-xs font-medium text-white/50">Enter the 6-digit code</label>
                <div className="flex gap-2">
                  <input
                    className={inputCls}
                    style={{ ...inputStyle, fontSize: 16 }}
                    type="text"
                    value={verifyCode}
                    onChange={e => setVerifyCode(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && submitVerificationCode()}
                    placeholder="123456"
                    maxLength={6}
                  />
                  <button
                    onClick={submitVerificationCode}
                    disabled={!verifyCode.trim() || uniSaving}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-40 shrink-0"
                    style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
                  >
                    {uniSaving ? 'Verifying…' : 'Verify'}
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <Feedback {...uniFeedback} />
                  <button onClick={resetVerifyFlow} className="text-xs text-white/40 hover:text-white/60 transition-colors ml-auto">
                    Start over
                  </button>
                </div>
              </div>
            )}

            {verifyStage === 'success' && (
              <div className="rounded-lg px-4 py-3 flex items-center gap-3" style={{ backgroundColor: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.25)' }}>
                <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#4ade80' }}>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <p className="text-sm" style={{ color: '#4ade80' }}>{uniFeedback.msg}</p>
              </div>
            )}

            {/* Open enrollment */}
            {!settings?.uni_id && openUniversities.length > 0 && (
              <div className="border-t border-white/10 pt-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-px" style={{ backgroundColor: 'rgba(255,255,255,0.1)' }} />
                  <span className="text-xs uppercase tracking-wider" style={{ color: homeTheme.text.muted }}>or</span>
                  <div className="flex-1 h-px" style={{ backgroundColor: 'rgba(255,255,255,0.1)' }} />
                </div>
                <div>
                  <p className="text-xs font-medium text-white/50 mb-1">Join as a Tester</p>
                  <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                    <strong style={{ color: homeTheme.text.secondary }}>{openUniversities[0].uni_name}</strong> is open for testing. Enter any email address - no university email required.
                  </p>
                </div>
                <div className="flex gap-2">
                  <input
                    className={inputCls}
                    style={{ ...inputStyle, fontSize: 16 }}
                    type="email"
                    value={testerEmail}
                    onChange={e => setTesterEmail(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && joinAsTester()}
                    placeholder="your@email.com"
                  />
                  <button
                    onClick={joinAsTester}
                    disabled={testerSaving}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-40 shrink-0"
                    style={{ background: 'linear-gradient(135deg,#7c3aed,#db2777)' }}
                  >
                    {testerSaving ? 'Joining…' : 'Join'}
                  </button>
                </div>
                <Feedback {...testerFeedback} />
              </div>
            )}
          </Card>
        </div>

        {/* ── Active University (dual enrollment) ── */}
        {settings?.secondary_uni_id && (
          <Card title="Active University">
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              You are enrolled at two universities. Select which one to show on your public profile and use as your primary membership context.
            </p>
            <div className="space-y-2 pt-1">
              {[
                { uni_id: settings.uni_id!, uni_name: settings.uni_name },
                { uni_id: settings.secondary_uni_id, uni_name: settings.secondary_uni_name },
              ].map(opt => (
                <label
                  key={opt.uni_id}
                  className="flex items-center gap-3 cursor-pointer p-3 rounded-lg transition-colors"
                  style={{
                    backgroundColor: (settings.active_uni_id || settings.uni_id) === opt.uni_id
                      ? 'rgba(99,102,241,0.12)'
                      : 'rgba(255,255,255,0.04)',
                    border: `1px solid ${(settings.active_uni_id || settings.uni_id) === opt.uni_id
                      ? 'rgba(99,102,241,0.4)'
                      : 'rgba(255,255,255,0.1)'}`,
                  }}
                >
                  <input
                    type="radio"
                    name="activeUni"
                    checked={(settings.active_uni_id || settings.uni_id) === opt.uni_id}
                    onChange={() => saveActiveUniversity(opt.uni_id)}
                    disabled={activeUniSaving}
                    className="shrink-0"
                  />
                  <span className="text-sm" style={{ color: homeTheme.text.primary }}>{opt.uni_name}</span>
                </label>
              ))}
            </div>
            <Feedback {...activeUniFeedback} />
          </Card>
        )}

        {/* ── Danger Zone ── */}
        <div
          className="rounded-2xl p-6 space-y-4"
          style={{ backgroundColor: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.2)' }}
        >
          <h2 className="text-base font-semibold" style={{ color: '#f87171' }}>Danger Zone</h2>

          {deleteStage === 'idle' ? (
            <div className="space-y-3">
              <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                Permanently delete your account. Your profile data and personal information will be removed. Your username will be preserved on historical records (team rosters, achievements) but your profile will no longer be accessible.
              </p>
              <button
                onClick={() => setDeleteStage('confirm')}
                className="px-4 py-2 rounded-lg text-sm font-semibold"
                style={{ backgroundColor: 'rgba(239,68,68,0.15)', color: '#f87171', border: '1px solid rgba(239,68,68,0.3)' }}
              >
                Delete Account
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className="flex items-start gap-3 rounded-xl px-4 py-3 text-sm"
                style={{ backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#fca5a5' }}
              >
                <svg className="w-5 h-5 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
                <span>
                  This is permanent and cannot be undone. Your profile, bio, social links, avatar, and all personal data will be removed. You will be signed out immediately.
                </span>
              </div>
              {deleteError && (
                <p className="text-sm" style={{ color: '#f87171' }}>{deleteError}</p>
              )}
              <div className="flex gap-3">
                <button
                  onClick={() => { setDeleteStage('idle'); setDeleteError(''); }}
                  disabled={deleteLoading}
                  className="px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-40"
                  style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: homeTheme.text.secondary, border: '1px solid rgba(255,255,255,0.1)' }}
                >
                  Cancel
                </button>
                <button
                  onClick={deleteAccount}
                  disabled={deleteLoading}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-40"
                  style={{ backgroundColor: '#dc2626' }}
                >
                  {deleteLoading ? 'Deleting…' : 'Yes, delete my account'}
                </button>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default SettingsPage;
