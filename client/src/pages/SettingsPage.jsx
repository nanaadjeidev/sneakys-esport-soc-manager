import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import homeTheme from '../config/homeTheme';

const DEFAULT_NOTIF = {
  team_invites:                true,
  team_added:                  true,
  match_results:               true,
  announcements:               true,
  trial_updates:               true,
  trial_signup_confirmation:   true,
  welfare_ticket_assigned:     true,
  scrim_result:                true,
  report_received:             true,
  committee_position:          true,
  task_assigned:               true,
  event_rsvp_update:           true,
  event_reminder:              true,
};

const NOTIF_LABELS = {
  team_invites:                'Team invitations',
  team_added:                  'Added to a team',
  match_results:               'Match results',
  announcements:               'University announcements',
  trial_updates:               'Trial session updates',
  trial_signup_confirmation:   'Trial signup confirmations',
  welfare_ticket_assigned:     'Welfare ticket assigned to you',
  scrim_result:                'Scrim / exhibition match results',
  report_received:             'Report submission confirmation',
  committee_position:          'Committee role changes',
  task_assigned:               'Task assigned to you',
  event_rsvp_update:           'Event RSVP confirmations',
  event_reminder:              'Event reminders',
};

const inputCls = 'w-full px-3 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder-white/30 focus:outline-none focus:border-indigo-400 text-sm';

// ─── Toggle ─────────────────────────────────────────────────────────────────
const Toggle = ({ checked, onChange }) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    className="w-9 h-5 rounded-full transition-colors relative shrink-0"
    style={{ backgroundColor: checked ? '#6366f1' : 'rgba(255,255,255,0.15)' }}
  >
    <div
      className="absolute top-0.5 transition-all w-4 h-4 rounded-full bg-white shadow"
      style={{ left: checked ? '18px' : '2px' }}
    />
  </button>
);

