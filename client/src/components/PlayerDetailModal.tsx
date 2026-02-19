import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from '../contexts/ThemeContext';
import type { Player, PlayerNotes, RoundNotes, PlayerRatingDelta, MatchHistoryEntry, MetricDefinition, MetricScores } from '../types';

interface SignupData {
  signup_id: number;
  player_name: string;
  player_email: string;
  discord_username: string;
  in_game_name: string;
  current_rank: string;
  peak_rank: string;
  roles_positions: string;
  availability: string;
  preferred_contact: string;
  previous_experience: string;
  team_experience: string;
  additional_notes: string;
  custom_responses: Record<string, any>;
  signed_up_at: string;
  rating: number | null;
  evaluator_notes: string;
  status: string;
  character_details?: Array<{
    character_id: number;
    character_name: string;
    icon_url?: string;
    icon_main_url?: string;
  }>;
  main_character_id?: number | null;
}

interface Comment {
  comment_id: number;
  user_id: number;
  user_name: string;
  comment: string;
  created_at: string;
}

interface PlayerDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  player: Player;
  uniId: string;
  trialSessionId: string;
  matchHistory: MatchHistoryEntry[];
  playerNotes: PlayerNotes;
  roundNotes?: RoundNotes;
  currentRound?: number;
  onSaveNote?: (playerId: number, note: string) => void;
  ratingDelta?: PlayerRatingDelta;
  metricsConfig?: MetricDefinition[];
  metricScores?: MetricScores;
  metricWeight?: number;
  rankBias?: number;
  maxRankOrder?: number | null;
}

