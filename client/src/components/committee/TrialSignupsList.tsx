import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import SignupDetailsModal from './SignupDetailsModal';
import PremiumBadge from '../shared/PremiumBadge';

interface TrialSignupsListProps {
  uniId: number;
  trialSessionId: number;
  onBack: () => void;
  uniIsPremium?: boolean;
}

interface CharacterDetail {
  character_id: number;
  character_name: string;
  icon_url?: string;
  icon_main_url?: string;
}

interface Signup {
  signup_id: number;
  player_name: string;
  player_email: string;
  user_id: number | null;
  in_game_name: string;
  current_rank: string;
  peak_rank: string;
  roles_positions: string;
  main_characters: string;
  character_names?: string[];
  character_details?: CharacterDetail[];
  main_character_name?: string | null;
  main_character_id?: number | null;
  previous_experience: string;
  team_experience: string;
  availability: string;
  preferred_contact: string;
  discord_username: string;
  additional_notes: string;
  rating: number | null;
  evaluator_notes: string;
  evaluated_by: number | null;
  evaluated_at: string | null;
  status: string;
  signed_up_at: string;
  comment_count: number;
  rank_id?: number | null;
  rank_name?: string | null;
  rank_tier?: string | null;
  rank_icon_url?: string | null;
  rank_display_name?: string | null;
  rank_order?: number | null;
  custom_responses?: Record<string, any>;
  no_show?: boolean;
  no_show_marked_at?: string | null;
}

interface Stats {
  total: number;
  pending: number;
  accepted: number;
  rejected: number;
  waitlist: number;
  average_rating: string | null;
}

interface Trial {
  trial_session_id: number;
  uni_id: number;
  game_id: number;
  game_name: string;
  url_slug: string;
  title: string;
  description: string;
  status: string;
  max_signups: number | null;
  signup_deadline: string | null;
  created_at: string;
  started_at: string | null;
  signup_count: number;
  public_url: string;
  custom_role_config?: Record<string, { count: number; displayName?: string }>;
  custom_fields?: Array<{
    field_id: string;
    label: string;
    type: string;
    showOnCard?: boolean;
    isPrimaryRank?: boolean;
    cardOrder?: number;
    isCore?: boolean;
  }>;
}

// Color coding for 1-10 rating scale
const getRatingColor = (rating: number): string => {
  if (rating < 3) return '#ef4444';      // red
  if (rating < 5) return '#f97316';      // orange
  if (rating < 7) return '#eab308';      // yellow
  if (rating < 9) return '#84cc16';      // lime
  return '#22c55e';                       // green
};

