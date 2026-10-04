import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import SignupDetailsModal from './SignupDetailsModal';
import PremiumBadge from '../shared/PremiumBadge';
import { MultiSelectCharacters } from '../shared/MultiSelectCharacters';
import * as committeeService from '../../services/committeeService';
import type { TrialDiscordMember } from '../../services/committeeService';
import DiscordMemberPicker from './DiscordMemberPicker';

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
  player_email: string | null;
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
  initial_seeding?: number | null;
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
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [trial, setTrial] = useState<Trial | null>(null);
  const [signups, setSignups] = useState<Signup[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const [showAddPlayerModal, setShowAddPlayerModal] = useState(false);
  const [addPlayerForm, setAddPlayerForm] = useState({
    player_name: '',
    player_email: '',
    discord_username: '',
    rank_id: '' as string | number,
    status: 'pending' as 'pending' | 'accepted' | 'rejected' | 'waitlist',
    evaluator_notes: '',
    customResponses: {} as Record<string, unknown>,
  });
  const [addPlayerSaving, setAddPlayerSaving] = useState(false);
  const [addPlayerError, setAddPlayerError] = useState<string | null>(null);
  const [addPlayerMode, setAddPlayerMode] = useState<'discord' | 'manual'>('discord');
  const [discordSelected, setDiscordSelected] = useState<TrialDiscordMember[]>([]);
  const [addPlayerNotice, setAddPlayerNotice] = useState<string | null>(null);
  const [gameRanks, setGameRanks] = useState<{ rank_id: number; rank_name: string; rank_tier: string | null; rank_display_name: string }[]>([]);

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
          // Sort by pre-trial evaluation (initial_seeding) when available; fall back to rating
          cmp = (b.initial_seeding ?? b.rating ?? 0) - (a.initial_seeding ?? a.rating ?? 0);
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
      // Stable tiebreaker - prevent order from shifting on re-render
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
      const data = await committeeService.getTrials(uniId);
      const foundTrial = data.trials.find((t: any) => t.trial_session_id === trialSessionId);
      if (foundTrial) {
        const activeData = await committeeService.getActiveTrialForGame(uniId, foundTrial.game_id);
        if (activeData?.trial) setTrial(activeData.trial as unknown as Trial);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load trial details');
    }
  };

  const fetchSignups = async () => {
    try {
      const data = await committeeService.getTrialSignups(uniId, trialSessionId);
      setSignups(data.signups as unknown as Signup[]);
      setStats(data.stats as unknown as Stats);
      setIsLoading(false);
    } catch (err: any) {
      setError(err.message || 'Failed to load signups');
      setIsLoading(false);
    }
  };


  const handleCloseTrials = async () => {
    const ok = await dialog.confirm({ message: 'Are you sure you want to close this trial? This cannot be undone.', variant: 'danger' });
    if (!ok) return;

    try {
      await committeeService.closeTrial(uniId, trialSessionId);
      await dialog.alert('Trial closed successfully!');
      onBack();
    } catch (err: any) {
      await dialog.alert({ message: err.message || 'Failed to close trial', variant: 'danger' });
    }
  };

  const handleExportCSV = async () => {
    setExportMsg('');
    try {
      const blob = await committeeService.exportTrial(uniId, trialSessionId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `trial-${trialSessionId}-export.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportMsg(err instanceof Error ? err.message : 'Export failed');
    }
  };

  const fetchObserverTokens = async () => {
    try {
      const data = await committeeService.getTrialObservers(uniId, trialSessionId);
      setObserverTokens(data.tokens || []);
    } catch {
      // Non-critical - observer panel may be hidden
    }
  };

  const handleCreateObserverToken = async () => {
    setObserverSaving(true);
    try {
      await committeeService.createTrialObserver(uniId, trialSessionId, { label: observerLabel || null, expires_in_hours: 48 });
      setObserverLabel('');
      fetchObserverTokens();
    } catch {
      // Non-critical
    } finally {
      setObserverSaving(false);
    }
  };

  const handleRevokeObserverToken = async (tokenId: string) => {
    try {
      await committeeService.deleteTrialObserver(uniId, trialSessionId, tokenId);
      fetchObserverTokens();
    } catch {
      // Non-critical
    }
  };

  const fetchGameRanks = async (gameId: number) => {
    try {
      const res = await fetch(`/api/trials/games/${gameId}/ranks`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setGameRanks(data.ranks || []);
      }
    } catch {
      // Non-critical - rank selector degrades gracefully
    }
  };

  const handleOpenAddPlayerModal = () => {
    setAddPlayerForm({ player_name: '', player_email: '', discord_username: '', rank_id: '', status: 'pending', evaluator_notes: '', customResponses: {} });
    setAddPlayerError(null);
    setAddPlayerNotice(null);
    setDiscordSelected([]);
    setAddPlayerMode('discord');
    if (trial?.game_id) fetchGameRanks(trial.game_id);
    setShowAddPlayerModal(true);
  };

  const handleAddDiscordMembers = async () => {
    if (discordSelected.length === 0) {
      setAddPlayerError('Select at least one Discord member');
      return;
    }
    setAddPlayerSaving(true);
    setAddPlayerError(null);
    setAddPlayerNotice(null);
    try {
      const result = await committeeService.addDiscordSignups(uniId, trialSessionId, {
        discord_user_ids: discordSelected.map(m => m.id),
        status: addPlayerForm.status,
        rank_id: addPlayerForm.rank_id ? Number(addPlayerForm.rank_id) : null,
        evaluator_notes: addPlayerForm.evaluator_notes.trim() || null,
      });
      fetchSignups();
      const alreadyAdded = result.skipped.filter(s => s.reason === 'already_added').length;
      const leftServer = result.skipped.filter(s => s.reason === 'not_in_server').length;
      if (result.skipped.length === 0) {
        setShowAddPlayerModal(false);
        return;
      }
      const parts = [`Added ${result.added.length} player${result.added.length === 1 ? '' : 's'}.`];
      if (alreadyAdded) parts.push(`${alreadyAdded} already on this trial.`);
      if (leftServer) parts.push(`${leftServer} no longer in the Discord server.`);
      setAddPlayerNotice(parts.join(' '));
      setDiscordSelected([]);
    } catch (err: any) {
      setAddPlayerError(err.message || 'Failed to add Discord members');
    } finally {
      setAddPlayerSaving(false);
    }
  };

  const handleAddPlayer = async () => {
    if (!addPlayerForm.player_name.trim()) {
      setAddPlayerError('Player name is required');
      return;
    }
    if (!addPlayerForm.player_email.trim() && !addPlayerForm.discord_username.trim()) {
      setAddPlayerError('Provide an email or a Discord username so the player can be contacted');
      return;
    }
    setAddPlayerSaving(true);
    setAddPlayerError(null);
    try {
      await committeeService.addManualSignup(uniId, trialSessionId, {
        player_name: addPlayerForm.player_name.trim(),
        player_email: addPlayerForm.player_email.trim() || null,
        discord_username: addPlayerForm.discord_username.trim() || null,
        rank_id: addPlayerForm.rank_id ? Number(addPlayerForm.rank_id) : null,
        status: addPlayerForm.status,
        evaluator_notes: addPlayerForm.evaluator_notes.trim() || null,
        custom_responses: Object.keys(addPlayerForm.customResponses).length > 0 ? addPlayerForm.customResponses : undefined,
      });
      setShowAddPlayerModal(false);
      fetchSignups();
    } catch (err: any) {
      setAddPlayerError(err.message || 'Failed to add player');
    } finally {
      setAddPlayerSaving(false);
    }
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
      await committeeService.updateSignup(uniId, signupId, { rating });
      fetchSignups();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update rating', variant: 'danger' });
    }
  };

  const handleQuickStatus = async (signupId: number, status: string) => {
    try {
      await committeeService.updateSignup(uniId, signupId, { status });
      fetchSignups();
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
      variant: newValue ? 'danger' : 'info',
    });
    if (!confirmed) return;

    try {
      await committeeService.markSignupNoShow(uniId, trialSessionId, signupId, newValue);
      fetchSignups();
    } catch (err: any) {
      await dialog.alert({ message: err.message || 'Failed to update no-show status', variant: 'danger' });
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

  if (isLoading) {
    return (
      <div className="text-center py-12">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }}></div>
        <p className="mt-4" style={{ color: homeTheme.text.secondary }}>Loading signups...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-500 bg-red-50 p-4 flex items-start gap-3">
        <svg className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        </svg>
        <p className="text-red-700 text-sm">{error}</p>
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
              <button
                onClick={handleOpenAddPlayerModal}
                className="flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors"
                style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary, border: `1px solid ${homeTheme.accents.primary}44` }}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add Player
              </button>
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
                    onClick={() => {
                      if (!localStorage.getItem('demo_completed')) {
                        setShowDemoModal(true);
                        return;
                      }
                      navigate(`/committee/${uniId}/trials/${trialSessionId}/pre-trial`);
                    }}
                    className="px-4 py-2 rounded-lg font-medium transition-colors"
                    style={{
                      backgroundColor: homeTheme.accents.primary,
                      color: 'white',
                    }}
                  >
                    Pre-Trial Setup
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
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>Avg Evaluation</p>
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
            <option value="rating">Pre-Trial Evaluation</option>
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
                      {[signup.in_game_name, signup.player_email || (signup.discord_username ? `@${signup.discord_username}` : null)].filter(Boolean).join(' • ')}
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
                      (signup.character_names && signup.character_names.length > 0);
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
                        ) : null}
                      </div>
                    );
                  }

                  // Handle rank_selector - show icon + display name from joined rank data
                  if (field.type === 'rank_selector') {
                    if (!signup.rank_display_name && !signup.rank_name) return null;
                    return (
                      <div key={field.field_id}>
                        <p className="font-medium mb-1" style={{ color: homeTheme.text.secondary }}>{field.label}</p>
                        <div className="flex items-center gap-2">
                          {signup.rank_icon_url && (
                            <img
                              src={signup.rank_icon_url}
                              alt={signup.rank_display_name || ''}
                              className="w-6 h-6 object-contain"
                            />
                          )}
                          <span style={{ color: homeTheme.text.primary }}>
                            {signup.rank_display_name || signup.rank_name}
                          </span>
                        </div>
                      </div>
                    );
                  }

                  // Handle other field types (text, textarea, select, role_selector)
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

              {/* Rating section — editable pre-trial evaluation when open; read-only when trial is live or closed */}
              {trial?.status === 'open' ? (() => {
                const displayRating = pendingRatings[signup.signup_id] ?? signup.rating;
                const ratingValue = Number(displayRating) || 5;
                return (
                  <div className="mb-4">
                    <p className="text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Pre-Trial Evaluation</p>
                    <div className="flex items-center gap-3 flex-wrap">
                      <input
                        type="range"
                        min="1"
                        max="10"
                        step="0.1"
                        value={displayRating ?? 5}
                        onChange={(e) => handleRatingDrag(signup.signup_id, parseFloat(e.target.value))}
                        onPointerUp={() => handleRatingCommit(signup.signup_id)}
                        onTouchEnd={() => handleRatingCommit(signup.signup_id)}
                        className="flex-1 min-w-[8rem] h-3 sm:h-2 rounded-lg appearance-none cursor-pointer"
                        style={{
                          background: `linear-gradient(to right, ${getRatingColor(ratingValue)} 0%, ${getRatingColor(ratingValue)} ${(ratingValue - 1) / 9 * 100}%, #374151 ${(ratingValue - 1) / 9 * 100}%, #374151 100%)`,
                        }}
                      />
                      <input
                        type="number"
                        min="1"
                        max="10"
                        step="0.1"
                        value={displayRating != null ? Number(displayRating).toFixed(1) : ''}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!isNaN(v) && v >= 1 && v <= 10) {
                            handleRatingDrag(signup.signup_id, Math.round(v * 10) / 10);
                          }
                        }}
                        onBlur={() => handleRatingCommit(signup.signup_id)}
                        onKeyDown={(e) => { if (e.key === 'Enter') handleRatingCommit(signup.signup_id); }}
                        className="w-20 text-center font-bold px-2 py-1 rounded border text-sm"
                        style={{
                          color: getRatingColor(ratingValue),
                          backgroundColor: `${getRatingColor(ratingValue)}22`,
                          borderColor: `${getRatingColor(ratingValue)}55`,
                          fontSize: '16px',
                        }}
                      />
                    </div>
                  </div>
                );
              })() : signup.initial_seeding != null ? (
                <div className="mb-4">
                  <p className="text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Pre-Trial Evaluation</p>
                  <div className="flex items-center gap-2">
                    <span
                      className="text-lg font-bold px-3 py-1 rounded-lg"
                      style={{
                        color: getRatingColor(Number(signup.initial_seeding)),
                        backgroundColor: `${getRatingColor(Number(signup.initial_seeding))}22`,
                        border: `1px solid ${getRatingColor(Number(signup.initial_seeding))}44`,
                      }}
                    >
                      {Number(signup.initial_seeding).toFixed(1)}
                    </span>
                    <span className="text-xs" style={{ color: homeTheme.text.muted }}>/ 10</span>
                  </div>
                </div>
              ) : null}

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

      {/* Add Player Modal */}
      {showAddPlayerModal && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div
            className="rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
            style={{ backgroundColor: homeTheme.background.secondary }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-player-title"
          >
            {/* Modal Header */}
            <div className="p-6 border-b flex items-center justify-between sticky top-0 z-10" style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}>
              <h3 id="add-player-title" className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>Add Players</h3>
              <button
                onClick={() => setShowAddPlayerModal(false)}
                aria-label="Close"
                className="p-2 rounded-lg transition-colors"
                style={{ color: homeTheme.text.muted }}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg" role="tablist" aria-label="How to add players" style={{ backgroundColor: homeTheme.background.tertiary }}>
                {([['discord', 'From Discord'], ['manual', 'Manual entry']] as const).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={addPlayerMode === mode}
                    onClick={() => { setAddPlayerMode(mode); setAddPlayerError(null); setAddPlayerNotice(null); }}
                    className="px-3 py-2 rounded-md text-sm font-medium min-h-[44px] transition-colors"
                    style={addPlayerMode === mode
                      ? { backgroundColor: homeTheme.accents.primary, color: 'white' }
                      : { color: homeTheme.text.muted }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {addPlayerError && (
                <div role="alert" className="p-3 rounded-lg border text-sm" style={{ borderColor: '#ef4444', backgroundColor: '#ef444411', color: '#ef4444' }}>
                  {addPlayerError}
                </div>
              )}
              {addPlayerNotice && (
                <div role="status" className="p-3 rounded-lg border text-sm" style={{ borderColor: '#f59e0b', backgroundColor: '#f59e0b11', color: '#f59e0b' }}>
                  {addPlayerNotice}
                </div>
              )}

              {addPlayerMode === 'discord' && (
                <>
                  <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                    Pick members from your Discord server. They do not need a platform account, and the trial bot will still move them between voice channels.
                  </p>
                  <DiscordMemberPicker
                    uniId={uniId}
                    trialSessionId={trialSessionId}
                    selected={discordSelected}
                    onChange={setDiscordSelected}
                  />
                </>
              )}

              {addPlayerMode === 'manual' && (<>
              {/* Player Name */}
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
                  Player Name <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  value={addPlayerForm.player_name}
                  onChange={(e) => setAddPlayerForm(f => ({ ...f, player_name: e.target.value }))}
                  placeholder="Full name or in-game name"
                  className="w-full px-3 py-2 rounded-lg border"
                  style={{ backgroundColor: homeTheme.background.tertiary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                />
              </div>

              {/* Email */}
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Email</label>
                <input
                  type="email"
                  value={addPlayerForm.player_email}
                  onChange={(e) => setAddPlayerForm(f => ({ ...f, player_email: e.target.value }))}
                  placeholder="player@email.com"
                  className="w-full px-3 py-2 rounded-lg border"
                  style={{ backgroundColor: homeTheme.background.tertiary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                />
              </div>

              {/* Discord */}
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Discord Username</label>
                <input
                  type="text"
                  value={addPlayerForm.discord_username}
                  onChange={(e) => setAddPlayerForm(f => ({ ...f, discord_username: e.target.value }))}
                  placeholder="username or username#0000"
                  className="w-full px-3 py-2 rounded-lg border"
                  style={{ backgroundColor: homeTheme.background.tertiary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                />
                <p className="mt-1 text-xs" style={{ color: homeTheme.text.muted }}>An email or Discord username is required.</p>
              </div>
              </>)}

              {/* Rank */}
              {gameRanks.length > 0 && (
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Rank</label>
                  <select
                    value={addPlayerForm.rank_id}
                    onChange={(e) => setAddPlayerForm(f => ({ ...f, rank_id: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border"
                    style={{ backgroundColor: homeTheme.background.tertiary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary }}
                  >
                    <option value="">-- No rank --</option>
                    {gameRanks.map(rank => (
                      <option key={rank.rank_id} value={rank.rank_id}>{rank.rank_display_name}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Status */}
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Initial Status</label>
                <select
                  value={addPlayerForm.status}
                  onChange={(e) => setAddPlayerForm(f => ({ ...f, status: e.target.value as typeof f.status }))}
                  className="w-full px-3 py-2 rounded-lg border"
                  style={{ backgroundColor: homeTheme.background.tertiary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary }}
                >
                  <option value="pending">Pending</option>
                  <option value="accepted">Accepted</option>
                  <option value="rejected">Rejected</option>
                  <option value="waitlist">Waitlist</option>
                </select>
              </div>

              {/* Role selector - rendered if trial has role_selector custom fields */}
              {addPlayerMode === 'manual' && trial?.custom_fields?.some(f => f.type === 'role_selector') && trial.custom_role_config && (
                trial.custom_fields.filter(f => f.type === 'role_selector').map(field => {
                  const selected: string[] = (addPlayerForm.customResponses[field.field_id] as string[]) || [];
                  return (
                    <div key={field.field_id}>
                      <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>{field.label || 'Roles'}</label>
                      <div className="flex flex-wrap gap-2">
                        {Object.keys(trial.custom_role_config!).map(role => {
                          const active = selected.includes(role);
                          return (
                            <button
                              key={role}
                              type="button"
                              onClick={() => {
                                const next = active ? selected.filter(r => r !== role) : [...selected, role];
                                setAddPlayerForm(f => ({ ...f, customResponses: { ...f.customResponses, [field.field_id]: next } }));
                              }}
                              className="px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors"
                              style={active
                                ? { backgroundColor: `${homeTheme.accents.primary}33`, borderColor: homeTheme.accents.primary, color: homeTheme.accents.primary }
                                : { backgroundColor: homeTheme.background.tertiary, borderColor: `${homeTheme.accents.primary}22`, color: homeTheme.text.muted }}
                            >
                              {role}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}

              {/* Character/weapon selector - rendered if trial has multiselect_characters custom fields */}
              {addPlayerMode === 'manual' && trial?.custom_fields?.some(f => f.type === 'multiselect_characters') && trial.game_id && (
                trial.custom_fields.filter(f => f.type === 'multiselect_characters').map(field => (
                  <div key={field.field_id}>
                    <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>{field.label || 'Characters / Weapons'}</label>
                    <MultiSelectCharacters
                      gameId={trial.game_id}
                      value={(addPlayerForm.customResponses[field.field_id] as { character_ids: number[]; main_character_id?: number }) || { character_ids: [] }}
                      onChange={sel => setAddPlayerForm(f => ({ ...f, customResponses: { ...f.customResponses, [field.field_id]: sel } }))}
                      characterRoleMappings={null}
                    />
                  </div>
                ))
              )}

              {/* Evaluator Notes */}
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Notes</label>
                <textarea
                  value={addPlayerForm.evaluator_notes}
                  onChange={(e) => setAddPlayerForm(f => ({ ...f, evaluator_notes: e.target.value }))}
                  rows={3}
                  placeholder="Optional evaluator notes about this player"
                  className="w-full px-3 py-2 rounded-lg border resize-none"
                  style={{ backgroundColor: homeTheme.background.tertiary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                />
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowAddPlayerModal(false)}
                  className="flex-1 px-4 py-2 rounded-lg font-medium border transition-colors"
                  style={{ borderColor: `${homeTheme.accents.primary}44`, color: homeTheme.text.secondary }}
                >
                  Cancel
                </button>
                <button
                  onClick={addPlayerMode === 'discord' ? handleAddDiscordMembers : handleAddPlayer}
                  disabled={addPlayerSaving || (addPlayerMode === 'discord' ? discordSelected.length === 0 : !addPlayerForm.player_name.trim())}
                  className="flex-1 px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50 min-h-[44px]"
                  style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
                >
                  {addPlayerSaving
                    ? 'Adding...'
                    : addPlayerMode === 'discord' && discordSelected.length > 1
                      ? `Add ${discordSelected.length} Players`
                      : 'Add Player'}
                </button>
              </div>
            </div>
          </div>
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

      {/* Try-demo-first modal */}
      {showDemoModal && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 1000,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            backgroundColor: 'rgba(0,0,0,0.65)',
          }}
          onClick={() => setShowDemoModal(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              backgroundColor: homeTheme.background.secondary,
              border: `1px solid ${homeTheme.accents.primary}33`,
              borderRadius: 20,
              padding: '36px 40px',
              maxWidth: 440,
              width: '90%',
              textAlign: 'center',
              boxShadow: `0 12px 48px rgba(0,0,0,0.55), 0 0 0 1px ${homeTheme.accents.primary}18`,
            }}
          >
            <div style={{
              width: 56, height: 56, borderRadius: '50%', margin: '0 auto 20px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: `linear-gradient(135deg, ${homeTheme.accents.primary}33, ${homeTheme.accents.secondary}33)`,
              border: `1.5px solid ${homeTheme.accents.primary}55`,
            }}>
              <svg width="28" height="28" fill="none" stroke={homeTheme.accents.primary} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M5 3l14 9-14 9V3z" />
              </svg>
            </div>
            <h2 style={{ color: homeTheme.text.primary, fontSize: 20, fontWeight: 700, marginBottom: 10 }}>
              Try the demo first?
            </h2>
            <p style={{ color: homeTheme.text.secondary, fontSize: 14, lineHeight: 1.6, marginBottom: 28 }}>
              The interactive demo walks you through the full trial flow in about 5 minutes. It's the fastest way to get comfortable before running your first real trial.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                onClick={() => navigate('/committee/demo/trials/1/pre-trial')}
                style={{
                  padding: '10px 24px',
                  borderRadius: 12,
                  fontWeight: 600,
                  fontSize: 14,
                  color: 'white',
                  background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                Try Demo
              </button>
              <button
                onClick={() => {
                  setShowDemoModal(false);
                  navigate(`/committee/${uniId}/trials/${trialSessionId}/pre-trial`);
                }}
                style={{
                  padding: '10px 24px',
                  borderRadius: 12,
                  fontWeight: 600,
                  fontSize: 14,
                  color: homeTheme.text.secondary,
                  background: 'transparent',
                  border: `1px solid ${homeTheme.accents.primary}44`,
                  cursor: 'pointer',
                }}
              >
                Continue Anyway
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TrialSignupsList;
