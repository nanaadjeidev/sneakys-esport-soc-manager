import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import { useDemoTrialContext } from '../../contexts/DemoTrialContext';
import * as committeeService from '../../services/committeeService';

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

interface GameRankOption {
  rank_id: number;
  rank_name: string;
  rank_tier: string | null;
  icon_url: string | null;
  display_name: string;
  rank_order: number;
}

interface Signup {
  signup_id: number;
  player_name: string;
  in_game_name: string;
  current_rank: string;
  roles: string;
  /** Committee-assigned 1-10 seeding. Never reflects live TrueSkill data. */
  seeding: number | null;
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
  is_demo?: boolean;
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
  gameRanks: GameRankOption[];
  editingRankId: number | null;
  onEditRank: (signupId: number | null) => void;
  onRankChange: (signupId: number, rankId: number | null) => void;
}> = ({ signup, index, gameRanks, editingRankId, onEditRank, onRankChange }) => {
  const isEditingRank = editingRankId === signup.signup_id;

  return (
    <div
      className="flex items-center gap-4 p-4 rounded-lg border mb-2"
      style={{
        backgroundColor: homeTheme.background.secondary,
        borderColor: `${homeTheme.accents.primary}22`,
      }}
    >
      {/* Position Number */}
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
          {/* Game Rank with edit capability */}
          {isEditingRank && gameRanks.length > 0 ? (
            <div className="flex items-center gap-1.5">
              <select
                autoFocus
                value={signup.gameRank?.rank_id ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  onRankChange(signup.signup_id, val === '' ? null : parseInt(val));
                  onEditRank(null);
                }}
                onBlur={() => onEditRank(null)}
                className="text-xs px-2 py-1 rounded border"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}55`,
                  color: homeTheme.text.primary,
                }}
              >
                <option value="">No rank</option>
                {gameRanks.map(r => (
                  <option key={r.rank_id} value={r.rank_id}>
                    {r.display_name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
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
              {gameRanks.length > 0 && (
                <button
                  type="button"
                  onClick={() => onEditRank(signup.signup_id)}
                  title="Edit rank"
                  className="ml-0.5 opacity-40 hover:opacity-100 transition-opacity"
                  style={{ color: homeTheme.text.muted }}
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                </button>
              )}
            </div>
          )}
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

      {/* Seeding */}
      <div className="text-center flex-shrink-0">
        {signup.seeding != null ? (
          <span
            className="text-lg font-bold px-3 py-1 rounded"
            style={{
              color: getRatingColor(Number(signup.seeding)),
              backgroundColor: `${getRatingColor(Number(signup.seeding))}22`,
            }}
          >
            {Number(signup.seeding).toFixed(1)}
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

// ─── Demo mode mock data ───────────────────────────────────────────────────────

const DEMO_SIGNUPS_PRETRIAL = [
  { signup_id: 1, player_name: 'Sarah Collins', in_game_name: 'Pharaoh', current_rank: 'Gold 2', roles: 'Tank', seeding: 7.0, pre_trial_rank: null, mains: [], signed_up_at: new Date().toISOString() },
  { signup_id: 2, player_name: 'Marcus Webb', in_game_name: 'Shield', current_rank: 'Gold 1', roles: 'Tank', seeding: 7.0, pre_trial_rank: null, mains: [], signed_up_at: new Date().toISOString() },
  { signup_id: 3, player_name: 'Jake Turner', in_game_name: 'Swift', current_rank: 'Platinum 3', roles: 'DPS', seeding: 6.0, pre_trial_rank: null, mains: [], signed_up_at: new Date().toISOString() },
  { signup_id: 4, player_name: 'Lily Chen', in_game_name: 'Viper', current_rank: 'Gold 3', roles: 'DPS', seeding: 5.0, pre_trial_rank: null, mains: [], signed_up_at: new Date().toISOString() },
  { signup_id: 5, player_name: 'Ravi Patel', in_game_name: 'Phantom', current_rank: 'Platinum 2', roles: 'DPS', seeding: 6.0, pre_trial_rank: null, mains: [], signed_up_at: new Date().toISOString() },
  { signup_id: 6, player_name: 'Chloe Adams', in_game_name: 'Snap', current_rank: 'Gold 2', roles: 'DPS', seeding: 5.0, pre_trial_rank: null, mains: [], signed_up_at: new Date().toISOString() },
  { signup_id: 7, player_name: 'Dean Wright', in_game_name: 'Barrel', current_rank: 'Silver 1', roles: 'DPS', seeding: 4.0, pre_trial_rank: null, mains: [], signed_up_at: new Date().toISOString() },
  { signup_id: 8, player_name: 'Emma Scott', in_game_name: 'Lifeline', current_rank: 'Platinum 1', roles: 'Support', seeding: 8.0, pre_trial_rank: null, mains: [], signed_up_at: new Date().toISOString() },
  { signup_id: 9, player_name: 'Raj Kumar', in_game_name: 'Medic', current_rank: 'Silver 1', roles: 'Support', seeding: 5.0, pre_trial_rank: null, mains: [], signed_up_at: new Date().toISOString() },
  { signup_id: 10, player_name: 'Yuna Park', in_game_name: 'Spark', current_rank: 'Diamond 4', roles: 'Support', seeding: 8.0, pre_trial_rank: null, mains: [], signed_up_at: new Date().toISOString() },
  { signup_id: 11, player_name: 'Tom Harris', in_game_name: 'Hymn', current_rank: 'Gold 2', roles: 'Support', seeding: 6.0, pre_trial_rank: null, mains: [], signed_up_at: new Date().toISOString() },
  { signup_id: 12, player_name: 'Nina Costa', in_game_name: 'Pulse', current_rank: 'Silver 2', roles: 'Support', seeding: 4.0, pre_trial_rank: null, mains: [], signed_up_at: new Date().toISOString() },
] as any[];

const DEMO_METRICS_PRETRIAL = [
  { id: 'comms', name: 'Communication', roles: [], weight: 2 },
  { id: 'gamesense', name: 'Game Sense', roles: [], weight: 2 },
  { id: 'mechanical', name: 'Mechanical Skill', roles: [], weight: 1 },
  { id: 'space', name: 'Space Creation', roles: ['Tank'], weight: 2 },
  { id: 'accuracy', name: 'Accuracy', roles: ['DPS'], weight: 2 },
  { id: 'healing', name: 'Healing Output', roles: ['Support'], weight: 2 },
];

const PreTrialPage: React.FC = () => {
  const { uni_id, trial_session_id } = useParams<{ uni_id: string; trial_session_id: string }>();
  const { isDemo: isDemoMode, demoMaxRounds, setDemoMaxRounds, skipWalkthrough, setSkipWalkthrough, resetDemoStageForNewRun } = useDemoTrialContext();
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
  const [metricWeight, setMetricWeight] = useState<number>(0);
  const [metricsConfig, setMetricsConfig] = useState<{ id: string; name: string; roles: string[]; weight: number }[]>([]);
  const [newMetricName, setNewMetricName] = useState<string>('');
  const [availableRoles, setAvailableRoles] = useState<string[]>([]);
  const [hasPrimaryRank, setHasPrimaryRank] = useState<boolean>(false);
  const [gameRanks, setGameRanks] = useState<GameRankOption[]>([]);
  const [editingRankSignupId, setEditingRankSignupId] = useState<number | null>(null);

  // Discord integration state
  const [discordGuildId, setDiscordGuildId] = useState<string | null>(null);
  const [discordCategoryId, setDiscordCategoryId] = useState('');
  const [discordStagingVoiceId, setDiscordStagingVoiceId] = useState('');
  const [discordAnnouncementsId, setDiscordAnnouncementsId] = useState('');
  const [discordChannels, setDiscordChannels] = useState<import('../../services/committeeService').DiscordChannelMap | null>(null);
  const [discordGuildIdOverride, setDiscordGuildIdOverride] = useState<string | null>(null);
  const [selectedServerId, setSelectedServerId] = useState<string | null>(null);
  const [discordExpanded, setDiscordExpanded] = useState(false);
  const [useDiscord, setUseDiscord] = useState(true);
  const [createCategoryState, setCreateCategoryState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [createStagingState, setCreateStagingState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [createAnnouncementsState, setCreateAnnouncementsState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [createChannelError, setCreateChannelError] = useState<string | null>(null);
  const [startTrialError, setStartTrialError] = useState<string | null>(null);
  const [startingTrial, setStartingTrial] = useState(false);

  useEffect(() => {
    fetchPreTrialData();
  }, [uni_id, trial_session_id]);

  // Scroll to top whenever the start-trial error banner appears so the user
  // sees it even if they were scrolled down to the Discord / player sections.
  useEffect(() => {
    if (startTrialError) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [startTrialError]);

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
    if (isDemoMode) {
      setTrial({ trial_session_id: 1, title: 'Spring OW2 Trials', status: 'open', game_id: 1, game_name: 'Overwatch 2' } as any);
      setSignups(DEMO_SIGNUPS_PRETRIAL);
      setMetricsConfig(DEMO_METRICS_PRETRIAL);
      setTeamSize(5);
      setLobbyCount(1);
      setAvailableRoles(['Tank', 'DPS', 'Support']);
      setLoading(false);
      return;
    }
    try {
      const data = await committeeService.getPreTrialData(parseInt(uni_id!), parseInt(trial_session_id!));
      setTrial(data.trial as unknown as Trial);
      setHasPrimaryRank(data.hasPrimaryRank ?? false);
      const loadedTeamSize = data.teamSize || 5;
      if (data.teamSize) setTeamSize(loadedTeamSize);

      // Fetch available game ranks for rank editing — skip for demo sessions (no verified ranks)
      if (data.trial?.game_id && data.hasPrimaryRank) {
        try {
          const ranksRes = await fetch(`/api/trials/games/${data.trial.game_id}/ranks`);
          if (ranksRes.ok) {
            const ranksData = await ranksRes.json();
            const rawRanks: any[] = ranksData.ranks || [];
            setGameRanks(rawRanks.map(r => ({
              rank_id: r.rank_id,
              rank_name: r.rank_name,
              rank_tier: r.rank_tier ?? null,
              icon_url: r.icon_url ?? null,
              display_name: r.rank_tier ? `${r.rank_name} ${r.rank_tier}` : r.rank_name,
              rank_order: r.rank_order,
            })));
          }
        } catch {
          // Non-critical; rank editing simply won't show the dropdown
        }
      }

      // Load available roles from trial's role config
      if (Array.isArray(data.roleNames) && data.roleNames.length > 0) {
        setAvailableRoles(data.roleNames);
      }

      // Load metric info from template settings
      const ts = data.templateSettings;
      if (ts?.metrics && ts.metrics.length > 0) {
        setMetricsConfig(ts.metrics.map((m) => ({
          id: m.id || m.field_id || `metric_${Math.random().toString(36).slice(2, 8)}`,
          name: m.name || m.label || '',
          roles: m.roles || [],
          weight: m.weight ?? 1,
        })));
        setMetricWeight(ts.metric_weight ?? 0);
      }

      // Load discord config from university defaults
      if (data.discordConfig) {
        const dc = data.discordConfig;
        setDiscordGuildId(dc.guildId || null);
        if (dc.guildId) {
          setDiscordCategoryId(dc.defaultCategoryId || '');
          setDiscordStagingVoiceId(dc.defaultStagingVoiceId || '');
          setDiscordAnnouncementsId(dc.defaultAnnouncementsId || '');
          setDiscordGuildIdOverride(dc.defaultGuildId || null);
          setSelectedServerId(dc.defaultGuildId || null);
          setDiscordExpanded(true);
          // Fetch available channels
          try {
            const channels = await committeeService.getDiscordChannels(parseInt(uni_id!));
            setDiscordChannels(channels);
          } catch {
            // Non-critical
          }
        }
      }

      // Sort by seeding descending (unrated players last)
      const signups = data.signups as unknown as Signup[];
      const sorted = [...signups].sort((a: Signup, b: Signup) => {
        if (a.seeding == null && b.seeding == null) return 0;
        if (a.seeding == null) return 1;
        if (b.seeding == null) return -1;
        return Number(b.seeding) - Number(a.seeding);
      });
      setSignups(sorted);

      // Default lobby count: max fully-filled lobbies given signup count
      if (sorted.length > 0) {
        setLobbyCount(Math.max(1, Math.floor(sorted.length / (loadedTeamSize * 2))));
      }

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

  const handleMetricRoleToggle = (metricId: string, roleName: string) => {
    setMetricsConfig(prev => prev.map(m => {
      if (m.id !== metricId) return m;
      return {
        ...m,
        roles: m.roles.includes(roleName)
          ? m.roles.filter(r => r !== roleName)
          : [...m.roles, roleName],
      };
    }));
  };

  const handleStartTrials = async () => {
    if (isDemoMode) {
      resetDemoStageForNewRun();
      navigate(`/committee/demo/trials/${trial_session_id}/organise`);
      return;
    }
    const warningMessage = discordCategoryId && !trial?.is_demo
      ? 'Are you sure you want to start trials? This will lock signups and open the trials organiser.\n\nAll existing channels in the selected Discord category will be deleted to make room for trial channels.'
      : 'Are you sure you want to start trials? This will lock signups and open the trials organiser.';
    const ok = await dialog.confirm({ message: warningMessage, variant: 'warning' });
    if (!ok) return;

    setStartTrialError(null);
    setStartingTrial(true);
    try {
      await committeeService.startTrial(parseInt(uni_id!), parseInt(trial_session_id!), {
        lobby_count: lobbyCount,
        max_rounds: estimatedRounds,
        match_mode: selectedMode || null,
        rank_bias: rankBias,
        metric_weight: metricWeight,
        metrics_config: metricsConfig,
        discord_guild_id: (useDiscord && discordCategoryId && discordGuildIdOverride) || null,
        discord_category_id: (useDiscord && discordCategoryId) || null,
        discord_staging_voice_id: (useDiscord && discordStagingVoiceId) || null,
        discord_announcements_channel_id: (useDiscord && discordAnnouncementsId) || null,
        lobby_mode: lobbyMode,
      });
      navigate(`/committee/${uni_id}/trials/${trial_session_id}/organise`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to start trials';
      setStartTrialError(message);
      setStartingTrial(false);
    }
  };

  const handleCreateCategory = async () => {
    if (!uni_id) return;
    setCreateCategoryState('loading');
    setCreateChannelError(null);
    try {
      const data = await committeeService.createDiscordCategory(parseInt(uni_id), { name: 'Trials' });
      setDiscordCategoryId(data.categoryId);
      setCreateCategoryState('idle');
      // Refresh channels list so the new category appears
      const channels = await committeeService.getDiscordChannels(parseInt(uni_id));
      setDiscordChannels(channels);
    } catch (err) {
      setCreateCategoryState('error');
      setCreateChannelError(err instanceof Error ? err.message : 'Failed to create category');
    }
  };

  const handleCreateStagingVoice = async () => {
    if (!uni_id) return;
    setCreateStagingState('loading');
    setCreateChannelError(null);
    try {
      const data = await committeeService.createDiscordStagingVoice(parseInt(uni_id), { categoryId: discordCategoryId || null });
      setDiscordStagingVoiceId(data.voiceChannelId);
      setCreateStagingState('idle');
      const channels = await committeeService.getDiscordChannels(parseInt(uni_id));
      setDiscordChannels(channels);
    } catch (err) {
      setCreateStagingState('error');
      setCreateChannelError(err instanceof Error ? err.message : 'Failed to create staging voice channel');
    }
  };

  const handleCreateAnnouncements = async () => {
    if (!uni_id) return;
    setCreateAnnouncementsState('loading');
    setCreateChannelError(null);
    try {
      const data = await committeeService.createDiscordAnnouncementsChannel(parseInt(uni_id), { categoryId: discordCategoryId || null });
      setDiscordAnnouncementsId(data.channelId);
      setCreateAnnouncementsState('idle');
      const channels = await committeeService.getDiscordChannels(parseInt(uni_id));
      setDiscordChannels(channels);
    } catch (err) {
      setCreateAnnouncementsState('error');
      setCreateChannelError(err instanceof Error ? err.message : 'Failed to create announcements channel');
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

  const handleRankChange = async (signupId: number, rankId: number | null) => {
    const selectedRank = rankId != null ? gameRanks.find(r => r.rank_id === rankId) ?? null : null;
    setSignups(prev => prev.map(s =>
      s.signup_id === signupId
        ? { ...s, gameRank: selectedRank ? { rank_id: selectedRank.rank_id, rank_name: selectedRank.rank_name, rank_tier: selectedRank.rank_tier, icon_url: selectedRank.icon_url, display_name: selectedRank.display_name } : null }
        : s
    ));
    try {
      await committeeService.updateSignup(parseInt(uni_id!), signupId, { rank_id: rankId });
    } catch {
      // Revert on failure
      await fetchPreTrialData();
    }
  };

  const ratedCount = signups.filter(s => s.seeding != null).length;
  const playersNeeded = lobbyCount * teamSize * 2;
  const tooManyLobbies = signups.length < playersNeeded;

  return (
    <div className="min-h-screen" style={{ backgroundColor: homeTheme.background.primary }}>
      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Demo mode banner: guided walkthrough or a server-side demo session */}
        {(isDemoMode || trial?.is_demo) && (
          <div
            className="mb-6 rounded-xl border px-4 py-4"
            style={{ backgroundColor: '#f59e0b12', borderColor: '#f59e0b44' }}
          >
            <div className="flex items-start gap-3">
              <svg className="w-5 h-5 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#f59e0b' }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              <div>
                <p className="text-sm font-semibold mb-1" style={{ color: '#f59e0b' }}>Demo Mode</p>
                <p className="text-sm mb-2" style={{ color: homeTheme.text.secondary }}>
                  This is a simulated trial session with synthetic players and randomised ranks. Use it to explore the pre-trial setup flow before running a real trial.
                </p>
                <ul className="text-xs space-y-0.5" style={{ color: homeTheme.text.muted }}>
                  <li>Players are fictional; names and ranks are generated automatically</li>
                  <li>Discord notifications and voice channel creation are disabled</li>
                  <li>Seeding scores and rank adjustments will not persist</li>
                  <li>Player ratings shown in the trial are simulated, not real TrueSkill data</li>
                </ul>
              </div>
            </div>
          </div>
        )}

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

          {/* Title row */}
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: homeTheme.text.primary }}>
                Pre-Trial Setup
              </h1>
              <p className="mt-1 text-sm" style={{ color: homeTheme.text.secondary }}>
                {trial?.title} · {trial?.game_name}
              </p>
            </div>
            {trial?.status === 'in_progress' ? (
              <button
                onClick={() => navigate(`/committee/${uni_id}/trials/${trial_session_id}/organise`)}
                className="flex-shrink-0 px-4 py-2 rounded-lg font-medium transition-colors text-sm"
                style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
              >
                Organise Trials
              </button>
            ) : (
              <button
                data-demo="demo-start"
                onClick={handleStartTrials}
                disabled={startingTrial}
                className="flex-shrink-0 px-4 py-2 rounded-lg font-medium transition-colors text-sm flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                style={{ backgroundColor: '#f59e0b', color: 'white' }}
              >
                {startingTrial && (
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                )}
                {startingTrial ? 'Starting...' : 'Start Trials'}
              </button>
            )}
          </div>

          {/* Start trial error banner */}
          {startTrialError && (
            <div
              className="mt-4 flex items-start gap-3 px-4 py-3 rounded-lg border"
              style={{ backgroundColor: '#ef444415', borderColor: '#ef444444' }}
            >
              <svg className="w-5 h-5 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#ef4444' }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium" style={{ color: '#ef4444' }}>Failed to start trials</p>
                <p className="text-sm mt-0.5" style={{ color: '#fca5a5' }}>{startTrialError}</p>
              </div>
              <button
                onClick={() => setStartTrialError(null)}
                className="flex-shrink-0 p-0.5 rounded transition-colors hover:bg-red-500/20"
                style={{ color: '#ef4444' }}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}

          {/* Not-enough-players warning - shown at top so it's immediately visible */}
          {tooManyLobbies && (
            <div
              className="mb-4 p-4 rounded-xl border"
              style={{ backgroundColor: '#ef444415', borderColor: '#ef444440' }}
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

          {/* Config strip */}
          {trial?.status !== 'in_progress' && (
            <div
              className="flex flex-wrap items-center gap-4 mt-4 pt-4"
              style={{ borderTop: `1px solid ${homeTheme.accents.primary}18` }}
            >
              {/* Lobby Count */}
              <div className="flex items-center gap-2">
                <label htmlFor="lobbyCount" className="text-sm" style={{ color: homeTheme.text.muted }}>
                  Lobbies
                </label>
                <select
                  id="lobbyCount"
                  value={lobbyCount}
                  onChange={(e) => setLobbyCount(parseInt(e.target.value))}
                  className="px-3 py-1.5 rounded-lg border text-sm font-medium"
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

              {/* Divider */}
              <div className="w-px h-5 hidden sm:block" style={{ backgroundColor: `${homeTheme.text.muted}30` }} />

              {/* Mode segmented control */}
              <div className="flex items-center gap-2.5">
                <div
                  className="flex rounded-lg p-0.5 flex-shrink-0"
                  style={{ backgroundColor: `${homeTheme.text.muted}18`, border: `1px solid ${homeTheme.accents.primary}22` }}
                >
                  <button
                    type="button"
                    onClick={() => setLobbyMode(false)}
                    className="px-3 py-1 rounded-md text-xs font-semibold transition-all"
                    style={{
                      backgroundColor: !lobbyMode ? homeTheme.accents.primary : 'transparent',
                      color: !lobbyMode ? 'white' : homeTheme.text.muted,
                    }}
                  >
                    Team Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => setLobbyMode(true)}
                    className="px-3 py-1 rounded-md text-xs font-semibold transition-all"
                    style={{
                      backgroundColor: lobbyMode ? homeTheme.accents.primary : 'transparent',
                      color: lobbyMode ? 'white' : homeTheme.text.muted,
                    }}
                  >
                    Lobby Mode
                  </button>
                </div>
                <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                  {lobbyMode
                    ? 'one operator manages the whole lobby'
                    : '1 operator manages 1 team in a lobby'}
                </span>
              </div>

              {/* Demo-only: walkthrough toggle + rounds stepper */}
              {isDemoMode && (
                <>
                  <div className="w-px h-5 hidden sm:block" style={{ backgroundColor: `${homeTheme.text.muted}30` }} />
                  <div className="flex items-center gap-2">
                    <span className="text-sm" style={{ color: homeTheme.text.muted }}>Walkthrough</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!skipWalkthrough}
                      onClick={() => setSkipWalkthrough(!skipWalkthrough)}
                      className="relative w-10 h-5 rounded-full transition-colors flex-shrink-0"
                      style={{
                        backgroundColor: !skipWalkthrough ? homeTheme.accents.primary : `${homeTheme.text.muted}33`,
                        border: `1px solid ${!skipWalkthrough ? homeTheme.accents.primary : `${homeTheme.text.muted}44`}`,
                      }}
                    >
                      <span
                        className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all"
                        style={{ left: !skipWalkthrough ? 'calc(100% - 18px)' : 2 }}
                      />
                    </button>
                  </div>
                  <div className="w-px h-5 hidden sm:block" style={{ backgroundColor: `${homeTheme.text.muted}30` }} />
                  <div className="flex items-center gap-2">
                    <span className="text-sm" style={{ color: homeTheme.text.muted }}>Rounds</span>
                    <div className="flex items-center rounded-lg overflow-hidden"
                      style={{ border: `1px solid ${homeTheme.accents.primary}33` }}>
                      <button
                        type="button"
                        onClick={() => setDemoMaxRounds(demoMaxRounds - 1)}
                        disabled={demoMaxRounds <= 1 || !skipWalkthrough}
                        className="w-7 h-7 flex items-center justify-center text-sm font-bold transition-colors"
                        style={{
                          backgroundColor: homeTheme.background.secondary,
                          color: (demoMaxRounds <= 1 || !skipWalkthrough) ? `${homeTheme.text.muted}44` : homeTheme.text.secondary,
                        }}
                      >
                        &#8722;
                      </button>
                      <span
                        className="w-6 text-center text-sm font-semibold"
                        style={{ color: homeTheme.text.primary, backgroundColor: homeTheme.background.primary }}
                      >
                        {demoMaxRounds}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDemoMaxRounds(demoMaxRounds + 1)}
                        disabled={demoMaxRounds >= 5 || !skipWalkthrough}
                        className="w-7 h-7 flex items-center justify-center text-sm font-bold transition-colors"
                        style={{
                          backgroundColor: homeTheme.background.secondary,
                          color: (demoMaxRounds >= 5 || !skipWalkthrough) ? `${homeTheme.text.muted}44` : homeTheme.text.secondary,
                        }}
                      >
                        &#43;
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Duration Config */}
        {trial?.status !== 'in_progress' && (
          <div
            data-demo="demo-metrics"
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
                style={{ color: hasPrimaryRank ? homeTheme.text.secondary : homeTheme.text.muted }}
              >
                Rank influence on team sorting
              </label>
              {!hasPrimaryRank ? (
                <div
                  className="flex items-start gap-2 p-3 rounded-lg text-xs"
                  style={{
                    backgroundColor: `${homeTheme.accents.primary}10`,
                    border: `1px solid ${homeTheme.accents.primary}25`,
                    color: homeTheme.text.muted,
                  }}
                >
                  <svg className="w-4 h-4 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span>Rank influence is unavailable because no primary rank question was configured in this trial's signup form. Set a rank question as <strong>Primary Rank</strong> in the trial template to enable this.</span>
                </div>
              ) : (
                <>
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
                  {rankBias > 0 && (
                    <div
                      className="flex items-start gap-2 mt-2 p-3 rounded-lg text-xs"
                      style={{
                        backgroundColor: '#f59e0b15',
                        border: '1px solid #f59e0b33',
                        color: '#b45309',
                      }}
                    >
                      <svg className="w-4 h-4 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                      </svg>
                      <span>
                        <strong>Note:</strong> Players self-select their ranks during signup and these have not been independently verified. It is strongly recommended you check tracker links before enabling rank influence. You can edit individual player ranks using the pencil icon on each player card below.
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Metrics editor - always visible */}
            <div className="mt-4 pt-4" style={{ borderTop: `1px solid ${homeTheme.accents.primary}15` }}>
              <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                Trial metrics
              </label>
              <p className="text-xs mb-3" style={{ color: homeTheme.text.muted }}>
                Define metrics for rating players during matches (e.g. Communication, Game Sense). Leave empty to use TrueSkill only.
              </p>
              {metricsConfig.length > 0 && (
                <div className="space-y-2 mb-3">
                  {metricsConfig.map(m => (
                    <div key={m.id} className="rounded-lg px-3 py-2" style={{ background: `${homeTheme.accents.primary}10`, border: `1px solid ${homeTheme.accents.primary}25` }}>
                      {/* Name + weight + remove row */}
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={m.name}
                          onChange={e => setMetricsConfig(prev => prev.map(x =>
                            x.id === m.id ? { ...x, name: e.target.value } : x
                          ))}
                          placeholder="Metric name"
                          className="flex-1 min-w-0 px-2.5 py-1 rounded text-xs outline-none"
                          style={{ background: homeTheme.background.secondary, color: homeTheme.text.primary, border: `1px solid ${homeTheme.accents.primary}33` }}
                        />
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-xs" style={{ color: homeTheme.text.muted }}>Weight:</span>
                          <div className="flex gap-0.5">
                            {[1, 2, 3, 4, 5].map(w => (
                              <button
                                key={w}
                                type="button"
                                onClick={() => setMetricsConfig(prev => prev.map(x =>
                                  x.id === m.id ? { ...x, weight: w } : x
                                ))}
                                className="w-7 h-7 rounded text-xs font-medium transition-all"
                                style={{
                                  backgroundColor: (m.weight || 1) >= w ? homeTheme.accents.primary : `${homeTheme.accents.primary}15`,
                                  color: (m.weight || 1) >= w ? 'white' : homeTheme.text.muted,
                                }}
                              >
                                {w}
                              </button>
                            ))}
                          </div>
                        </div>
                        <button
                          onClick={() => setMetricsConfig(prev => prev.filter(x => x.id !== m.id))}
                          className="shrink-0 text-xs font-medium"
                          style={{ color: '#ef4444' }}
                          aria-label={`Remove metric ${m.name}`}
                        >
                          Remove
                        </button>
                      </div>
                      {/* Role toggles */}
                      {availableRoles.length > 0 && (
                        <div className="mt-1.5">
                          <p className="text-xs mb-1" style={{ color: homeTheme.text.muted }}>
                            Applies to{m.roles.length === 0 ? ' all roles' : ''}:
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {availableRoles.map(roleName => {
                              const isSelected = m.roles.includes(roleName);
                              return (
                                <button
                                  key={roleName}
                                  type="button"
                                  onClick={() => handleMetricRoleToggle(m.id, roleName)}
                                  className="px-2 py-0.5 rounded text-xs transition-colors"
                                  style={{
                                    backgroundColor: isSelected ? homeTheme.accents.primary : `${homeTheme.accents.primary}15`,
                                    color: isSelected ? 'white' : homeTheme.text.muted,
                                  }}
                                >
                                  {roleName}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {(() => {
                const base = metricsConfig.filter(m => m.roles.length === 0).length;
                const overloaded = availableRoles.length === 0
                  ? (metricsConfig.length > 6 ? [{ role: 'all roles', count: metricsConfig.length }] : [])
                  : availableRoles
                      .map(r => ({ role: r, count: base + metricsConfig.filter(m => m.roles.length > 0 && m.roles.includes(r)).length }))
                      .filter(x => x.count > 6);
                return overloaded.length > 0 ? (
                  <div className="mb-3 px-3 py-2 rounded-lg text-xs" style={{ backgroundColor: 'rgba(234,179,8,0.1)', border: '1px solid rgba(234,179,8,0.3)', color: '#fbbf24' }}>
                    <strong>Too many metrics for {overloaded.map(x => `${x.role} (${x.count})`).join(', ')}:</strong> organisers may find it difficult to rate everyone thoroughly before the next match. From testing, keeping it to 6 or fewer per role makes for a smoother session.
                  </div>
                ) : null;
              })()}
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Add metric (e.g. Communication)"
                  value={newMetricName}
                  onChange={e => setNewMetricName(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && newMetricName.trim()) {
                      setMetricsConfig(prev => [...prev, { id: `metric_${Date.now()}`, name: newMetricName.trim(), roles: [], weight: 1 }]);
                      setNewMetricName('');
                    }
                  }}
                  className="flex-1 px-3 py-1.5 rounded-lg text-sm outline-none"
                  style={{ background: homeTheme.background.secondary, color: homeTheme.text.primary, border: `1px solid ${homeTheme.accents.primary}25` }}
                />
                <button
                  onClick={() => {
                    if (newMetricName.trim()) {
                      setMetricsConfig(prev => [...prev, { id: `metric_${Date.now()}`, name: newMetricName.trim(), roles: [], weight: 1 }]);
                      setNewMetricName('');
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium"
                  style={{ background: `${homeTheme.accents.primary}20`, color: homeTheme.accents.primary }}
                >
                  Add
                </button>
              </div>
              {metricsConfig.length > 0 && (
                <div className="mt-4">
                  <label className="block text-xs font-medium mb-2" style={{ color: homeTheme.text.secondary }}>
                    Metric influence on final teams
                  </label>
                  <div className="flex items-center gap-3">
                    <span className="text-xs whitespace-nowrap" style={{ color: homeTheme.text.muted }}>Pure trial</span>
                    <input
                      type="range" min={0} max={100} step={5}
                      value={metricWeight}
                      onChange={(e) => setMetricWeight(parseInt(e.target.value))}
                      className="flex-1 h-2 rounded-lg appearance-none cursor-pointer"
                      style={{ background: `linear-gradient(to right, ${homeTheme.accents.primary} ${metricWeight}%, ${homeTheme.background.primary} ${metricWeight}%)` }}
                    />
                    <span className="text-xs whitespace-nowrap" style={{ color: homeTheme.text.muted }}>Pure metrics</span>
                    <span className="text-sm font-bold min-w-[3ch] text-right" style={{ color: metricWeight > 0 ? homeTheme.accents.primary : homeTheme.text.muted }}>
                      {metricWeight}%
                    </span>
                  </div>
                  <p className="text-xs mt-1.5" style={{ color: homeTheme.text.muted }}>
                    Controls how much committee metric ratings affect final team recommendations vs TrueSkill.
                  </p>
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
        {trial?.status !== 'in_progress' && !trial?.is_demo && (
          <div
            data-demo="demo-discord"
            className="mb-6 rounded-xl border overflow-hidden"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}22`,
            }}
          >
            <div className="w-full flex items-center gap-3 p-5">
              <button
                onClick={() => setDiscordExpanded(!discordExpanded)}
                className="flex items-center gap-3 flex-1 text-left"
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
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" style={{ color: useDiscord ? '#5865F2' : '#64748b' }}>
                  <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286z" />
                </svg>
                <span className="text-sm font-semibold uppercase tracking-wide" style={{ color: homeTheme.text.muted }}>
                  Discord Integration
                </span>
              </button>
              {discordGuildId && (
                <button
                  type="button"
                  onClick={() => setUseDiscord(v => !v)}
                  className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border transition-colors shrink-0"
                  style={useDiscord
                    ? { borderColor: '#5865F233', backgroundColor: '#5865F215', color: '#818cf8' }
                    : { borderColor: `${homeTheme.accents.primary}22`, backgroundColor: 'transparent', color: homeTheme.text.muted }}
                >
                  {useDiscord ? 'Enabled' : 'Disabled'}
                </button>
              )}
            </div>

            {discordExpanded && useDiscord && (
              <div className="px-5 pb-5 space-y-4">
                {!discordGuildId ? (
                  <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                    Link a Discord server in{' '}
                    <span style={{ color: homeTheme.accents.primary }}>Settings</span>
                    {' '}to enable trial channel automation.
                  </p>
                ) : discordChannels ? (
                  <>
                  {/* Server selector */}
                  {(() => {
                    // Derive server list from all channel types - a server with no
                    // Discord categories (type 4) but with voice/text channels would
                    // be invisible if we only scanned allCategories.
                    const allChans = [
                      ...(discordChannels.allCategories || discordChannels.categories),
                      ...(discordChannels.allVoiceChannels || discordChannels.voiceChannels),
                      ...(discordChannels.allTextChannels || discordChannels.textChannels),
                    ];
                    const servers = Array.from(
                      new Map(allChans.filter(c => c.guild_id).map(c => [
                        c.guild_id!,
                        { guild_id: c.guild_id!, guild_name: c.guild_name || null, guild_type: c.guild_type || 'main', game_name: c.game_name || null },
                      ])).values()
                    );
                    if (servers.length <= 1) return null;
                    return (
                      <div>
                        <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
                          Server
                        </label>
                        <select
                          value={selectedServerId || ''}
                          onChange={(e) => {
                            const id = e.target.value || null;
                            setSelectedServerId(id);
                            setDiscordGuildIdOverride(id);
                            setDiscordCategoryId('');
                            setDiscordStagingVoiceId('');
                            setDiscordAnnouncementsId('');
                          }}
                          className="w-full px-3 py-2 rounded-lg border text-sm"
                          style={{
                            backgroundColor: homeTheme.background.primary,
                            borderColor: `${homeTheme.accents.primary}33`,
                            color: homeTheme.text.primary,
                          }}
                        >
                          <option value="">All servers</option>
                          {servers.map(s => (
                            <option key={s.guild_id} value={s.guild_id}>
                              {s.guild_type === 'game' && s.game_name
                                ? `${s.game_name} - ${s.guild_name || s.guild_id}`
                                : s.guild_name || 'Main server'}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })()}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
                        Category
                      </label>
                      <select
                        value={discordCategoryId}
                        onChange={(e) => {
                          const newId = e.target.value;
                          setDiscordCategoryId(newId);
                          // When no server is explicitly picked, derive guild from the category
                          if (!selectedServerId && newId) {
                            const cat = (discordChannels.allCategories || discordChannels.categories).find(c => c.id === newId);
                            if (cat?.guild_id) setDiscordGuildIdOverride(cat.guild_id);
                          }
                        }}
                        className="w-full px-3 py-2 rounded-lg border text-sm"
                        style={{
                          backgroundColor: homeTheme.background.primary,
                          borderColor: `${homeTheme.accents.primary}33`,
                          color: homeTheme.text.primary,
                        }}
                      >
                        <option value="">None (top-level)</option>
                        {(discordChannels.allCategories || discordChannels.categories)
                          .filter(c => !selectedServerId || c.guild_id === selectedServerId)
                          .map(c => {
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
                        {(() => {
                          const allCats = discordChannels.allCategories || discordChannels.categories;
                          const allVoice = (discordChannels.allVoiceChannels || discordChannels.voiceChannels)
                            .filter(c => !selectedServerId || c.guild_id === selectedServerId || !c.guild_id);
                          const catMap = new Map(allCats.map(c => [c.id, c.name]));
                          const groups = new Map<string, { catName: string | null; channels: typeof allVoice }>();
                          allVoice.forEach(ch => {
                            const key = ch.parentId || '__none__';
                            if (!groups.has(key)) groups.set(key, { catName: ch.parentId ? (catMap.get(ch.parentId) || null) : null, channels: [] });
                            groups.get(key)!.channels.push(ch);
                          });
                          return Array.from(groups.values()).map((group, gi) =>
                            group.catName ? (
                              <optgroup key={gi} label={group.catName}>
                                {group.channels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                              </optgroup>
                            ) : (
                              group.channels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)
                            )
                          );
                        })()}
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
                        {(() => {
                          const allCats = discordChannels.allCategories || discordChannels.categories;
                          const allText = (discordChannels.allTextChannels || discordChannels.textChannels)
                            .filter(c => !selectedServerId || c.guild_id === selectedServerId || !c.guild_id);
                          const catMap = new Map(allCats.map(c => [c.id, c.name]));
                          const groups = new Map<string, { catName: string | null; channels: typeof allText }>();
                          allText.forEach(ch => {
                            const key = ch.parentId || '__none__';
                            if (!groups.has(key)) groups.set(key, { catName: ch.parentId ? (catMap.get(ch.parentId) || null) : null, channels: [] });
                            groups.get(key)!.channels.push(ch);
                          });
                          return Array.from(groups.values()).map((group, gi) =>
                            group.catName ? (
                              <optgroup key={gi} label={group.catName}>
                                {group.channels.map(c => <option key={c.id} value={c.id}>#{c.name}</option>)}
                              </optgroup>
                            ) : (
                              group.channels.map(c => <option key={c.id} value={c.id}>#{c.name}</option>)
                            )
                          );
                        })()}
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
        <div data-demo="demo-seeding">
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
                gameRanks={gameRanks}
                editingRankId={editingRankSignupId}
                onEditRank={setEditingRankSignupId}
                onRankChange={handleRankChange}
              />
            ))}
          </div>
        )}
      </div>
        </div>{/* end demo-seeding */}
    </div>
  );
};

export default PreTrialPage;