// ─── Section card ────────────────────────────────────────────────────────────
const Card = ({ title, children }) => (
  <div className="rounded-2xl p-6 space-y-4"
    style={{ backgroundColor: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
    <h2 className="text-base font-semibold" style={{ color: homeTheme.text.primary }}>{title}</h2>
    {children}
  </div>
);

// ─── Feedback message ────────────────────────────────────────────────────────
const Feedback = ({ ok, msg }) => {
  if (!msg) return null;
  return (
    <p className="text-sm mt-1" style={{ color: ok ? '#4ade80' : '#f87171' }}>{msg}</p>
  );
};

// ─── Main page ───────────────────────────────────────────────────────────────
const SettingsPage = () => {
  const { user, isAuthenticated, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState(null);

  // Personal email
  const [personalEmail, setPersonalEmail] = useState('');
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState({ ok: false, msg: '' });

  // Notifications
  const [notif, setNotif] = useState(DEFAULT_NOTIF);
  const [notifSaving, setNotifSaving] = useState(false);
  const [notifFeedback, setNotifFeedback] = useState({ ok: false, msg: '' });

  // Privacy
  const [hideFromMemberList, setHideFromMemberList] = useState(false);
  const [privacySaving, setPrivacySaving] = useState(false);
  const [privacyFeedback, setPrivacyFeedback] = useState({ ok: false, msg: '' });

  // University verification — 3-stage flow: email → code → done
  // stage: 'idle' | 'entering_email' | 'code_sent' | 'success'
  const [verifyStage, setVerifyStage] = useState('idle');
  const [uniEmail, setUniEmail] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [uniSaving, setUniSaving] = useState(false);
  const [uniFeedback, setUniFeedback] = useState({ ok: false, msg: '' });

  // Active university (dual enrollment)
  const [activeUniSaving, setActiveUniSaving] = useState(false);
  const [activeUniFeedback, setActiveUniFeedback] = useState({ ok: false, msg: '' });

  // Open enrollment / tester
  const [openUniversities, setOpenUniversities] = useState([]);
  const [testerEmail, setTesterEmail] = useState('');
  const [testerSaving, setTesterSaving] = useState(false);
  const [testerFeedback, setTesterFeedback] = useState({ ok: false, msg: '' });

  // Push notifications
  const [pushSupported, setPushSupported] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushFeedback, setPushFeedback] = useState({ ok: false, msg: '' });
  const [pushPrefs, setPushPrefs] = useState(DEFAULT_NOTIF);
  const [pushPrefsSaving, setPushPrefsSaving] = useState(false);
  const [pushPrefsFeedback, setPushPrefsFeedback] = useState({ ok: false, msg: '' });

  const uniSectionRef = useRef(null);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/');
      return;
    }
    fetch('/api/settings', { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (!d) return;
        setSettings(d);
        setPersonalEmail(d.personal_email || '');
        setNotif({ ...DEFAULT_NOTIF, ...(d.notification_preferences || {}) });
        setPushPrefs({ ...DEFAULT_NOTIF, ...(d.push_preferences || {}) });
        setHideFromMemberList(!!d.hide_from_member_list);
        // Auto-scroll to university section when user has no university
        if (!d.uni_id) {
          setTimeout(() => uniSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    fetch('/api/auth/open-universities')
      .then(r => r.ok ? r.json() : { universities: [] })
      .then(d => setOpenUniversities(d.universities || []))
      .catch(() => {});
  }, []);

  // Detect push support and current subscription state
  useEffect(() => {
    if (!isAuthenticated) return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    setPushSupported(true);
    navigator.serviceWorker.register('/sw.js').then(async (reg) => {
      const existing = await reg.pushManager.getSubscription();
      setPushEnabled(!!existing);
    }).catch(() => {});
  }, [isAuthenticated]);

  // ── Save personal email ──
  const savePersonalEmail = async () => {
    setEmailSaving(true);
    setEmailFeedback({ ok: false, msg: '' });
    try {
      const res = await fetch('/api/settings/personal-email', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ personal_email: personalEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      setEmailFeedback({ ok: true, msg: 'Email saved.' });
    } catch (e) {
      setEmailFeedback({ ok: false, msg: e.message });
    } finally {
      setEmailSaving(false);
    }
  };

  // ── Save notifications ──
  const saveNotifications = async () => {
    setNotifSaving(true);
    setNotifFeedback({ ok: false, msg: '' });
    try {
      const res = await fetch('/api/settings/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ notification_preferences: notif }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      setNotifFeedback({ ok: true, msg: 'Preferences saved.' });
    } catch (e) {
      setNotifFeedback({ ok: false, msg: e.message });
    } finally {
      setNotifSaving(false);
    }
  };

  // ── Save push preferences ──
  const savePushPrefs = async () => {
    setPushPrefsSaving(true);
    setPushPrefsFeedback({ ok: false, msg: '' });
    try {
      const res = await fetch('/api/settings/push-preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ push_preferences: pushPrefs }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      setPushPrefsFeedback({ ok: true, msg: 'Push preferences saved.' });
    } catch (e) {
      setPushPrefsFeedback({ ok: false, msg: e.message });
    } finally {
      setPushPrefsSaving(false);
    }
  };

  // ── Toggle push notifications ──
  const togglePush = async () => {
    setPushLoading(true);
    setPushFeedback({ ok: false, msg: '' });
    try {
      const reg = await navigator.serviceWorker.ready;

      if (pushEnabled) {
        // Unsubscribe
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await fetch('/api/notifications/push-subscription', {
            method: 'DELETE', credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: sub.endpoint }),
          });
          await sub.unsubscribe();
        }
        setPushEnabled(false);
        setPushFeedback({ ok: true, msg: 'Push notifications disabled.' });
      } else {
        // Subscribe
        const keyRes = await fetch('/api/notifications/push-subscription/key', { credentials: 'include' });
        if (!keyRes.ok) throw new Error('Push not configured on server');
        const { public_key } = await keyRes.json();
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') throw new Error('Notification permission denied');
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: public_key,
        });
        const json = sub.toJSON();
        const res = await fetch('/api/notifications/push-subscription', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
        });
        if (!res.ok) throw new Error((await res.json()).error || 'Failed to save subscription');
        setPushEnabled(true);
        setPushFeedback({ ok: true, msg: 'Push notifications enabled.' });
      }
    } catch (e) {
      setPushFeedback({ ok: false, msg: e.message });
    } finally {
      setPushLoading(false);
    }
  };

  // ── Save privacy ──
  const savePrivacy = async () => {
    setPrivacySaving(true);
    setPrivacyFeedback({ ok: false, msg: '' });
    try {
      const res = await fetch('/api/settings/privacy', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ hide_from_member_list: hideFromMemberList }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      setPrivacyFeedback({ ok: true, msg: 'Privacy settings saved.' });
    } catch (e) {
      setPrivacyFeedback({ ok: false, msg: e.message });
    } finally {
      setPrivacySaving(false);
    }
  };

  // ── Stage 1: send verification code to uni email ──
  const sendVerificationCode = async () => {
    if (!uniEmail.trim()) return;
    setUniSaving(true);
    setUniFeedback({ ok: false, msg: '' });
    try {
      const res = await fetch('/api/auth/send-verification-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ universityEmail: uniEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.errorType === 'UNIVERSITY_NOT_FOUND') {
          const domain = uniEmail.split('@')[1] || uniEmail;
          throw new Error(`No university with the email domain "@${domain}" is registered on this platform. If your university should be here, contact the platform administrators to get it added.`);
        }
        throw new Error(data.error || 'Failed to send code');
      }
      setVerifyStage('code_sent');
      setUniFeedback({ ok: true, msg: `Code sent to ${uniEmail}. Check your inbox (and spam folder).` });
    } catch (e) {
      setUniFeedback({ ok: false, msg: e.message });
    } finally {
      setUniSaving(false);
    }
  };

  // ── Stage 2: submit the verification code ──
  const submitVerificationCode = async () => {
    if (!verifyCode.trim()) return;
    setUniSaving(true);
    setUniFeedback({ ok: false, msg: '' });
    try {
      const res = await fetch('/api/auth/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ code: verifyCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Verification failed');
      setVerifyStage('success');
      setUniFeedback({ ok: true, msg: `Verified! You are now registered with ${data.university}.` });
      setSettings(prev => ({
        ...prev,
        university_email: data.user?.university_email || uniEmail,
        uni_name: data.university,
        uni_id: data.user?.uni_id,
        verified: true,
      }));
      setUniEmail('');
      setVerifyCode('');
    } catch (e) {
      setUniFeedback({ ok: false, msg: e.message });
    } finally {
      setUniSaving(false);
    }
  };

  // ── Join open-enrollment university as tester ──
  const joinAsTester = async () => {
    if (!openUniversities.length) return;
    if (!testerEmail.trim()) {
      setTesterFeedback({ ok: false, msg: 'Please enter an email address to join.' });
      return;
    }
    setTesterSaving(true);
    setTesterFeedback({ ok: false, msg: '' });
    try {
      const res = await fetch('/api/auth/join-open-university', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ uni_id: openUniversities[0].uni_id, personal_email: testerEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to join');
      await refreshUser();
      setSettings(prev => ({ ...prev, uni_id: openUniversities[0].uni_id, uni_name: openUniversities[0].uni_name, verified: true }));
      setTesterFeedback({ ok: true, msg: `Joined ${openUniversities[0].uni_name} as a tester!` });
    } catch (e) {
      setTesterFeedback({ ok: false, msg: e.message });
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

  // ── Switch active university ──
  const saveActiveUniversity = async (uniId) => {
    setActiveUniSaving(true);
    setActiveUniFeedback({ ok: false, msg: '' });
    try {
      const res = await fetch('/api/settings/active-university', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ active_uni_id: uniId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      setSettings(prev => ({ ...prev, active_uni_id: uniId }));
      setActiveUniFeedback({ ok: true, msg: 'Active university updated.' });
      await refreshUser();
    } catch (e) {
      setActiveUniFeedback({ ok: false, msg: e.message });
    } finally {
      setActiveUniSaving(false);
    }
  };

  if (!isAuthenticated) return null;

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg-primary)' }}>
      <div className="w-10 h-10 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
    </div>
  );

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      {/* Header */}
      <div className="w-full" style={{ height: 100, background: `linear-gradient(135deg, #4f46e533 0%, #7c3aedcc 50%, #4f46e588 100%)` }}>
        <div className="max-w-3xl mx-auto px-4 sm:px-8 h-full flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="text-white/60 hover:text-white transition-colors text-sm flex items-center gap-1">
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
              Used for notifications and account recovery. Not shown publicly.
            </p>
            <div className="flex gap-2">
              <input
                className={inputCls}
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
        <Card title="Email Notifications">
          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
            Choose which emails you want to receive. Requires a personal email to be set.
          </p>
          <div className="space-y-3">
            {Object.keys(DEFAULT_NOTIF).map(key => (
              <div key={key} className="flex items-center justify-between gap-4">
                <span className="text-sm" style={{ color: homeTheme.text.secondary }}>{NOTIF_LABELS[key]}</span>
                <Toggle checked={!!notif[key]} onChange={v => setNotif(prev => ({ ...prev, [key]: v }))} />
              </div>
            ))}
          </div>
          <div className="pt-2">
            <button
              onClick={saveNotifications}
              disabled={notifSaving}
              className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
            >
              {notifSaving ? 'Saving…' : 'Save Preferences'}
            </button>
            <Feedback {...notifFeedback} />
          </div>
        </Card>

        {/* ── Push Notifications ── */}
        {pushSupported && (
          <Card title="Push Notifications">
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Receive notifications directly in your browser or on your device, even when the tab is closed.
            </p>

            {/* Master enable/disable */}
            <div className="flex items-center justify-between gap-4 pt-1">
              <div>
                <p className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                  {pushEnabled ? 'Push notifications are enabled' : 'Push notifications are disabled'}
                </p>
                <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                  {pushEnabled
                    ? 'You will receive browser push notifications for new activity.'
                    : 'Enable to get notified instantly without checking the site.'}
                </p>
              </div>
              <Toggle checked={pushEnabled} onChange={togglePush} />
            </div>
            {pushLoading && (
              <p className="text-xs" style={{ color: homeTheme.text.muted }}>Working…</p>
            )}
            <Feedback {...pushFeedback} />

            {/* Per-type push preferences — only shown when push is enabled */}
            {pushEnabled && (
              <div className="pt-3 border-t space-y-3" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
                <p className="text-xs font-medium" style={{ color: homeTheme.text.muted }}>
                  Choose which events trigger a push notification:
                </p>
                {Object.entries(NOTIF_LABELS).map(([key, label]) => (
                  <div key={key} className="flex items-center justify-between gap-4">
                    <span className="text-sm" style={{ color: homeTheme.text.secondary }}>{label}</span>
                    <Toggle
                      checked={pushPrefs[key] !== false}
                      onChange={(val) => setPushPrefs(p => ({ ...p, [key]: val }))}
                    />
                  </div>
                ))}
                <div className="pt-2">
                  <button
                    onClick={savePushPrefs}
                    disabled={pushPrefsSaving}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
                    style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
                  >
                    {pushPrefsSaving ? 'Saving…' : 'Save Push Preferences'}
                  </button>
                  <Feedback {...pushPrefsFeedback} />
                </div>
              </div>
            )}
          </Card>
        )}

        {/* ── Privacy ── */}
        <Card title="Privacy">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>Hide me from public member lists</p>
                <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                  Your name will not appear on your university's public Members page. You will still be visible to committee members.
                </p>
              </div>
              <Toggle checked={hideFromMemberList} onChange={setHideFromMemberList} />
            </div>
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
        </Card>

        {/* ── University verification ── */}
        <div ref={uniSectionRef}>
        <Card title="University Verification">
          {/* Current status */}
          <div className="rounded-lg px-4 py-3 space-y-1"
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
            }}>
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
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                    Verified
                  </span>
                ) : (
                  <span className="shrink-0 flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(234,179,8,0.15)', color: '#fbbf24' }}>
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01" /></svg>
                    Unverified
                  </span>
                )}
              </div>
            ) : (
              <p className="text-sm" style={{ color: homeTheme.text.muted }}>Not registered with any university.</p>
            )}
          </div>

          {/* Verification flow */}
          {verifyStage === 'idle' && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-white/50">
                {settings?.uni_id ? 'Change or Re-verify University Email' : 'Register with a University'}
              </label>
              <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                Enter your university email. A verification code will be sent to confirm you own it.
                {settings?.uni_id && ' Switching universities will mark you inactive on your current teams.'}
              </p>
              <div className="flex gap-2">
                <input
                  className={inputCls}
                  style={{ fontSize: 16 }}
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
                  style={{ fontSize: 16, letterSpacing: '0.2em', fontVariantNumeric: 'tabular-nums' }}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={verifyCode}
                  onChange={e => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                  onKeyDown={e => e.key === 'Enter' && submitVerificationCode()}
                  placeholder="123456"
                  autoFocus
                />
                <button
                  onClick={submitVerificationCode}
                  disabled={verifyCode.length < 6 || uniSaving}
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
            <div className="rounded-lg px-4 py-3 flex items-center gap-3"
              style={{ backgroundColor: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.25)' }}>
              <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#4ade80' }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              <p className="text-sm" style={{ color: '#4ade80' }}>{uniFeedback.msg}</p>
            </div>
          )}

          {/* Open enrollment — shown only when user has no university and open unis exist */}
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
                  <strong style={{ color: homeTheme.text.secondary }}>{openUniversities[0].uni_name}</strong> is open for testing. Enter any email address — no university email required.
                </p>
              </div>
              <div className="flex gap-2">
                <input
                  className={inputCls}
                  style={{ fontSize: 16 }}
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
                { uni_id: settings.uni_id, uni_name: settings.uni_name },
                { uni_id: settings.secondary_uni_id, uni_name: settings.secondary_uni_name },
              ].map(opt => (
                <label key={opt.uni_id} className="flex items-center gap-3 cursor-pointer p-3 rounded-lg transition-colors"
                  style={{
                    backgroundColor: (settings.active_uni_id || settings.uni_id) === opt.uni_id
                      ? 'rgba(99,102,241,0.12)'
                      : 'rgba(255,255,255,0.04)',
                    border: `1px solid ${(settings.active_uni_id || settings.uni_id) === opt.uni_id ? 'rgba(99,102,241,0.4)' : 'rgba(255,255,255,0.1)'}`,
                  }}>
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

      </div>
    </div>
  );
};

export default SettingsPage;
