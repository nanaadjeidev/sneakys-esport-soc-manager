import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import type { MetricDefinition } from '../../types';

interface PlayerMain {
  id: string;
  name: string;
  icon: string;
  icon_main?: string;
}

interface GameRank {
  rank_id: number;
  rank_name: string;
  rank_tier?: string | null;
  icon_url?: string | null;
  display_name: string;
}

interface Signup {
  signup_id: number;
  player_name: string;
  in_game_name: string;
  current_rank: string;
  roles: string;
  rating: number | null;
  pre_trial_rank: number | null;
  mains: PlayerMain[];
  signed_up_at: string;
  gameRank?: GameRank | null;
}

interface Trial {
  trial_session_id: number;
  title: string;
  status: string;
  game_id: number;
  game_name: string;
}

// Game duration constants for round estimation
const GAME_DURATIONS: Record<string, { defaultMins: number; modes?: { label: string; mins: number }[] }> = {
  'Splatoon 3':        { defaultMins: 7 },
  'Rocket League':     { defaultMins: 8 },
  'Overwatch 2':       { defaultMins: 15 },
  'Valorant':          { defaultMins: 50, modes: [
    { label: 'Competitive', mins: 50 },
    { label: 'Swift Play', mins: 20 },
  ]},
  'Counter-Strike 2':  { defaultMins: 45, modes: [
    { label: 'Competitive', mins: 45 },
    { label: 'Short Match', mins: 20 },
  ]},
  'League of Legends': { defaultMins: 35 },
  'Rainbow Six Siege':  { defaultMins: 25 },
};
const SETUP_BUFFER_MINS = 4;
const TIME_OPTIONS = [
  { label: '1 hour', mins: 60 },
  { label: '1.5 hours', mins: 90 },
  { label: '2 hours', mins: 120 },
  { label: '2.5 hours', mins: 150 },
  { label: '3 hours', mins: 180 },
  { label: '4 hours', mins: 240 },
  { label: '5 hours', mins: 300 },
  { label: '6 hours', mins: 360 },
  { label: '8 hours', mins: 480 },
  { label: '10 hours', mins: 600 },
];

// Color coding for 1-10 rating scale
const getRatingColor = (rating: number): string => {
  if (rating < 3) return '#ef4444';      // red
  if (rating < 5) return '#f97316';      // orange
  if (rating < 7) return '#eab308';      // yellow
  if (rating < 9) return '#84cc16';      // lime
  return '#22c55e';                       // green
};

// Static player card (no drag)
const PlayerCard: React.FC<{
  signup: Signup;
  index: number;
}> = ({ signup, index }) => {
  return (
    <div
      className="flex items-center gap-4 p-4 rounded-lg border mb-2"
      style={{
        backgroundColor: homeTheme.background.secondary,
        borderColor: `${homeTheme.accents.primary}22`,
      }}
    >
      {/* Rank Number */}
      <div
        className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg flex-shrink-0"
        style={{
          backgroundColor: `${homeTheme.accents.primary}22`,
          color: homeTheme.accents.primary,
        }}
      >
        {index + 1}
      </div>

      {/* Player Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-bold truncate" style={{ color: homeTheme.text.primary }}>
            {signup.in_game_name || signup.player_name}
          </span>
          <span className="text-sm flex-shrink-0" style={{ color: homeTheme.text.muted }}>
            ({signup.player_name})
          </span>
        </div>
        <div className="flex items-center gap-3 mt-1 text-sm">
          {/* Game Rank with Icon */}
          <div className="flex items-center gap-1">
            {signup.gameRank?.icon_url ? (
              <img
                src={signup.gameRank.icon_url}
                alt={signup.gameRank.display_name}
                className="w-5 h-5 object-contain"
                title={signup.gameRank.display_name}
              />
            ) : null}
            <span style={{ color: homeTheme.text.secondary }}>
              {signup.gameRank?.display_name || signup.current_rank}
            </span>
          </div>
          {signup.roles && (
            <span style={{ color: homeTheme.text.muted }}>
              {signup.roles}
            </span>
          )}
        </div>
      </div>

      {/* Mains */}
      {signup.mains && signup.mains.length > 0 && (
        <div className="flex items-center gap-1 flex-shrink-0">
          {signup.mains.slice(0, 3).map((main, idx) => (
            <img
              key={main.id}
              src={idx === 0 && main.icon_main ? main.icon_main : main.icon}
              alt={main.name}
              title={main.name}
              className="w-8 h-8 rounded border"
              style={{
                borderColor: idx === 0 ? '#eab308' : `${homeTheme.accents.primary}33`,
              }}
            />
          ))}
          {signup.mains.length > 3 && (
            <span className="text-xs" style={{ color: homeTheme.text.muted }}>
              +{signup.mains.length - 3}
            </span>
          )}
        </div>
      )}

      {/* Rating */}
      <div className="text-center flex-shrink-0">
        {signup.rating != null ? (
          <span
            className="text-lg font-bold px-3 py-1 rounded"
            style={{
              color: getRatingColor(Number(signup.rating)),
              backgroundColor: `${getRatingColor(Number(signup.rating))}22`,
            }}
          >
            {Number(signup.rating).toFixed(1)}
          </span>
        ) : (
          <span className="text-sm" style={{ color: homeTheme.text.muted }}>
            Not rated
          </span>
        )}
      </div>
    </div>
  );
};