const TrialSignupsList: React.FC<TrialSignupsListProps> = ({ uniId, trialSessionId, onBack, uniIsPremium = false }) => {
  const navigate = useNavigate();
  const dialog = useDialog();
  const [trial, setTrial] = useState<Trial | null>(null);
  const [signups, setSignups] = useState<Signup[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterRole, setFilterRole] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('signup_date');
  const [selectedSignup, setSelectedSignup] = useState<number | null>(null);
  const [pendingRatings, setPendingRatings] = useState<Record<number, number>>({});
  const [exportMsg, setExportMsg] = useState('');
  const [observerTokens, setObserverTokens] = useState<{ token_id: string; label: string | null; created_at: string; expires_at: string | null; is_revoked: boolean }[]>([]);
  const [showObserverPanel, setShowObserverPanel] = useState(false);
  const [observerLabel, setObserverLabel] = useState('');
  const [observerSaving, setObserverSaving] = useState(false);

  useEffect(() => {
    fetchTrial();
    fetchSignups();
  }, [trialSessionId]); // Filtering and sorting is now client-side

  // Get available roles from trial config
  const getAvailableRoles = (): string[] => {
    if (!trial?.custom_role_config) return [];
    return Object.keys(trial.custom_role_config);
  };

  // Filter and sort signups (client-side)
  const getFilteredAndSortedSignups = (): Signup[] => {
    let filtered = [...signups];

    // Filter by status
    if (filterStatus !== 'all') {
      filtered = filtered.filter(signup => signup.status === filterStatus);
    }

    // Filter by role
    if (filterRole !== 'all') {
      filtered = filtered.filter(signup => {
        if (signup.custom_responses) {
          const responses = typeof signup.custom_responses === 'string'
            ? JSON.parse(signup.custom_responses)
            : signup.custom_responses;
          return Object.values(responses).includes(filterRole);
        }
        return false;
      });
    }

    // Sort
    filtered.sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case 'rating':
          cmp = (b.rating ?? 0) - (a.rating ?? 0);
          break;
        case 'name':
          cmp = a.player_name.localeCompare(b.player_name);
          break;
        case 'rank':
          cmp = (b.rank_order ?? -1) - (a.rank_order ?? -1);
          break;
        case 'signup_date':
        default:
          cmp = new Date(b.signed_up_at).getTime() - new Date(a.signed_up_at).getTime();
          break;
      }
      // Stable tiebreaker — prevent order from shifting on re-render
      return cmp !== 0 ? cmp : a.signup_id - b.signup_id;
    });

    return filtered;
  };

  // Get card fields sorted by cardOrder
  // Excludes core fields (like in_game_name) which are shown in the header
  const getCardFields = () => {
    if (!trial?.custom_fields) return [];
    return trial.custom_fields
      .filter(f => !f.isCore && (f.showOnCard || f.type === 'multiselect_characters'))
      .sort((a, b) => (a.cardOrder ?? 999) - (b.cardOrder ?? 999));
  };

  // Get field value from signup for display
  const getFieldValue = (signup: Signup, field: { field_id: string; type: string; label: string }) => {
    // Check custom_responses first
    if (signup.custom_responses) {
      const responses = typeof signup.custom_responses === 'string'
        ? JSON.parse(signup.custom_responses)
        : signup.custom_responses;
      if (responses[field.field_id] !== undefined) {
        return responses[field.field_id];
      }
    }
    // Fall back to direct properties for legacy fields
    const legacyMap: Record<string, keyof Signup> = {
      'current_rank': 'current_rank',
      'peak_rank': 'peak_rank',
      'roles_positions': 'roles_positions',
    };
    if (legacyMap[field.field_id]) {
      return signup[legacyMap[field.field_id]];
    }
    return null;
  };

  const fetchTrial = async () => {
    try {
      // We need to get the trial info - we'll need to add game_id to the props or fetch it
      const response = await fetch(`/api/committee/${uniId}/trials`, {
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        const foundTrial = data.trials.find((t: any) => t.trial_session_id === trialSessionId);
        if (foundTrial) {
          // Fetch the active trial to get public URL
          const activeResponse = await fetch(`/api/committee/${uniId}/trials/${foundTrial.game_id}/active`, {
            credentials: 'include',
          });
          if (activeResponse.ok) {
            const activeData = await activeResponse.json();
            setTrial(activeData.trial);
          }
        }
      }
    } catch (err) {
      console.error('Error fetching trial:', err);
    }
  };

  const fetchSignups = async () => {
    try {
      // Fetch all signups - filtering and sorting is done client-side
      const response = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/signups`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch signups');
      }

      const data = await response.json();
      setSignups(data.signups);
      setStats(data.stats);
      setLoading(false);
    } catch (err: any) {
      console.error('Error fetching signups:', err.message);
      setLoading(false);
    }
  };

  const handleStartTrials = async () => {
    const ok = await dialog.confirm({ message: 'Are you sure you want to start trials? This will lock signups and open the trials organiser.', variant: 'warning' });
    if (!ok) return;

    try {
      const response = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/start`, {
        method: 'PUT',
        credentials: 'include',
      });

      if (response.ok) {
        // Navigate to trials organisation page
        navigate(`/committee/${uniId}/trials/${trialSessionId}/organise`);
      } else {
        const data = await response.json();
        await dialog.alert({ message: data.error || 'Failed to start trials', variant: 'danger' });
      }
    } catch (err) {
      await dialog.alert({ message: 'Failed to start trials', variant: 'danger' });
    }
  };

  const handleCloseTrials = async () => {
    const ok = await dialog.confirm({ message: 'Are you sure you want to close this trial? This cannot be undone.', variant: 'danger' });
    if (!ok) return;

    try {
      const response = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/close`, {
        method: 'PUT',
        credentials: 'include',
      });

      if (response.ok) {
        await dialog.alert('Trial closed successfully!');
        onBack();
      } else {
        const data = await response.json();
        await dialog.alert({ message: data.error || 'Failed to close trial', variant: 'danger' });
      }
    } catch (err) {
      await dialog.alert({ message: 'Failed to close trial', variant: 'danger' });
    }
  };

  const handleExportCSV = async () => {
    setExportMsg('');
    try {
      const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/export`, { credentials: 'include' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setExportMsg(err.premium_required ? 'Trial export is a premium feature. Contact a platform admin to upgrade.' : (err.error || 'Export failed'));
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `trial-${trialSessionId}-export.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportMsg('Export failed');
    }
  };

  const fetchObserverTokens = async () => {
    const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/observers`, { credentials: 'include' });
    if (res.ok) setObserverTokens((await res.json()).tokens || []);
  };

  const handleCreateObserverToken = async () => {
    setObserverSaving(true);
    const res = await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/observers`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
      body: JSON.stringify({ label: observerLabel || null, expires_in_hours: 48 }),
    });
    setObserverSaving(false);
    if (res.ok) { setObserverLabel(''); fetchObserverTokens(); }
  };

  const handleRevokeObserverToken = async (tokenId: string) => {
    await fetch(`/api/committee/${uniId}/trials/${trialSessionId}/observers/${tokenId}`, { method: 'DELETE', credentials: 'include' });
    fetchObserverTokens();
  };

  // Update slider visually while dragging (local only, no API call)
  const handleRatingDrag = (signupId: number, rating: number) => {
    setPendingRatings(prev => ({ ...prev, [signupId]: rating }));
  };

  // Commit rating to server when slider is released
  const handleRatingCommit = async (signupId: number) => {
    const rating = pendingRatings[signupId];
    if (rating == null) return;

    // Clear pending state
    setPendingRatings(prev => {
      const next = { ...prev };
      delete next[signupId];
      return next;
    });

    try {
      const response = await fetch(`/api/committee/${uniId}/trials/signups/${signupId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ rating }),
      });

      if (response.ok) {
        fetchSignups();
      } else {
        const data = await response.json();
        await dialog.alert({ message: data.error || 'Failed to update rating', variant: 'danger' });
      }
    } catch (err) {
      await dialog.alert({ message: 'Failed to update rating', variant: 'danger' });
    }
  };

  const handleQuickStatus = async (signupId: number, status: string) => {
    try {
      const response = await fetch(`/api/committee/${uniId}/trials/signups/${signupId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ status }),
      });

      if (response.ok) {
        fetchSignups();
      } else {
        const data = await response.json();
        await dialog.alert({ message: data.error || 'Failed to update status', variant: 'danger' });
      }
    } catch (err) {
      await dialog.alert({ message: 'Failed to update status', variant: 'danger' });
    }
  };

  const handleToggleNoShow = async (signupId: number, currentNoShow: boolean) => {
    const newValue = !currentNoShow;
    const confirmed = await dialog.confirm({
      message: newValue
        ? 'Mark this player as a no-show? They will be excluded from trial recommendations until unmarked.'
        : 'Remove the no-show mark from this player? They will be included in recommendations again.',
      confirmLabel: newValue ? 'Mark No-Show' : 'Remove No-Show',
      variant: newValue ? 'danger' : 'default',
    });
    if (!confirmed) return;

    try {
      const response = await fetch(`/api/committee/${uniId}/trials/signups/${signupId}/no-show`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ no_show: newValue }),
      });

      if (response.ok) {
        fetchSignups();
      } else {
        const data = await response.json();
        await dialog.alert({ message: data.error || 'Failed to update no-show status', variant: 'danger' });
      }
    } catch {
      await dialog.alert({ message: 'Failed to update no-show status', variant: 'danger' });
    }
  };

  const copyPublicUrl = async () => {
    if (trial?.public_url) {
      const fullUrl = `${window.location.origin}${trial.public_url}`;
      navigator.clipboard.writeText(fullUrl);
      await dialog.alert('Public URL copied to clipboard!');
    }
  };

  const getStatusBadge = (status: string) => {
    const colors = {
      pending: { bg: '#f59e0b', text: '#ffffff' },
      accepted: { bg: '#10b981', text: '#ffffff' },
      rejected: { bg: '#ef4444', text: '#ffffff' },
      waitlist: { bg: '#6366f1', text: '#ffffff' },
    };

    const color = colors[status as keyof typeof colors] || colors.pending;

    return (
      <span
        className="px-2 py-1 rounded-full text-xs font-medium"
        style={{ backgroundColor: color.bg, color: color.text }}
      >
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="text-center py-12">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }}></div>
        <p className="mt-4" style={{ color: homeTheme.text.secondary }}>Loading signups...</p>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <button
          onClick={onBack}
          className="flex items-center gap-2 mb-4 text-sm font-medium transition-colors"
          style={{ color: homeTheme.accents.primary }}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Trials
        </button>

        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
              {trial?.title || 'Trial Signups'}
            </h2>
            <p style={{ color: homeTheme.text.secondary }}>
              {trial?.game_name}
            </p>
          </div>

          {trial && (
            <div className="flex flex-wrap gap-2">
              {trial.status === 'open' && (
                <>
                  <button
                    onClick={copyPublicUrl}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg font-medium border transition-colors"
                    style={{
                      borderColor: homeTheme.accents.primary,
                      color: homeTheme.accents.primary,
                    }}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                    </svg>
                    Copy Public URL
                  </button>
                  <button
                    onClick={() => navigate(`/committee/${uniId}/trials/${trialSessionId}/pre-trial`)}
                    className="px-4 py-2 rounded-lg font-medium transition-colors"
                    style={{
                      backgroundColor: homeTheme.accents.primary,
                      color: 'white',
                    }}
                  >
                    Pre-Trial Setup
                  </button>
                  <button
                    onClick={handleStartTrials}
                    className="px-4 py-2 rounded-lg font-medium transition-colors"
                    style={{
                      backgroundColor: '#f59e0b',
                      color: 'white',
                    }}
                  >
                    Start Trials
                  </button>
                </>
              )}
              {trial.status === 'in_progress' && (
                <>
                  <button
                    onClick={() => navigate(`/committee/${uniId}/trials/${trialSessionId}/organise`)}
                    className="px-4 py-2 rounded-lg font-medium transition-colors"
                    style={{
                      backgroundColor: homeTheme.accents.primary,
                      color: 'white',
                    }}
                  >
                    Organise Trials
                  </button>
                  <button
                    onClick={handleCloseTrials}
                    className="px-4 py-2 rounded-lg font-medium transition-colors"
                    style={{
                      backgroundColor: '#6b7280',
                      color: 'white',
                  }}
                  >
                    Close Trial
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-3 md:grid-cols-6 gap-4 mb-6">
          <div className="rounded-xl border p-3 sm:p-4" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
            <p className="text-xl sm:text-2xl font-bold" style={{ color: homeTheme.accents.primary }}>{stats.total}</p>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Total</p>
          </div>
          <div className="rounded-xl border p-3 sm:p-4" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
            <p className="text-xl sm:text-2xl font-bold" style={{ color: '#f59e0b' }}>{stats.pending}</p>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Pending</p>
          </div>
          <div className="rounded-xl border p-3 sm:p-4" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
            <p className="text-xl sm:text-2xl font-bold" style={{ color: '#10b981' }}>{stats.accepted}</p>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Accepted</p>
          </div>
          <div className="rounded-xl border p-3 sm:p-4" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
            <p className="text-xl sm:text-2xl font-bold" style={{ color: '#ef4444' }}>{stats.rejected}</p>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Rejected</p>
          </div>
          <div className="rounded-xl border p-3 sm:p-4" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
            <p className="text-xl sm:text-2xl font-bold" style={{ color: '#6366f1' }}>{stats.waitlist}</p>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Waitlist</p>
          </div>
          <div className="rounded-xl border p-3 sm:p-4" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
            <p className="text-xl sm:text-2xl font-bold" style={{ color: homeTheme.text.primary }}>{stats.average_rating || '-'}</p>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Avg Rating</p>
          </div>
        </div>
      )}

      {/* Premium Tools Bar */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button
          onClick={uniIsPremium ? handleExportCSV : undefined}
          className="flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-colors"
          style={{
            backgroundColor: uniIsPremium ? `${homeTheme.accents.primary}22` : homeTheme.background.secondary,
            color: uniIsPremium ? homeTheme.accents.primary : homeTheme.text.muted,
            cursor: uniIsPremium ? 'pointer' : 'default',
            border: `1px solid ${uniIsPremium ? `${homeTheme.accents.primary}44` : homeTheme.background.tertiary}`,
          }}
          title={uniIsPremium ? 'Export signups as CSV' : 'Upgrade to premium to export signups'}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Export CSV
          {!uniIsPremium && <PremiumBadge variant="uni" size={11} />}
        </button>

        <button
          onClick={uniIsPremium ? () => { const next = !showObserverPanel; setShowObserverPanel(next); if (next) fetchObserverTokens(); } : undefined}
          className="flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-colors"
          style={{
            backgroundColor: showObserverPanel
              ? `${homeTheme.accents.primary}33`
              : (uniIsPremium ? `${homeTheme.accents.primary}22` : homeTheme.background.secondary),
            color: uniIsPremium ? homeTheme.accents.primary : homeTheme.text.muted,
            cursor: uniIsPremium ? 'pointer' : 'default',
            border: `1px solid ${uniIsPremium ? `${homeTheme.accents.primary}44` : homeTheme.background.tertiary}`,
          }}
          title={uniIsPremium ? 'Manage read-only observer access links' : 'Upgrade to premium for observer links'}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
          </svg>
          Observer Links
          {!uniIsPremium && <PremiumBadge variant="uni" size={11} />}
        </button>
      </div>

      {/* Export message */}
      {exportMsg && (
        <div className="mb-4 p-3 rounded-lg border text-sm" style={{ borderColor: '#fbbf24', backgroundColor: '#fbbf2411', color: '#fbbf24' }}>
          {exportMsg}
        </div>
      )}

      {/* Observer Panel */}
      {showObserverPanel && uniIsPremium && (
        <div className="mb-6 rounded-xl border p-5" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}33` }}>
          <h3 className="text-base font-semibold mb-1" style={{ color: homeTheme.text.primary }}>Observer Access Links</h3>
          <p className="text-sm mb-4" style={{ color: homeTheme.text.secondary }}>
            Generate read-only links for coaches or scouts to view trial signups without committee access. Links expire after 48 hours.
          </p>

          {/* Create new token */}
          <div className="flex gap-2 mb-4">
            <input
              type="text"
              value={observerLabel}
              onChange={(e) => setObserverLabel(e.target.value)}
              placeholder="Label (e.g. Head Coach)"
              className="flex-1 px-3 py-2 rounded-lg border text-sm"
              style={{
                backgroundColor: homeTheme.background.tertiary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
                fontSize: '16px',
              }}
            />
            <button
              onClick={handleCreateObserverToken}
              disabled={observerSaving}
              className="px-4 py-2 rounded-lg font-medium text-sm transition-colors"
              style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
            >
              {observerSaving ? 'Creating...' : 'Generate Link'}
            </button>
          </div>

          {/* Token list */}
          {observerTokens.length === 0 ? (
            <p className="text-sm text-center py-3" style={{ color: homeTheme.text.muted }}>No observer links yet</p>
          ) : (
            <div className="space-y-2">
              {observerTokens.map(token => (
                <div
                  key={token.token_id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border text-sm"
                  style={{
                    borderColor: token.is_revoked ? '#ef444433' : `${homeTheme.accents.primary}22`,
                    backgroundColor: token.is_revoked ? '#ef444411' : homeTheme.background.tertiary,
                    opacity: token.is_revoked ? 0.6 : 1,
                  }}
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate" style={{ color: homeTheme.text.primary }}>
                      {token.label || 'Unnamed link'}
                      {token.is_revoked && (
                        <span className="ml-2 text-xs" style={{ color: '#ef4444' }}>Revoked</span>
                      )}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                      Created {new Date(token.created_at).toLocaleDateString()}
                      {token.expires_at && ` · Expires ${new Date(token.expires_at).toLocaleDateString()}`}
                    </p>
                  </div>
                  {!token.is_revoked && (
                    <button
                      onClick={() => handleRevokeObserverToken(token.token_id)}
                      className="px-3 py-1 rounded-lg text-xs font-medium transition-colors flex-shrink-0"
                      style={{ backgroundColor: '#ef444422', color: '#ef4444' }}
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Filters and Sort */}
      <div className="mb-6 flex flex-wrap gap-4">
        <div>
          <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Filter by Status</label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-4 py-2 rounded-lg border"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          >
            <option value="all">All</option>
            <option value="pending">Pending</option>
            <option value="accepted">Accepted</option>
            <option value="rejected">Rejected</option>
            <option value="waitlist">Waitlist</option>
          </select>
        </div>

        {getAvailableRoles().length > 0 && (
          <div>
            <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Filter by Role</label>
            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              className="px-4 py-2 rounded-lg border"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
            >
              <option value="all">All Roles</option>
              {getAvailableRoles().map(role => (
                <option key={role} value={role}>
                  {trial?.custom_role_config?.[role]?.displayName || role}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Sort By</label>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-4 py-2 rounded-lg border"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          >
            <option value="signup_date">Sign-up Date</option>
            <option value="rating">Rating</option>
            <option value="rank">Rank (Highest First)</option>
            <option value="name">Name</option>
          </select>
        </div>
      </div>

      {/* Signups List */}
      {signups.length === 0 ? (
        <div className="text-center py-12 rounded-xl border" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
          <p style={{ color: homeTheme.text.secondary }}>No signups yet</p>
        </div>
      ) : getFilteredAndSortedSignups().length === 0 ? (
        <div className="text-center py-12 rounded-xl border" style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
          <p style={{ color: homeTheme.text.secondary }}>No signups match the current filters</p>
        </div>
      ) : (
        <div className="space-y-4">
          {getFilteredAndSortedSignups().map((signup) => (
            <div
              key={signup.signup_id}
              className="rounded-xl border p-6"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: signup.no_show ? '#ef444444' : `${homeTheme.accents.primary}22`,
                opacity: signup.no_show ? 0.75 : 1,
              }}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  {/* Not Present badge */}
                  {signup.no_show && (
                    <span
                      className="px-2 py-1 rounded-full text-xs font-semibold"
                      style={{ backgroundColor: '#ef444433', color: '#ef4444' }}
                    >
                      Not Present
                    </span>
                  )}
                  {/* Rank Badge */}
                  {signup.rank_display_name && (
                    <div
                      className="flex items-center gap-2 px-2 py-1 rounded-lg"
                      style={{ backgroundColor: `${homeTheme.accents.primary}22` }}
                      title={signup.rank_display_name}
                    >
                      {signup.rank_icon_url && signup.rank_icon_url.trim() !== '' && !signup.rank_icon_url.includes('null') ? (
                        <img
                          src={signup.rank_icon_url}
                          alt={signup.rank_display_name}
                          className="w-12 h-12 object-contain"
                        />
                      ) : (
                        <span
                          className={`text-sm font-bold px-2 ${trial?.game_name === 'Splatoon 3' ? 'splatoon-rank' : ''}`}
                          style={{ color: homeTheme.text.primary }}
                        >
                          {signup.rank_display_name || signup.rank_name}
                        </span>
                      )}
                    </div>
                  )}
                  <div>
                    <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
                      {signup.player_name}
                    </h3>
                    <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                      {signup.in_game_name} • {signup.player_email}
                    </p>
                  </div>
                </div>
                {getStatusBadge(signup.status)}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 mb-4 text-sm">
                {/* Render card fields in configured order */}
                {getCardFields().map(field => {
                  // Handle multiselect_characters (Mains)
                  if (field.type === 'multiselect_characters') {
                    const hasCharacters = (signup.character_details && signup.character_details.length > 0) ||
                      (signup.character_names && signup.character_names.length > 0) || signup.main_characters;
                    if (!hasCharacters) return null;

                    return (
                      <div key={field.field_id}>
                        <p className="font-medium mb-2" style={{ color: homeTheme.text.secondary }}>{field.label || 'Mains'}</p>
                        {signup.character_details && Array.isArray(signup.character_details) && signup.character_details.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {[...signup.character_details]
                              .sort((a: any, b: any) => {
                                if (a.character_id === signup.main_character_id) return -1;
                                if (b.character_id === signup.main_character_id) return 1;
                                return 0;
                              })
                              .map((char: any) => {
                                const isMain = char.character_id === signup.main_character_id;
                                const iconUrl = (isMain && char.icon_main_url) ? char.icon_main_url : char.icon_url;

                                return iconUrl ? (
                                  <div key={char.character_id} className="relative group" title={char.character_name}>
                                    <img
                                      src={iconUrl}
                                      alt={char.character_name}
                                      className="w-14 h-14 object-contain rounded-lg border-2 transition-all"
                                      style={{
                                        borderColor: isMain ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
                                        boxShadow: isMain ? `0 0 6px ${homeTheme.accents.primary}` : 'none'
                                      }}
                                    />
                                    {isMain && (
                                      <span className="absolute -top-1 -right-1 text-xs" style={{ color: homeTheme.accents.primary, textShadow: '0 0 3px black' }}>★</span>
                                    )}
                                  </div>
                                ) : (
                                  <span
                                    key={char.character_id}
                                    className="text-xs px-2 py-1 rounded flex items-center gap-1"
                                    style={{
                                      backgroundColor: isMain ? homeTheme.accents.primary : homeTheme.accents.primary + '11',
                                      color: isMain ? 'white' : homeTheme.text.primary,
                                      fontWeight: isMain ? 'bold' : 'normal'
                                    }}
                                    title={char.character_name}
                                  >
                                    {isMain && <span style={{ fontSize: '0.7em' }}>★</span>}
                                    {char.character_name}
                                  </span>
                                );
                              })}
                          </div>
                        ) : signup.character_names && signup.character_names.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {signup.character_names.slice(0, 3).map((name: string) => {
                              const isMain = name === signup.main_character_name;
                              return (
                                <span
                                  key={name}
                                  className="text-xs px-2 py-1 rounded flex items-center gap-1"
                                  style={{
                                    backgroundColor: isMain ? homeTheme.accents.primary : homeTheme.accents.primary + '11',
                                    color: isMain ? 'white' : homeTheme.text.primary,
                                    fontWeight: isMain ? 'bold' : 'normal'
                                  }}
                                >
                                  {isMain && <span style={{ fontSize: '0.7em' }}>★</span>}
                                  {name}
                                </span>
                              );
                            })}
                            {signup.character_names.length > 3 && (
                              <span className="text-xs px-2 py-1" style={{ color: homeTheme.text.muted }}>
                                +{signup.character_names.length - 3}
                              </span>
                            )}
                          </div>
                        ) : (
                          <p style={{ color: homeTheme.text.primary }}>{signup.main_characters}</p>
                        )}
                      </div>
                    );
                  }

                  // Handle other field types (text, textarea, select, rank_selector, role_selector)
                  const value = getFieldValue(signup, field);
                  if (!value) return null;

                  // Truncate long text for textarea fields
                  const displayValue = field.type === 'textarea' && typeof value === 'string' && value.length > 50
                    ? value.substring(0, 50) + '...'
                    : value;

                  return (
                    <div key={field.field_id}>
                      <p className="font-medium" style={{ color: homeTheme.text.secondary }}>{field.label}</p>
                      <p style={{ color: homeTheme.text.primary }} className={field.type === 'textarea' ? 'truncate' : ''}>
                        {displayValue}
                      </p>
                    </div>
                  );
                })}

                {/* Signed Up date is always shown last */}
                <div>
                  <p className="font-medium" style={{ color: homeTheme.text.secondary }}>Signed Up</p>
                  <p style={{ color: homeTheme.text.primary }}>
                    {new Date(signup.signed_up_at).toLocaleDateString()}
                  </p>
                </div>
              </div>

              {/* Rating (1-10 slider) */}
              {(() => {
                const displayRating = pendingRatings[signup.signup_id] ?? signup.rating;
                const ratingValue = Number(displayRating) || 5;
                return (
                  <div className="mb-4">
                    <p className="text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Rating</p>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min="1"
                        max="10"
                        step="0.1"
                        value={displayRating ?? 5}
                        onChange={(e) => handleRatingDrag(signup.signup_id, parseFloat(e.target.value))}
                        onPointerUp={() => handleRatingCommit(signup.signup_id)}
                        onTouchEnd={() => handleRatingCommit(signup.signup_id)}
                        className="w-full sm:w-40 h-3 sm:h-2 rounded-lg appearance-none cursor-pointer"
                        style={{
                          background: `linear-gradient(to right, ${getRatingColor(ratingValue)} 0%, ${getRatingColor(ratingValue)} ${(ratingValue - 1) / 9 * 100}%, #374151 ${(ratingValue - 1) / 9 * 100}%, #374151 100%)`,
                        }}
                      />
                      <span
                        className="text-lg font-bold min-w-[3rem] text-center px-2 py-1 rounded"
                        style={{
                          color: getRatingColor(ratingValue),
                          backgroundColor: `${getRatingColor(ratingValue)}22`,
                        }}
                      >
                        {displayRating != null ? Number(displayRating).toFixed(1) : '-'}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Actions */}
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setSelectedSignup(signup.signup_id)}
                  className="px-4 py-2 rounded-lg font-medium border transition-colors"
                  style={{
                    borderColor: homeTheme.accents.primary,
                    color: homeTheme.accents.primary,
                  }}
                >
                  View Details {signup.comment_count > 0 && `(${signup.comment_count} comments)`}
                </button>
                {signup.status === 'pending' && !signup.no_show && (
                  <>
                    <button
                      onClick={() => handleQuickStatus(signup.signup_id, 'accepted')}
                      className="px-4 py-2 rounded-lg font-medium transition-colors"
                      style={{ backgroundColor: '#10b981', color: 'white' }}
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => handleQuickStatus(signup.signup_id, 'rejected')}
                      className="px-4 py-2 rounded-lg font-medium transition-colors"
                      style={{ backgroundColor: '#ef4444', color: 'white' }}
                    >
                      Reject
                    </button>
                  </>
                )}
                <button
                  onClick={() => handleToggleNoShow(signup.signup_id, !!signup.no_show)}
                  className="px-4 py-2 rounded-lg font-medium border transition-colors text-sm"
                  style={{
                    borderColor: signup.no_show ? '#6b7280' : '#ef444466',
                    color: signup.no_show ? homeTheme.text.secondary : '#ef4444',
                  }}
                  title={signup.no_show ? 'Mark as present (player returns to unassigned list)' : 'Mark as not present (excludes from auto-assign and AI)'}
                >
                  {signup.no_show ? 'Mark as Present' : 'Mark Not Present'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Signup Details Modal */}
      {selectedSignup && (
        <SignupDetailsModal
          isOpen={true}
          onClose={() => setSelectedSignup(null)}
          uniId={uniId}
          signupId={selectedSignup}
          onSignupUpdated={fetchSignups}
        />
      )}
    </div>
  );
};

export default TrialSignupsList;
