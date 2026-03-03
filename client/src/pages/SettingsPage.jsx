import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import homeTheme from '../config/homeTheme';

const DEFAULT_NOTIF = {
  team_invites:                true,
  match_results:               true,
  announcements:               true,
  trial_updates:               true,
  trial_signup_confirmation:   true,
  welfare_ticket_assigned:     true,
  scrim_result:                true,
  report_received:             true,
  committee_position:          true,
};

const NOTIF_LABELS = {
  team_invites:                'Team invitations',
  match_results:               'Match results',
  announcements:               'University announcements',
  trial_updates:               'Trial session updates',
  trial_signup_confirmation:   'Trial signup confirmations',
  welfare_ticket_assigned:     'Welfare ticket assigned to you',
  scrim_result:                'Scrim / exhibition match results',
  report_received:             'Report submission confirmation',
  committee_position:          'Committee role assignments',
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
  const { user, isAuthenticated } = useAuth();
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

  // University email
  const [uniEmail, setUniEmail] = useState('');
  const [uniSaving, setUniSaving] = useState(false);
  const [uniFeedback, setUniFeedback] = useState({ ok: false, msg: '' });
  const [uniConfirming, setUniConfirming] = useState(false);
  const [detectedUni, setDetectedUni] = useState(null);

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
        setHideFromMemberList(!!d.hide_from_member_list);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isAuthenticated, navigate]);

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

  // ── Detect uni from email domain ──
  const detectUni = async () => {
    if (!uniEmail.trim()) return;
    setUniSaving(true);
    setUniFeedback({ ok: false, msg: '' });
    setDetectedUni(null);
    try {
      const res = await fetch('/api/settings/university-email', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ university_email: uniEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      const uniName = data.university?.uni_name;
      const leftTeams = data.teams_left;
      let msg = `Successfully registered with ${uniName}.`;
      if (leftTeams) msg += ' You have been marked inactive on your previous university\'s teams.';
      setUniFeedback({ ok: true, msg });
      setSettings(prev => ({ ...prev, university_email: uniEmail, uni_name: uniName, uni_id: data.university?.uni_id }));
      setUniEmail('');
      setUniConfirming(false);
    } catch (e) {
      setUniFeedback({ ok: false, msg: e.message });
      setUniConfirming(false);
    } finally {
      setUniSaving(false);
    }
  };

  const handleUniEmailSubmit = () => {
    if (!uniEmail.trim()) return;
    setUniConfirming(true);
    setUniFeedback({ ok: false, msg: '' });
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
              {user?.display_name} — @{user?.username}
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

        {/* ── University enrollment ── */}
        <Card title="University Enrollment">
          {/* Current status */}
          <div className="rounded-lg px-4 py-3 space-y-1"
            style={{ backgroundColor: settings?.uni_id ? 'rgba(99,102,241,0.1)' : 'rgba(255,255,255,0.05)', border: `1px solid ${settings?.uni_id ? 'rgba(99,102,241,0.3)' : 'rgba(255,255,255,0.1)'}` }}>
            {settings?.uni_id ? (
              <>
                <p className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>{settings.uni_name}</p>
                <p className="text-xs" style={{ color: homeTheme.text.secondary }}>
                  Registered email: {settings.university_email || 'Not set'}
                </p>
              </>
            ) : (
              <p className="text-sm" style={{ color: homeTheme.text.muted }}>Not registered with any university.</p>
            )}
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-white/50">
              {settings?.uni_id ? 'Change University Email' : 'Register with a University'}
            </label>
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Enter your university email address. The domain will be matched to a registered university.
              {settings?.uni_id && ' Changing to a different university will mark you as inactive on your current university\'s teams.'}
            </p>
            {!uniConfirming ? (
              <div className="flex gap-2">
                <input
                  className={inputCls}
                  type="email"
                  value={uniEmail}
                  onChange={e => setUniEmail(e.target.value)}
                  placeholder="student@university.ac.uk"
                />
                <button
                  onClick={handleUniEmailSubmit}
                  disabled={!uniEmail.trim()}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-40 shrink-0"
                  style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
                >
                  Continue
                </button>
              </div>
            ) : (
              <div className="rounded-lg p-4 space-y-3"
                style={{ backgroundColor: 'rgba(234,179,8,0.08)', border: '1px solid rgba(234,179,8,0.25)' }}>
                <p className="text-sm font-semibold text-yellow-300">Confirm university email change</p>
                <p className="text-xs text-yellow-200/70">
                  You are about to register with: <strong>{uniEmail}</strong>
                  {settings?.uni_id && '. You will be marked inactive on your current university\'s active teams.'}
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={detectUni}
                    disabled={uniSaving}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
                    style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
                  >
                    {uniSaving ? 'Processing…' : 'Confirm'}
                  </button>
                  <button
                    onClick={() => { setUniConfirming(false); setDetectedUni(null); }}
                    className="px-4 py-2 rounded-lg text-sm border border-white/20 text-white/60 hover:bg-white/5"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            <Feedback {...uniFeedback} />
          </div>
        </Card>

      </div>
    </div>
  );
};

export default SettingsPage;