const PreTrialPage: React.FC = () => {
  const { uni_id, trial_session_id } = useParams<{ uni_id: string; trial_session_id: string }>();
  const navigate = useNavigate();
  const dialog = useDialog();

  const [trial, setTrial] = useState<Trial | null>(null);
  const [signups, setSignups] = useState<Signup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lobbyCount, setLobbyCount] = useState<number>(2);
  const [teamSize, setTeamSize] = useState<number>(5);
  const [selectedMode, setSelectedMode] = useState<string | null>(null);
  const [totalTimeMins, setTotalTimeMins] = useState<number | null>(null);
  const [rankBias, setRankBias] = useState<number>(0);
  const [lobbyMode, setLobbyMode] = useState<boolean>(false);
  const [metrics, setMetrics] = useState<MetricDefinition[]>([]);
  const [metricWeight, setMetricWeight] = useState<number>(0);
  const [metricsExpanded, setMetricsExpanded] = useState(false);
  const [templateRoles, setTemplateRoles] = useState<string[]>([]);

  // Discord integration state
  const [discordGuildId, setDiscordGuildId] = useState<string | null>(null);
  const [discordCategoryId, setDiscordCategoryId] = useState('');
  const [discordStagingVoiceId, setDiscordStagingVoiceId] = useState('');
  const [discordAnnouncementsId, setDiscordAnnouncementsId] = useState('');
  const [discordChannels, setDiscordChannels] = useState<{
    categories: { id: string; name: string }[];
    voiceChannels: { id: string; name: string }[];
    textChannels: { id: string; name: string }[];
    usedCategoryIds?: string[];
  } | null>(null);
  const [discordExpanded, setDiscordExpanded] = useState(false);
  const [createCategoryState, setCreateCategoryState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [createStagingState, setCreateStagingState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [createAnnouncementsState, setCreateAnnouncementsState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [createChannelError, setCreateChannelError] = useState<string | null>(null);

  useEffect(() => {
    fetchPreTrialData();
  }, [uni_id, trial_session_id]);

  // Auto-select first mode when game changes
  useEffect(() => {
    if (trial?.game_name) {
      const gameDuration = GAME_DURATIONS[trial.game_name];
      if (gameDuration?.modes) {
        setSelectedMode(gameDuration.modes[0].label);
      } else {
        setSelectedMode(null);
      }
    }
  }, [trial?.game_name]);

  const fetchPreTrialData = async () => {
    try {
      const response = await fetch(
        `/api/committee/${uni_id}/trials/${trial_session_id}/pre-trial`,
        { credentials: 'include' }
      );

      if (!response.ok) {
        if (response.status === 403) {
          setError('You do not have permission to access this trial');
          return;
        }
        throw new Error('Failed to fetch pre-trial data');
      }

      const data = await response.json();
      setTrial(data.trial);
      if (data.teamSize) setTeamSize(data.teamSize);

      // Load metrics from template settings
      if (data.templateSettings?.metrics) {
        setMetrics(data.templateSettings.metrics);
        if (data.templateSettings.metrics.length > 0) {
          setMetricsExpanded(true);
        }
      }

      // Extract role names from roleConfig for metric role chips
      if (data.roleConfig) {
        const roles = Object.keys(data.roleConfig).filter(r => r.trim() !== '');
        setTemplateRoles(roles);
      }

      // Load discord config from university defaults
      if (data.discordConfig) {
        const dc = data.discordConfig;
        setDiscordGuildId(dc.guildId || null);
        if (dc.guildId) {
          setDiscordCategoryId(dc.defaultCategoryId || '');
          setDiscordStagingVoiceId(dc.defaultStagingVoiceId || '');
          setDiscordAnnouncementsId(dc.defaultAnnouncementsId || '');
          setDiscordExpanded(true);
          // Fetch available channels
          try {
            const chRes = await fetch(`/api/committee/${uni_id}/discord/channels`, { credentials: 'include' });
            if (chRes.ok) {
              setDiscordChannels(await chRes.json());
            }
          } catch {
            // Non-critical
          }
        }
      }

      // Sort by rating descending (unrated players last)
      const sorted = [...data.signups].sort((a: Signup, b: Signup) => {
        if (a.rating == null && b.rating == null) return 0;
        if (a.rating == null) return 1;
        if (b.rating == null) return -1;
        return Number(b.rating) - Number(a.rating);
      });
      setSignups(sorted);
      setLoading(false);
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  // Compute match duration and estimated rounds
  const gameDuration = trial?.game_name ? GAME_DURATIONS[trial.game_name] : null;
  const matchDuration = (() => {
    if (!gameDuration) return 15; // fallback
    if (selectedMode && gameDuration.modes) {
      const mode = gameDuration.modes.find(m => m.label === selectedMode);
      if (mode) return mode.mins;
    }
    return gameDuration.defaultMins;
  })();
  const estimatedRounds = totalTimeMins
    ? Math.floor(totalTimeMins / (matchDuration + SETUP_BUFFER_MINS))
    : null;

  const handleStartTrials = async () => {
    const warningMessage = discordCategoryId
      ? 'Are you sure you want to start trials? This will lock signups and open the trials organiser.\n\nAll existing channels in the selected Discord category will be deleted to make room for trial channels.'
      : 'Are you sure you want to start trials? This will lock signups and open the trials organiser.';
    const ok = await dialog.confirm({ message: warningMessage, variant: 'warning' });
    if (!ok) return;

    try {
      const response = await fetch(
        `/api/committee/${uni_id}/trials/${trial_session_id}/start`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            lobby_count: lobbyCount,
            max_rounds: estimatedRounds,
            match_mode: selectedMode || null,
            rank_bias: rankBias,
            metrics_config: metrics,
            metric_weight: metricWeight,
            discord_category_id: discordCategoryId || null,
            discord_staging_voice_id: discordStagingVoiceId || null,
            discord_announcements_channel_id: discordAnnouncementsId || null,
            lobby_mode: lobbyMode,
          }),
        }
      );

      if (response.ok) {
        navigate(`/committee/${uni_id}/trials/${trial_session_id}/organise`);
      } else {
        const data = await response.json();
        await dialog.alert({ message: data.error || 'Failed to start trials', variant: 'danger' });
      }
    } catch (err) {
      await dialog.alert({ message: 'Failed to start trials', variant: 'danger' });
    }
  };

  const handleCreateCategory = async () => {
    if (!uni_id) return;
    setCreateCategoryState('loading');
    setCreateChannelError(null);
    try {
      const res = await fetch(`/api/committee/${uni_id}/discord/create-category`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Trials' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateCategoryState('error');
        setCreateChannelError(data.error || 'Failed to create category');
      } else {
        setDiscordCategoryId(data.categoryId);
        setCreateCategoryState('idle');
        // Refresh channels list so the new category appears
        const chRes = await fetch(`/api/committee/${uni_id}/discord/channels`, { credentials: 'include' });
        if (chRes.ok) setDiscordChannels(await chRes.json());
      }
    } catch {
      setCreateCategoryState('error');
      setCreateChannelError('Network error');
    }
  };

  const handleCreateStagingVoice = async () => {
    if (!uni_id) return;
    setCreateStagingState('loading');
    setCreateChannelError(null);
    try {
      const res = await fetch(`/api/committee/${uni_id}/discord/create-staging-voice`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryId: discordCategoryId || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateStagingState('error');
        setCreateChannelError(data.error || 'Failed to create staging voice channel');
      } else {
        setDiscordStagingVoiceId(data.voiceChannelId);
        setCreateStagingState('idle');
        const chRes = await fetch(`/api/committee/${uni_id}/discord/channels`, { credentials: 'include' });
        if (chRes.ok) setDiscordChannels(await chRes.json());
      }
    } catch {
      setCreateStagingState('error');
      setCreateChannelError('Network error');
    }
  };

  const handleCreateAnnouncements = async () => {
    if (!uni_id) return;
    setCreateAnnouncementsState('loading');
    setCreateChannelError(null);
    try {
      const res = await fetch(`/api/committee/${uni_id}/discord/create-announcements`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryId: discordCategoryId || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateAnnouncementsState('error');
        setCreateChannelError(data.error || 'Failed to create announcements channel');
      } else {
        setDiscordAnnouncementsId(data.channelId);
        setCreateAnnouncementsState('idle');
        const chRes = await fetch(`/api/committee/${uni_id}/discord/channels`, { credentials: 'include' });
        if (chRes.ok) setDiscordChannels(await chRes.json());
      }
    } catch {
      setCreateAnnouncementsState('error');
      setCreateChannelError('Network error');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }}></div>
          <p className="mt-4" style={{ color: homeTheme.text.secondary }}>Loading pre-trial data...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <div className="text-center">
          <p style={{ color: '#ef4444' }}>{error}</p>
          <button
            onClick={() => navigate(-1)}
            className="mt-4 px-4 py-2 rounded-lg"
            style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const ratedCount = signups.filter(s => s.rating != null).length;
  const playersNeeded = lobbyCount * teamSize * 2;
  const tooManyLobbies = signups.length < playersNeeded;

  return (
    <div className="min-h-screen" style={{ backgroundColor: homeTheme.background.primary }}>
      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 mb-4 text-sm font-medium transition-colors"
            style={{ color: homeTheme.accents.primary }}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Signups
          </button>

          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: homeTheme.text.primary }}>
                Pre-Trial Setup
              </h1>
              <p className="mt-1" style={{ color: homeTheme.text.secondary }}>
                {trial?.title} - {trial?.game_name}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Lobby Count Selector */}
              <div className="flex items-center gap-2">
                <label
                  htmlFor="lobbyCount"
                  className="text-sm font-medium"
                  style={{ color: homeTheme.text.secondary }}
                >
                  Lobbies:
                </label>
                <select
                  id="lobbyCount"
                  value={lobbyCount}
                  onChange={(e) => setLobbyCount(parseInt(e.target.value))}
                  className="px-3 py-2 rounded-lg border text-sm font-medium"
                  style={{
                    backgroundColor: homeTheme.background.secondary,
                    borderColor: `${homeTheme.accents.primary}33`,
                    color: homeTheme.text.primary,
                  }}
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map(num => (
                    <option key={num} value={num}>{num}</option>
                  ))}
                </select>
              </div>

              {/* Lobby Mode Toggle */}
              {trial?.status !== 'in_progress' && (
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <div className="relative flex-shrink-0 mt-0.5">
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={lobbyMode}
                      onChange={(e) => setLobbyMode(e.target.checked)}
                    />
                    <div
                      className={`w-10 h-5 rounded-full transition-colors`}
                      style={{ backgroundColor: lobbyMode ? homeTheme.accents.primary : `${homeTheme.text.muted}44` }}
                    />
                    <div
                      className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${lobbyMode ? 'translate-x-5' : ''}`}
                    />
                  </div>
                  <div>
                    <span className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                      Lobby Mode
                    </span>
                    <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                      One operator claims a whole lobby and manages all players — characters, ratings, and notes — without team claims.
                    </p>
                  </div>
                </label>
              )}

              {trial?.status === 'in_progress' ? (
                <button
                  onClick={() => navigate(`/committee/${uni_id}/trials/${trial_session_id}/organise`)}
                  className="px-4 py-2 rounded-lg font-medium transition-colors"
                  style={{
                    backgroundColor: homeTheme.accents.primary,
                    color: 'white',
                  }}
                >
                  Organise Trials
                </button>
              ) : (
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
              )}
            </div>
          </div>
        </div>

        {/* Duration Config */}
        {trial?.status !== 'in_progress' && (
          <div
            className="mb-6 p-5 rounded-xl border"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}22`,
            }}
          >
            <h3 className="text-sm font-semibold mb-4 uppercase tracking-wide" style={{ color: homeTheme.text.muted }}>
              Trial Duration
            </h3>
            <div className="flex flex-wrap items-start gap-4">
              {/* Total Time Selector */}
              <div className="flex-1 min-w-[180px]">
                <label
                  htmlFor="totalTime"
                  className="block text-sm font-medium mb-1.5"
                  style={{ color: homeTheme.text.secondary }}
                >
                  Total time available
                </label>
                <select
                  id="totalTime"
                  value={totalTimeMins ?? ''}
                  onChange={(e) => setTotalTimeMins(e.target.value ? parseInt(e.target.value) : null)}
                  className="w-full px-3 py-2 rounded-lg border text-sm font-medium"
                  style={{
                    backgroundColor: homeTheme.background.primary,
                    borderColor: `${homeTheme.accents.primary}33`,
                    color: homeTheme.text.primary,
                  }}
                >
                  <option value="">No limit</option>
                  {TIME_OPTIONS.map(opt => (
                    <option key={opt.mins} value={opt.mins}>{opt.label}</option>
                  ))}
                </select>
              </div>

              {/* Mode Selector (only for games with modes) */}
              {gameDuration?.modes && (
                <div className="flex-1 min-w-[180px]">
                  <label
                    htmlFor="matchMode"
                    className="block text-sm font-medium mb-1.5"
                    style={{ color: homeTheme.text.secondary }}
                  >
                    Match mode
                  </label>
                  <select
                    id="matchMode"
                    value={selectedMode || ''}
                    onChange={(e) => setSelectedMode(e.target.value || null)}
                    className="w-full px-3 py-2 rounded-lg border text-sm font-medium"
                    style={{
                      backgroundColor: homeTheme.background.primary,
                      borderColor: `${homeTheme.accents.primary}33`,
                      color: homeTheme.text.primary,
                    }}
                  >
                    {gameDuration.modes.map(mode => (
                      <option key={mode.label} value={mode.label}>
                        {mode.label} (~{mode.mins} min)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Estimated Rounds Badge */}
              {estimatedRounds != null && (
                <div className="flex-1 min-w-[180px]">
                  <label
                    className="block text-sm font-medium mb-1.5"
                    style={{ color: homeTheme.text.secondary }}
                  >
                    Estimated rounds
                  </label>
                  <div
                    className="px-4 py-2 rounded-lg text-center"
                    style={{
                      backgroundColor: `${homeTheme.accents.primary}15`,
                      border: `1px solid ${homeTheme.accents.primary}33`,
                    }}
                  >
                    <span className="text-lg font-bold" style={{ color: homeTheme.accents.primary }}>
                      ~{estimatedRounds}
                    </span>
                    <span className="text-xs ml-2" style={{ color: homeTheme.text.muted }}>
                      (~{matchDuration} min/match + ~{SETUP_BUFFER_MINS} min setup)
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Rank Bias Slider */}
            <div className="mt-4 pt-4" style={{ borderTop: `1px solid ${homeTheme.accents.primary}15` }}>
              <label
                className="block text-sm font-medium mb-2"
                style={{ color: homeTheme.text.secondary }}
              >
                Rank influence on team sorting
              </label>
              <div className="flex items-center gap-3">
                <span className="text-xs whitespace-nowrap" style={{ color: homeTheme.text.muted }}>
                  Pure trial
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={rankBias}
                  onChange={(e) => setRankBias(parseInt(e.target.value))}
                  className="flex-1 h-2 rounded-lg appearance-none cursor-pointer"
                  style={{
                    background: `linear-gradient(to right, ${homeTheme.accents.primary} ${rankBias}%, ${homeTheme.background.primary} ${rankBias}%)`,
                  }}
                />
                <span className="text-xs whitespace-nowrap" style={{ color: homeTheme.text.muted }}>
                  Pure rank
                </span>
                <span
                  className="text-sm font-bold min-w-[3ch] text-right"
                  style={{ color: rankBias > 0 ? homeTheme.accents.primary : homeTheme.text.muted }}
                >
                  {rankBias}%
                </span>
              </div>
              <p className="text-xs mt-1.5" style={{ color: homeTheme.text.muted }}>
                Controls how much a player's in-game rank affects final team recommendations. Higher values mean a high-ranked player who underperformed in trials still gets placed higher.
              </p>
            </div>

            {/* Player Metrics Section */}
            <div className="mt-4 pt-4" style={{ borderTop: `1px solid ${homeTheme.accents.primary}15` }}>
              <button
                type="button"
                onClick={() => setMetricsExpanded(!metricsExpanded)}
                className="flex items-center gap-2 w-full text-left"
              >
                <svg
                  className={`w-4 h-4 transition-transform ${metricsExpanded ? 'rotate-90' : ''}`}
                  fill="none"
                  stroke={homeTheme.text.secondary}
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
                <label
                  className="text-sm font-medium cursor-pointer"
                  style={{ color: homeTheme.text.secondary }}
                >
                  Player Metrics
                </label>
                {metrics.length > 0 && (
                  <span
                    className="text-xs px-2 py-0.5 rounded"
                    style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                  >
                    {metrics.length}
                  </span>
                )}
              </button>

              {metricsExpanded && (
                <div className="mt-3 space-y-3">
                  {/* Metric entries */}
                  {metrics.map((metric, idx) => (
                    <div
                      key={metric.id}
                      className="flex items-start gap-3 p-3 rounded-lg border"
                      style={{
                        backgroundColor: homeTheme.background.primary,
                        borderColor: `${homeTheme.accents.primary}22`,
                      }}
                    >
                      <div className="flex-1 space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={metric.name}
                            onChange={(e) => {
                              const updated = [...metrics];
                              updated[idx] = { ...metric, name: e.target.value };
                              setMetrics(updated);
                            }}
                            placeholder="Metric name (e.g. Healing, Comms)"
                            className="flex-1 px-3 py-1.5 rounded border text-sm"
                            style={{
                              backgroundColor: homeTheme.background.secondary,
                              borderColor: `${homeTheme.accents.primary}33`,
                              color: homeTheme.text.primary,
                            }}
                          />
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <span className="text-xs" style={{ color: homeTheme.text.muted }}>Weight:</span>
                            <div className="flex gap-0.5">
                              {[1, 2, 3, 4, 5].map(w => (
                                <button
                                  key={w}
                                  type="button"
                                  onClick={() => {
                                    const updated = [...metrics];
                                    updated[idx] = { ...metric, weight: w };
                                    setMetrics(updated);
                                  }}
                                  className="w-6 h-6 rounded text-xs font-medium transition-all"
                                  style={{
                                    backgroundColor: (metric.weight || 1) >= w ? homeTheme.accents.primary : `${homeTheme.accents.primary}15`,
                                    color: (metric.weight || 1) >= w ? 'white' : homeTheme.text.muted,
                                  }}
                                >
                                  {w}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                        {templateRoles.length > 0 && (
                          <div>
                            <p className="text-xs mb-1" style={{ color: homeTheme.text.muted }}>
                              Applies to{metric.roles.length === 0 ? ' all roles' : ''}:
                            </p>
                            <div className="flex flex-wrap gap-1">
                              {templateRoles.map(role => {
                                const isSelected = metric.roles.includes(role);
                                return (
                                  <button
                                    key={role}
                                    type="button"
                                    onClick={() => {
                                      const updated = [...metrics];
                                      const newRoles = isSelected
                                        ? metric.roles.filter(r => r !== role)
                                        : [...metric.roles, role];
                                      updated[idx] = { ...metric, roles: newRoles };
                                      setMetrics(updated);
                                    }}
                                    className="px-2 py-0.5 rounded text-xs transition-colors"
                                    style={{
                                      backgroundColor: isSelected ? homeTheme.accents.primary : `${homeTheme.accents.primary}15`,
                                      color: isSelected ? 'white' : homeTheme.text.muted,
                                    }}
                                  >
                                    {role}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setMetrics(metrics.filter((_, i) => i !== idx))}
                        className="text-sm px-2 mt-1"
                        style={{ color: '#ef4444' }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => setMetrics([...metrics, {
                      id: `metric_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
                      name: '',
                      roles: [],
                      weight: 1,
                    }])}
                    className="text-sm font-medium"
                    style={{ color: homeTheme.accents.primary }}
                  >
                    + Add Metric
                  </button>

                  {/* Metric Weight Slider */}
                  {metrics.length > 0 && (
                    <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${homeTheme.accents.primary}15` }}>
                      <label
                        className="block text-sm font-medium mb-2"
                        style={{ color: homeTheme.text.secondary }}
                      >
                        Metric influence on final teams
                      </label>
                      <div className="flex items-center gap-3">
                        <span className="text-xs whitespace-nowrap" style={{ color: homeTheme.text.muted }}>
                          Pure trial
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={metricWeight}
                          onChange={(e) => setMetricWeight(parseInt(e.target.value))}
                          className="flex-1 h-2 rounded-lg appearance-none cursor-pointer"
                          style={{
                            background: `linear-gradient(to right, ${homeTheme.accents.primary} ${metricWeight}%, ${homeTheme.background.primary} ${metricWeight}%)`,
                          }}
                        />
                        <span className="text-xs whitespace-nowrap" style={{ color: homeTheme.text.muted }}>
                          Pure metrics
                        </span>
                        <span
                          className="text-sm font-bold min-w-[3ch] text-right"
                          style={{ color: metricWeight > 0 ? homeTheme.accents.primary : homeTheme.text.muted }}
                        >
                          {metricWeight}%
                        </span>
                      </div>
                      <p className="text-xs mt-1.5" style={{ color: homeTheme.text.muted }}>
                        Controls how much committee metric ratings affect final team recommendations vs TrueSkill match performance.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Multi-day recommendation for longer trials */}
            {totalTimeMins != null && totalTimeMins > 180 && (
              <div
                className="mt-3 flex items-start gap-2 px-3 py-2 rounded-lg text-xs"
                style={{
                  backgroundColor: '#f59e0b12',
                  border: '1px solid #f59e0b25',
                }}
              >
                <svg className="w-4 h-4 flex-shrink-0 mt-0.5" fill="none" stroke="#f59e0b" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span style={{ color: '#f59e0b' }}>
                  Recommended to split across {Math.ceil(totalTimeMins / 180)} days (~3 hours per session). The trial will stay active between sessions and resume where you left off.
                </span>
              </div>
            )}
          </div>
        )}

        {/* Too Many Lobbies Warning */}
        {tooManyLobbies && (
          <div
            className="mb-6 p-4 rounded-xl border"
            style={{
              backgroundColor: '#ef444415',
              borderColor: '#ef444440',
            }}
          >
            <div className="flex gap-3">
              <svg className="w-5 h-5 flex-shrink-0 mt-0.5" fill="none" stroke="#ef4444" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <div className="text-sm" style={{ color: '#ef4444' }}>
                <p className="font-medium mb-1">Not enough players for {lobbyCount} {lobbyCount === 1 ? 'lobby' : 'lobbies'}</p>
                <p>
                  {lobbyCount} {lobbyCount === 1 ? 'lobby' : 'lobbies'} of {teamSize}v{teamSize} needs <strong>{playersNeeded} players</strong>, but only <strong>{signups.length}</strong> {signups.length === 1 ? 'is' : 'are'} signed up. Reduce the lobby count or accept more signups.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Info Banner */}
        <div
          className="mb-6 p-4 rounded-xl border"
          style={{
            backgroundColor: `${homeTheme.accents.primary}08`,
            borderColor: `${homeTheme.accents.primary}22`,
          }}
        >
          <div className="flex gap-3">
            <svg className="w-5 h-5 flex-shrink-0 mt-0.5" fill="none" stroke={homeTheme.accents.primary} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="text-sm" style={{ color: homeTheme.text.secondary }}>
              <p className="font-medium mb-1" style={{ color: homeTheme.text.primary }}>How ratings work</p>
              <p>
                Players are ordered by the rating you gave them on the signups page. These ratings (1-10) are used
                to seed initial team matchups when using <strong>Auto Assign</strong> in the trials organiser, creating
                fair matches before the system has any match data. After matches are played, TrueSkill takes over and
                balances teams based on actual performance.
              </p>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="flex flex-wrap gap-3 sm:gap-4 mb-6">
          <div
            className="px-4 py-2 rounded-lg"
            style={{ backgroundColor: homeTheme.background.secondary }}
          >
            <span className="font-bold" style={{ color: homeTheme.accents.primary }}>
              {signups.length}
            </span>
            <span className="ml-2" style={{ color: homeTheme.text.secondary }}>
              accepted players
            </span>
          </div>
          <div
            className="px-4 py-2 rounded-lg"
            style={{ backgroundColor: homeTheme.background.secondary }}
          >
            <span className="font-bold" style={{ color: homeTheme.text.primary }}>
              {ratedCount}
            </span>
            <span className="ml-2" style={{ color: homeTheme.text.secondary }}>
              rated
            </span>
          </div>
          {ratedCount < signups.length && (
            <div
              className="px-4 py-2 rounded-lg"
              style={{ backgroundColor: '#f59e0b22' }}
            >
              <span className="font-bold" style={{ color: '#f59e0b' }}>
                {signups.length - ratedCount}
              </span>
              <span className="ml-2" style={{ color: '#f59e0b' }}>
                unrated, will be treated as average skill
              </span>
            </div>
          )}
        </div>

        {/* Discord Integration Section */}
        {trial?.status !== 'in_progress' && (
          <div
            className="mb-6 rounded-xl border overflow-hidden"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}22`,
            }}
          >
            <button
              onClick={() => setDiscordExpanded(!discordExpanded)}
              className="w-full flex items-center gap-3 p-5 text-left"
            >
              <svg
                className={`w-4 h-4 transition-transform ${discordExpanded ? 'rotate-90' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                style={{ color: homeTheme.text.muted }}
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" style={{ color: '#5865F2' }}>
                <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286z" />
              </svg>
              <span className="text-sm font-semibold uppercase tracking-wide" style={{ color: homeTheme.text.muted }}>
                Discord Integration
              </span>
            </button>

            {discordExpanded && (
              <div className="px-5 pb-5 space-y-4">
                {!discordGuildId ? (
                  <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                    Link a Discord server in{' '}
                    <span style={{ color: homeTheme.accents.primary }}>Settings</span>
                    {' '}to enable trial channel automation.
                  </p>
                ) : discordChannels ? (
                  <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
                        Category
                      </label>
                      <select
                        value={discordCategoryId}
                        onChange={(e) => setDiscordCategoryId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border text-sm"
                        style={{
                          backgroundColor: homeTheme.background.primary,
                          borderColor: `${homeTheme.accents.primary}33`,
                          color: homeTheme.text.primary,
                        }}
                      >
                        <option value="">None (top-level)</option>
                        {discordChannels.categories.map(c => {
                          const inUse = discordChannels.usedCategoryIds?.includes(c.id) && c.id !== discordCategoryId;
                          return (
                            <option key={c.id} value={c.id} disabled={inUse}>
                              {c.name}{inUse ? ' (in use)' : ''}
                            </option>
                          );
                        })}
                      </select>
                      {!discordCategoryId && (
                        <button
                          type="button"
                          onClick={handleCreateCategory}
                          disabled={createCategoryState === 'loading'}
                          className="mt-1.5 flex items-center gap-1 text-xs px-2 py-1 rounded border transition-colors disabled:opacity-50"
                          style={{ borderColor: `${homeTheme.accents.primary}44`, color: homeTheme.accents.primary }}
                        >
                          {createCategoryState === 'loading' ? (
                            <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                            </svg>
                          ) : (
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                            </svg>
                          )}
                          {createCategoryState === 'loading' ? 'Creating...' : 'Create "Trials" category'}
                        </button>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
                        Staging VC
                      </label>
                      <select
                        value={discordStagingVoiceId}
                        onChange={(e) => setDiscordStagingVoiceId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border text-sm"
                        style={{
                          backgroundColor: homeTheme.background.primary,
                          borderColor: `${homeTheme.accents.primary}33`,
                          color: homeTheme.text.primary,
                        }}
                      >
                        <option value="">None</option>
                        {discordChannels.voiceChannels.map(c => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                      {!discordStagingVoiceId && (
                        <button
                          type="button"
                          onClick={handleCreateStagingVoice}
                          disabled={createStagingState === 'loading'}
                          className="mt-1.5 flex items-center gap-1 text-xs px-2 py-1 rounded border transition-colors disabled:opacity-50"
                          style={{ borderColor: `${homeTheme.accents.primary}44`, color: homeTheme.accents.primary }}
                        >
                          {createStagingState === 'loading' ? (
                            <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                            </svg>
                          ) : (
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                            </svg>
                          )}
                          {createStagingState === 'loading' ? 'Creating...' : 'Create staging channel'}
                        </button>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
                        Announcements
                      </label>
                      <select
                        value={discordAnnouncementsId}
                        onChange={(e) => setDiscordAnnouncementsId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border text-sm"
                        style={{
                          backgroundColor: homeTheme.background.primary,
                          borderColor: `${homeTheme.accents.primary}33`,
                          color: homeTheme.text.primary,
                        }}
                      >
                        <option value="">None</option>
                        {discordChannels.textChannels.map(c => (
                          <option key={c.id} value={c.id}>#{c.name}</option>
                        ))}
                      </select>
                      {!discordAnnouncementsId && (
                        <button
                          type="button"
                          onClick={handleCreateAnnouncements}
                          disabled={createAnnouncementsState === 'loading'}
                          className="mt-1.5 flex items-center gap-1 text-xs px-2 py-1 rounded border transition-colors disabled:opacity-50"
                          style={{ borderColor: `${homeTheme.accents.primary}44`, color: homeTheme.accents.primary }}
                        >
                          {createAnnouncementsState === 'loading' ? (
                            <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                            </svg>
                          ) : (
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                            </svg>
                          )}
                          {createAnnouncementsState === 'loading' ? 'Creating...' : 'Create announcements channel'}
                        </button>
                      )}
                    </div>
                  </div>
                  {createChannelError && (
                    <p className="text-xs text-red-400 mt-2">{createChannelError}</p>
                  )}
                  </>
                ) : (
                  <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                    Loading channels...
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Player List */}
        {signups.length === 0 ? (
          <div
            className="text-center py-12 rounded-xl border"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}22`,
            }}
          >
            <p style={{ color: homeTheme.text.secondary }}>
              No accepted players yet. Accept some signups first.
            </p>
          </div>
        ) : (
          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}22`,
            }}
          >
            {signups.map((signup, index) => (
              <PlayerCard
                key={signup.signup_id}
                signup={signup}
                index={index}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default PreTrialPage;