export const PlayerDetailModal: React.FC<PlayerDetailModalProps> = ({
  isOpen,
  onClose,
  player,
  uniId,
  trialSessionId,
  matchHistory,
  playerNotes,
  roundNotes,
  currentRound = 1,
  onSaveNote,
  ratingDelta,
  metricsConfig = [],
  metricScores = {},
  metricWeight = 0,
  rankBias = 0,
  maxRankOrder = null,
}) => {
  const { theme } = useTheme();
  const [signup, setSignup] = useState<SignupData | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newComment, setNewComment] = useState('');
  const [localNote, setLocalNote] = useState(playerNotes[player.id] || '');
  const [editingNote, setEditingNote] = useState(false);

  // Filter match history for this player
  const playerMatches = matchHistory.filter(entry =>
    entry.teamA.players.some(p => p.id === player.id) ||
    entry.teamB.players.some(p => p.id === player.id)
  );

  // Compute per-metric averages for this player across all matches
  const playerMetricBreakdown = React.useMemo(() => {
    if (metricsConfig.length === 0 || Object.keys(metricScores).length === 0) return null;

    const metricWeightMap: Record<string, number> = {};
    for (const m of metricsConfig) {
      metricWeightMap[m.id] = m.weight || 1;
    }

    // Collect scores per metric: metricId -> { totalScore, count }
    const perMetric: Record<string, { totalScore: number; count: number; weight: number; name: string }> = {};
    // Also collect for weighted average
    const allEntries: { score: number; weight: number }[] = [];

    for (const [, matchScores] of Object.entries(metricScores)) {
      const playerScores = matchScores[player.id];
      if (!playerScores) continue;

      for (const [metricId, score] of Object.entries(playerScores)) {
        const w = metricWeightMap[metricId] || 1;
        const def = metricsConfig.find(m => m.id === metricId);
        if (!perMetric[metricId]) {
          perMetric[metricId] = { totalScore: 0, count: 0, weight: w, name: def?.name || metricId };
        }
        perMetric[metricId].totalScore += score;
        perMetric[metricId].count += 1;
        allEntries.push({ score, weight: w });
      }
    }

    if (allEntries.length === 0) return null;

    // Weighted average across all matches, normalized to 0-100
    const totalWeight = allEntries.reduce((sum, e) => sum + e.weight, 0);
    const weightedSum = allEntries.reduce((sum, e) => sum + e.score * e.weight, 0);
    const weightedAvg100 = totalWeight > 0 ? (weightedSum / totalWeight / 10) * 100 : 0;

    // Per-metric simple averages (for display)
    const metrics = Object.entries(perMetric).map(([id, data]) => ({
      id,
      name: data.name,
      avg: data.totalScore / data.count,
      weight: data.weight,
      count: data.count,
    }));

    return { metrics, weightedAvg100 };
  }, [metricsConfig, metricScores, player.id]);

  // Compute composite score breakdown
  const scoreBreakdown = React.useMemo(() => {
    const trialScore = player.trialRating ?? 50;

    // Rank normalization: (rankOrder / maxRankOrder) * 100
    let rankScore: number | null = null;
    if (rankBias > 0 && player.rankOrder != null && maxRankOrder) {
      rankScore = (player.rankOrder / maxRankOrder) * 100;
    }

    // Base score (TrueSkill + rank blend)
    let baseScore = trialScore;
    if (rankBias > 0 && rankScore != null) {
      const rBias = rankBias / 100;
      baseScore = (1 - rBias) * trialScore + rBias * rankScore;
    }

    // Metric blend
    const metricAvg = playerMetricBreakdown?.weightedAvg100 ?? null;
    let finalScore = baseScore;
    if (metricAvg != null && metricWeight > 0) {
      const mBias = metricWeight / 100;
      finalScore = (1 - mBias) * baseScore + mBias * metricAvg;
    }

    // Contribution percentages for the stacked bar
    const trialPct = rankBias > 0
      ? (100 - rankBias) * (metricWeight > 0 ? (100 - metricWeight) / 100 : 1)
      : (metricWeight > 0 ? (100 - metricWeight) : 100);
    const rankPct = rankBias > 0
      ? rankBias * (metricWeight > 0 ? (100 - metricWeight) / 100 : 1)
      : 0;
    const metricPct = metricWeight > 0 ? metricWeight : 0;

    return {
      trialScore: Math.round(trialScore * 10) / 10,
      rankScore: rankScore != null ? Math.round(rankScore * 10) / 10 : null,
      metricAvg: metricAvg != null ? Math.round(metricAvg * 10) / 10 : null,
      baseScore: Math.round(baseScore * 10) / 10,
      finalScore: Math.round(finalScore * 10) / 10,
      trialPct: Math.round(trialPct),
      rankPct: Math.round(rankPct),
      metricPct: Math.round(metricPct),
    };
  }, [player.trialRating, player.rankOrder, rankBias, metricWeight, playerMetricBreakdown]);

  // Fetch signup details
  useEffect(() => {
    if (!isOpen) return;

    const fetchSignup = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await fetch(
          `/api/committee/${uniId}/trials/signups/${player.id}`,
          { credentials: 'include' }
        );

        if (!response.ok) {
          throw new Error('Failed to fetch signup details');
        }

        const data = await response.json();
        setSignup(data.signup);
        setComments(data.comments || []);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchSignup();
  }, [isOpen, player.id, uniId]);

  // Sync local note with prop changes
  useEffect(() => {
    setLocalNote(playerNotes[player.id] || '');
  }, [playerNotes, player.id]);

  // ESC to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Lock body scroll
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  const handleAddComment = async () => {
    if (!newComment.trim()) return;

    try {
      const response = await fetch(
        `/api/committee/${uniId}/trials/signups/${player.id}/comments`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ comment: newComment.trim() }),
        }
      );

      if (!response.ok) {
        throw new Error('Failed to add comment');
      }

      setNewComment('');
      // Refetch comments
      const refetch = await fetch(
        `/api/committee/${uniId}/trials/signups/${player.id}`,
        { credentials: 'include' }
      );
      if (refetch.ok) {
        const data = await refetch.json();
        setComments(data.comments || []);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveNote = useCallback(() => {
    if (onSaveNote) {
      onSaveNote(player.id, localNote);
    }
    setEditingNote(false);
  }, [onSaveNote, player.id, localNote]);

  // Rating color helpers
  const getRatingColor = (rating: number | null | undefined): string => {
    if (rating == null) return 'text-slate-400';
    if (rating >= 90) return 'text-green-400';
    if (rating >= 75) return 'text-lime-400';
    if (rating >= 60) return 'text-yellow-400';
    if (rating >= 40) return 'text-orange-400';
    return 'text-red-400';
  };

  const getConfidencePercent = (sigma: number): number =>
    Math.max(0, Math.round((1 - sigma / 16.667) * 100));

  const getConfidenceColor = (sigma: number): string => {
    if (sigma < 8) return 'bg-green-400';
    if (sigma < 12) return 'bg-yellow-400';
    if (sigma < 15) return 'bg-orange-400';
    return 'bg-red-400';
  };

  if (!isOpen) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-purple-500/20 bg-gradient-to-br from-slate-800 to-slate-900 shadow-2xl shadow-purple-500/10 mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-gradient-to-r from-slate-800 to-slate-900 border-b border-purple-500/20 px-6 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-xl font-bold text-white truncate">{player.name}</h2>
                {player.gameRank?.icon_url && !player.gameRank.icon_url.includes('null') && (
                  <img
                    src={player.gameRank.icon_url}
                    alt={player.gameRank.display_name}
                    className="w-6 h-6 object-contain"
                    title={player.gameRank.display_name}
                  />
                )}
                {player.gameRank?.display_name && (
                  <span className="text-sm text-purple-300">{player.gameRank.display_name}</span>
                )}
              </div>
              {!loading && signup && (
                <div className="flex items-center gap-4 mt-1 flex-wrap text-sm text-slate-400">
                  {signup.discord_username && (
                    <span title="Discord">
                      <svg className="w-3.5 h-3.5 inline mr-1" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z" />
                      </svg>
                      {signup.discord_username}
                    </span>
                  )}
                  {signup.player_email && (
                    <span title="Email">
                      <svg className="w-3.5 h-3.5 inline mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                      </svg>
                      {signup.player_email}
                    </span>
                  )}
                  {signup.signed_up_at && (
                    <span title="Signed up">
                      <svg className="w-3.5 h-3.5 inline mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      {new Date(signup.signed_up_at).toLocaleDateString()}
                    </span>
                  )}
                </div>
              )}
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 transition-colors flex-shrink-0"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {loading && (
            <div className="text-center py-8">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-purple-400"></div>
              <p className="text-slate-400 text-sm mt-2">Loading details...</p>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-300 text-sm">
              {error}
            </div>
          )}

          {/* TrueSkill Stats */}
          {(player.trialRating != null || (player.roleRatings && Object.keys(player.roleRatings).length > 0)) && (
            <section>
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-3">TrueSkill Ratings</h3>
              <div className="bg-slate-800/60 rounded-xl border border-slate-600/30 p-4 space-y-3">
                {/* Overall rating */}
                <div className="flex items-center gap-3">
                  <span className="text-sm text-slate-400">Overall</span>
                  <span className={`text-2xl font-bold ${getRatingColor(player.trialRating)}`}>
                    {player.trialRating != null ? Math.round(player.trialRating) : 'N/A'}
                  </span>
                  {ratingDelta && ratingDelta.muDelta !== 0 && (
                    <span className={`text-sm font-bold ${ratingDelta.muDelta > 0 ? 'text-green-400' : 'text-red-400'}`}>
                      {ratingDelta.muDelta > 0 ? '+' : ''}{ratingDelta.muDelta}
                    </span>
                  )}
                </div>

                {/* Per-role breakdown */}
                {player.roleRatings && Object.keys(player.roleRatings).length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-700/50">
                    {Object.entries(player.roleRatings).map(([role, rr]) => {
                      const confidence = getConfidencePercent(rr.sigma);
                      return (
                        <div key={role} className="flex items-center gap-3">
                          <span className="text-xs text-slate-400 w-20 truncate" title={role}>{role}</span>
                          <span className={`text-sm font-semibold ${getRatingColor(rr.mu)} w-8 text-right`}>
                            {Math.round(rr.mu)}
                          </span>
                          {/* Confidence bar */}
                          <div className="flex-1 h-2 bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${getConfidenceColor(rr.sigma)}`}
                              style={{ width: `${confidence}%` }}
                            />
                          </div>
                          <span className="text-xs text-slate-500 w-20 text-right">
                            {confidence}% ({rr.matchesInRole} game{rr.matchesInRole !== 1 ? 's' : ''})
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Score Breakdown */}
          {(rankBias > 0 || (playerMetricBreakdown && metricWeight > 0)) && player.trialRating != null && (
            <section>
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-3">Score Breakdown</h3>
              <div className="bg-slate-800/60 rounded-xl border border-slate-600/30 p-4 space-y-4">
                {/* Final composite score */}
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-400">Composite Score</span>
                  <span className={`text-2xl font-bold ${getRatingColor(scoreBreakdown.finalScore)}`}>
                    {scoreBreakdown.finalScore}
                  </span>
                </div>

                {/* Weight bar */}
                <div>
                  <div className="flex h-3 rounded-full overflow-hidden">
                    {scoreBreakdown.trialPct > 0 && (
                      <div
                        className="bg-purple-500 transition-all"
                        style={{ width: `${scoreBreakdown.trialPct}%` }}
                        title={`TrueSkill: ${scoreBreakdown.trialPct}%`}
                      />
                    )}
                    {scoreBreakdown.rankPct > 0 && (
                      <div
                        className="bg-cyan-500 transition-all"
                        style={{ width: `${scoreBreakdown.rankPct}%` }}
                        title={`Rank: ${scoreBreakdown.rankPct}%`}
                      />
                    )}
                    {scoreBreakdown.metricPct > 0 && (
                      <div
                        className="bg-amber-500 transition-all"
                        style={{ width: `${scoreBreakdown.metricPct}%` }}
                        title={`Metrics: ${scoreBreakdown.metricPct}%`}
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-4 mt-2 flex-wrap">
                    {scoreBreakdown.trialPct > 0 && (
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-sm bg-purple-500" />
                        <span className="text-xs text-slate-400">TrueSkill {scoreBreakdown.trialPct}%</span>
                      </div>
                    )}
                    {scoreBreakdown.rankPct > 0 && (
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-sm bg-cyan-500" />
                        <span className="text-xs text-slate-400">Rank {scoreBreakdown.rankPct}%</span>
                      </div>
                    )}
                    {scoreBreakdown.metricPct > 0 && (
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                        <span className="text-xs text-slate-400">Metrics {scoreBreakdown.metricPct}%</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Component rows */}
                <div className="space-y-2 pt-2 border-t border-slate-700/50">
                  {/* TrueSkill */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <div className="w-1.5 h-4 rounded-full bg-purple-500" />
                      <span className="text-sm text-slate-300">TrueSkill</span>
                    </div>
                    <span className={`text-sm font-semibold ${getRatingColor(scoreBreakdown.trialScore)}`}>
                      {scoreBreakdown.trialScore}
                    </span>
                  </div>

                  {/* Rank */}
                  {scoreBreakdown.rankScore != null && (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <div className="w-1.5 h-4 rounded-full bg-cyan-500" />
                        <span className="text-sm text-slate-300">In-Game Rank</span>
                        {player.gameRank?.display_name && (
                          <span className="text-xs text-slate-500">({player.gameRank.display_name})</span>
                        )}
                      </div>
                      <span className={`text-sm font-semibold ${getRatingColor(scoreBreakdown.rankScore)}`}>
                        {scoreBreakdown.rankScore}
                      </span>
                    </div>
                  )}

                  {/* Metrics */}
                  {playerMetricBreakdown && metricWeight > 0 && (
                    <>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <div className="w-1.5 h-4 rounded-full bg-amber-500" />
                          <span className="text-sm text-slate-300">Metrics Average</span>
                        </div>
                        <span className={`text-sm font-semibold ${getRatingColor(scoreBreakdown.metricAvg)}`}>
                          {scoreBreakdown.metricAvg}
                        </span>
                      </div>
                      {/* Individual metrics */}
                      <div className="ml-5 space-y-1.5 pt-1">
                        {playerMetricBreakdown.metrics.map((m) => (
                          <div key={m.id} className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs text-slate-400 truncate">{m.name}</span>
                              {m.weight > 1 && (
                                <span className="text-[10px] px-1 py-0.5 rounded bg-amber-500/20 text-amber-400 flex-shrink-0">
                                  {m.weight}x
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              {/* Mini bar */}
                              <div className="w-16 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-amber-400"
                                  style={{ width: `${(m.avg / 10) * 100}%` }}
                                />
                              </div>
                              <span className="text-xs font-medium text-slate-300 w-8 text-right">
                                {m.avg.toFixed(1)}
                              </span>
                              <span className="text-[10px] text-slate-600">
                                /{m.count} game{m.count !== 1 ? 's' : ''}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Signup Info (from API) */}
          {!loading && signup && (
            <section>
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-3">Signup Information</h3>
              <div className="bg-slate-800/60 rounded-xl border border-slate-600/30 p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {signup.in_game_name && (
                    <div>
                      <p className="text-xs text-slate-500 mb-0.5">In-Game Name</p>
                      <p className="text-sm text-white">{signup.in_game_name}</p>
                    </div>
                  )}
                  {signup.current_rank && (
                    <div>
                      <p className="text-xs text-slate-500 mb-0.5">Current Rank</p>
                      <p className="text-sm text-white">{signup.current_rank}</p>
                    </div>
                  )}
                  {signup.peak_rank && (
                    <div>
                      <p className="text-xs text-slate-500 mb-0.5">Peak Rank</p>
                      <p className="text-sm text-white">{signup.peak_rank}</p>
                    </div>
                  )}
                  {signup.roles_positions && (
                    <div>
                      <p className="text-xs text-slate-500 mb-0.5">Roles/Positions</p>
                      <p className="text-sm text-white">{signup.roles_positions}</p>
                    </div>
                  )}
                  {signup.availability && (
                    <div>
                      <p className="text-xs text-slate-500 mb-0.5">Availability</p>
                      <p className="text-sm text-white">{signup.availability}</p>
                    </div>
                  )}
                  {signup.preferred_contact && (
                    <div>
                      <p className="text-xs text-slate-500 mb-0.5">Preferred Contact</p>
                      <p className="text-sm text-white">{signup.preferred_contact}</p>
                    </div>
                  )}
                </div>

                {/* Mains with icons */}
                {player.mains && player.mains.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-slate-700/50">
                    <p className="text-xs text-slate-500 mb-2">Mains</p>
                    <div className="flex items-center gap-2 flex-wrap">
                      {player.mains.map((main, idx) => (
                        <div
                          key={main.id}
                          className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-700/50 border border-slate-600/30"
                          title={`${main.name}${idx === 0 ? ' (Main)' : ''}`}
                        >
                          <img
                            src={idx === 0 && main.icon_main ? main.icon_main : main.icon}
                            alt={main.name}
                            className={`w-6 h-6 rounded border bg-slate-900/50 ${
                              idx === 0 ? 'border-yellow-500/50' : 'border-slate-600'
                            }`}
                          />
                          <span className="text-xs text-slate-300">{main.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Experience sections */}
                {(signup.previous_experience || signup.team_experience || signup.additional_notes) && (
                  <div className="mt-4 pt-3 border-t border-slate-700/50 space-y-3">
                    {signup.previous_experience && (
                      <div>
                        <p className="text-xs text-slate-500 mb-0.5">Previous Experience</p>
                        <p className="text-sm text-slate-300 whitespace-pre-wrap">{signup.previous_experience}</p>
                      </div>
                    )}
                    {signup.team_experience && (
                      <div>
                        <p className="text-xs text-slate-500 mb-0.5">Team Experience</p>
                        <p className="text-sm text-slate-300 whitespace-pre-wrap">{signup.team_experience}</p>
                      </div>
                    )}
                    {signup.additional_notes && (
                      <div>
                        <p className="text-xs text-slate-500 mb-0.5">Additional Notes</p>
                        <p className="text-sm text-slate-300 whitespace-pre-wrap">{signup.additional_notes}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Custom field responses */}
                {signup.custom_responses && Object.keys(signup.custom_responses).length > 0 && (
                  <div className="mt-4 pt-3 border-t border-slate-700/50">
                    <p className="text-xs text-slate-500 mb-2">Custom Responses</p>
                    <div className="space-y-2">
                      {Object.entries(signup.custom_responses).map(([fieldId, value]) => {
                        // Skip internal/already-displayed fields
                        if (typeof value === 'object' && value !== null && 'character_ids' in value) return null;
                        if (fieldId === 'roles_positions' || fieldId === 'main_characters') return null;
                        const displayValue = typeof value === 'string' ? value
                          : typeof value === 'number' ? String(value)
                          : typeof value === 'boolean' ? (value ? 'Yes' : 'No')
                          : JSON.stringify(value);
                        if (!displayValue || displayValue === '{}' || displayValue === '[]') return null;
                        return (
                          <div key={fieldId} className="flex gap-2">
                            <span className="text-xs text-slate-500 flex-shrink-0">{fieldId}:</span>
                            <span className="text-xs text-slate-300">{displayValue}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Match History */}
          {playerMatches.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-3">
                Match History ({playerMatches.length})
              </h3>
              <div className="space-y-2">
                {playerMatches.map((entry, idx) => {
                  const isTeamA = entry.teamA.players.some(p => p.id === player.id);
                  const playerData = isTeamA
                    ? entry.teamA.players.find(p => p.id === player.id)
                    : entry.teamB.players.find(p => p.id === player.id);
                  const won = (isTeamA && entry.winner === 'teamA') || (!isTeamA && entry.winner === 'teamB');

                  // Per-match metric scores
                  const matchScores = entry.matchKey ? metricScores[entry.matchKey]?.[player.id] : null;
                  let matchMetricAvg: number | null = null;
                  let matchMetricDetails: Array<{ name: string; score: number }> = [];
                  if (matchScores && metricsConfig.length > 0) {
                    const entries: { score: number; weight: number }[] = [];
                    for (const [metricId, score] of Object.entries(matchScores)) {
                      const def = metricsConfig.find(m => m.id === metricId);
                      const w = def?.weight || 1;
                      entries.push({ score: score as number, weight: w });
                      if (def) matchMetricDetails.push({ name: def.name, score: score as number });
                    }
                    if (entries.length > 0) {
                      const totalW = entries.reduce((s, e) => s + e.weight, 0);
                      matchMetricAvg = entries.reduce((s, e) => s + e.score * e.weight, 0) / totalW;
                    }
                  }

                  const ratingDelta = playerData?.ratingBefore != null && playerData?.ratingAfter != null
                    ? Math.round(playerData.ratingAfter) - Math.round(playerData.ratingBefore)
                    : null;

                  return (
                    <div key={idx} className="bg-slate-800/60 rounded-xl border border-slate-600/30 p-3">
                      {/* Top row: round/lobby + result + rating delta */}
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                            R{entry.round} · {entry.lobbyName}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            won ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
                          }`}>
                            {won ? 'Win' : 'Loss'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {/* Metric score badge */}
                          {matchMetricAvg != null && (
                            <span
                              className="text-[10px] font-medium text-amber-300 bg-amber-900/20 border border-amber-600/30 px-1.5 py-0.5 rounded"
                              title={matchMetricDetails.map(d => `${d.name}: ${d.score}/10`).join('\n')}
                            >
                              ★ {matchMetricAvg.toFixed(1)}/10
                            </span>
                          )}
                          {/* Rating delta */}
                          {playerData?.ratingBefore != null && playerData?.ratingAfter != null && (
                            <span className="text-xs text-slate-400">
                              {Math.round(playerData.ratingBefore)}
                              <span className="text-slate-600 mx-1">→</span>
                              <span className={getRatingColor(playerData.ratingAfter)}>
                                {Math.round(playerData.ratingAfter)}
                              </span>
                              {ratingDelta != null && (
                                <span className={`ml-1 text-[10px] font-semibold ${ratingDelta >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                                  ({ratingDelta >= 0 ? '+' : ''}{ratingDelta})
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Bottom row: role + character */}
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] text-slate-500 bg-slate-700/40 px-2 py-0.5 rounded">
                          {playerData?.role || 'Flex'}
                        </span>
                        {playerData?.playedCharacter ? (
                          <div className="flex items-center gap-1.5">
                            <img
                              src={playerData.playedCharacter.icon}
                              alt={playerData.playedCharacter.name}
                              className="w-6 h-6 rounded border border-slate-600/50"
                            />
                            <span className="text-xs text-slate-300">{playerData.playedCharacter.name}</span>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-600 italic">No character recorded</span>
                        )}
                        {/* Per-metric breakdown tooltip on hover */}
                        {matchMetricDetails.length > 0 && (
                          <div className="ml-auto flex items-center gap-1 flex-wrap justify-end">
                            {matchMetricDetails.map(d => (
                              <span key={d.name} className="text-[9px] text-slate-500 bg-slate-700/40 px-1 py-px rounded">
                                {d.name}: <span className="text-slate-300">{d.score}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Trial Notes (per-round) */}
          <section>
            <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-3">Trial Notes</h3>
            <div className="bg-slate-800/60 rounded-xl border border-slate-600/30 p-4 space-y-3">
              {/* Previous rounds' notes (read-only) */}
              {roundNotes && Object.keys(roundNotes)
                .map(Number)
                .sort((a, b) => a - b)
                .filter(r => r < currentRound && roundNotes[r]?.[player.id])
                .map(r => (
                  <div key={r} className="border-l-2 border-slate-600 pl-3">
                    <span className="text-xs font-medium text-slate-500">Round {r}</span>
                    <p className="text-sm text-slate-400 whitespace-pre-wrap mt-0.5">{roundNotes[r][player.id]}</p>
                  </div>
                ))
              }
              {/* Current round note (editable) */}
              <div className={`${roundNotes && Object.keys(roundNotes).some(r => Number(r) < currentRound && roundNotes[Number(r)]?.[player.id]) ? 'border-l-2 border-purple-500/50 pl-3' : ''}`}>
                <span className="text-xs font-medium text-purple-400">Round {currentRound}</span>
                {editingNote ? (
                  <div className="mt-1">
                    <textarea
                      autoFocus
                      value={localNote}
                      onChange={(e) => setLocalNote(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && e.ctrlKey) handleSaveNote();
                        if (e.key === 'Escape') setEditingNote(false);
                      }}
                      className="w-full bg-slate-700 border border-slate-500 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-purple-500"
                      rows={2}
                      placeholder="Add note for this round (Ctrl+Enter to save)"
                    />
                    <div className="flex gap-2 mt-1.5">
                      <button
                        onClick={handleSaveNote}
                        className="px-3 py-1 bg-purple-600 hover:bg-purple-500 rounded-lg text-xs font-medium text-white transition-colors"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => {
                          setLocalNote(playerNotes[player.id] || '');
                          setEditingNote(false);
                        }}
                        className="px-3 py-1 bg-slate-700 hover:bg-slate-600 rounded-lg text-xs font-medium text-slate-300 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className="cursor-pointer hover:bg-slate-700/50 rounded-lg p-1.5 -m-1 mt-0.5 transition-colors"
                    onClick={() => setEditingNote(true)}
                  >
                    {localNote ? (
                      <p className="text-sm text-slate-300 whitespace-pre-wrap">{localNote}</p>
                    ) : (
                      <p className="text-sm text-slate-500 italic">Click to add a note...</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Comments (from DB) */}
          <section>
            <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-3">
              Comments ({comments.length})
            </h3>
            <div className="bg-slate-800/60 rounded-xl border border-slate-600/30 p-4 space-y-3">
              {comments.length === 0 && !loading && (
                <p className="text-sm text-slate-500 text-center py-2">No comments yet</p>
              )}
              {comments.map((comment) => (
                <div
                  key={comment.comment_id}
                  className="p-3 rounded-lg bg-slate-700/50"
                >
                  <div className="flex justify-between items-start mb-1">
                    <span className="text-xs font-medium text-purple-300">{comment.user_name}</span>
                    <span className="text-xs text-slate-500">
                      {new Date(comment.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 whitespace-pre-wrap">{comment.comment}</p>
                </div>
              ))}

              {/* Add comment */}
              <div className="pt-2 border-t border-slate-700/50">
                <textarea
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.ctrlKey) handleAddComment();
                  }}
                  className="w-full bg-slate-700 border border-slate-500 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-purple-500 mb-2"
                  rows={2}
                  placeholder="Add a comment (Ctrl+Enter to submit)..."
                />
                <button
                  onClick={handleAddComment}
                  disabled={!newComment.trim()}
                  className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg text-xs font-medium text-white transition-colors"
                >
                  Add Comment
                </button>
              </div>
            </div>
          </section>

          {/* Evaluation (from committee review) */}
          {!loading && signup && (signup.rating != null || signup.evaluator_notes) && (
            <section>
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-3">Committee Evaluation</h3>
              <div className="bg-slate-800/60 rounded-xl border border-slate-600/30 p-4 space-y-2">
                {signup.rating != null && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">Rating:</span>
                    <span className="text-sm font-bold text-cyan-400">{signup.rating}/10</span>
                  </div>
                )}
                {signup.evaluator_notes && (
                  <div>
                    <span className="text-xs text-slate-500">Notes:</span>
                    <p className="text-sm text-slate-300 mt-1 whitespace-pre-wrap">{signup.evaluator_notes}</p>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
