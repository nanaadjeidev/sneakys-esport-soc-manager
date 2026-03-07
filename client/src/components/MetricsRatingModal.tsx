import React, { useState, useMemo } from 'react';
import type { Match, MetricDefinition } from '../types';

interface GameCharacter {
  id: number;
  name: string;
  icon: string;
  icon_main: string;
  type: string;
  roles: string[];
  primaryRole: string | null;
}

interface MetricsRatingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (scores: Record<number, Record<string, number>>) => void;
  match: Match;
  winningTeam: 'teamA' | 'teamB';
  metricsConfig: MetricDefinition[];
  lobbyName: string;
  matchName: string;
  theme: any;
  initialScores?: Record<number, Record<string, number>>;
  readOnly?: boolean;
  filterTeam?: 'teamA' | 'teamB';
  gameCharacters?: GameCharacter[];
}

export const MetricsRatingModal: React.FC<MetricsRatingModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  match,
  winningTeam,
  metricsConfig,
  lobbyName,
  matchName,
  theme,
  initialScores,
  readOnly = false,
  filterTeam,
  gameCharacters = [],
}) => {
  // Build default scores (5) for every player/metric combo, overlaid with initialScores
  const defaultScores = useMemo(() => {
    const resolveRole = (slotRole: string, charId?: number): string => {
      if (charId == null || gameCharacters.length === 0) return slotRole;
      const char = gameCharacters.find(c => c.id === charId);
      return char?.primaryRole || slotRole;
    };

    const getApplicable = (role: string) =>
      metricsConfig.filter(m => m.roles.length === 0 || m.roles.includes(role));

    const defaults: Record<number, Record<string, number>> = {};
    [match.teamA, match.teamB].forEach(team => {
      team.slots.filter(s => s.player).forEach(slot => {
        const pid = slot.player!.id;
        const effectiveRole = resolveRole(slot.role, slot.playedCharacter?.id);
        defaults[pid] = {};
        getApplicable(effectiveRole).forEach(metric => {
          defaults[pid][metric.id] = 5;
        });
      });
    });

    // Overlay initialScores on top of defaults
    if (initialScores) {
      for (const [pid, metrics] of Object.entries(initialScores)) {
        const numPid = Number(pid);
        if (!defaults[numPid]) defaults[numPid] = {};
        for (const [mid, val] of Object.entries(metrics)) {
          defaults[numPid][mid] = val;
        }
      }
    }

    return defaults;
  }, [match, metricsConfig, initialScores]);

  // scores: playerId -> metricId -> score (1-10)
  const [scores, setScores] = useState<Record<number, Record<string, number>>>(defaultScores);

  if (!isOpen) return null;

  const setScore = (playerId: number, metricId: string, value: number) => {
    setScores(prev => ({
      ...prev,
      [playerId]: {
        ...(prev[playerId] || {}),
        [metricId]: value,
      },
    }));
  };

  const getScore = (playerId: number, metricId: string): number | null => {
    return scores[playerId]?.[metricId] ?? null;
  };

  // Resolve the effective role for metric filtering:
  // if the player has a played character with a primaryRole, use that;
  // otherwise fall back to the slot role.
  const resolveEffectiveRole = (slotRole: string, charId?: number): string => {
    if (charId == null || gameCharacters.length === 0) return slotRole;
    const char = gameCharacters.find(c => c.id === charId);
    return char?.primaryRole || slotRole;
  };

  // Get applicable metrics for a player based on their effective role
  const getApplicableMetrics = (effectiveRole: string): MetricDefinition[] => {
    return metricsConfig.filter(
      m => m.roles.length === 0 || m.roles.includes(effectiveRole)
    );
  };

  // Extract players with their roles and played character from team slots
  const getTeamPlayers = (team: typeof match.teamA) => {
    return team.slots
      .filter(slot => slot.player !== null)
      .map(slot => ({
        player: slot.player!,
        role: slot.role,
        playedCharacterId: slot.playedCharacter?.id ?? undefined,
        playedCharacterName: slot.playedCharacter?.name ?? undefined,
      }));
  };

  const teamAPlayers = getTeamPlayers(match.teamA);
  const teamBPlayers = getTeamPlayers(match.teamB);
  const losingTeam = winningTeam === 'teamA' ? 'teamB' : 'teamA';

  const showTeamA = !filterTeam || filterTeam === 'teamA';
  const showTeamB = !filterTeam || filterTeam === 'teamB';

  const renderTeamSection = (
    teamPlayers: ReturnType<typeof getTeamPlayers>,
    teamId: 'teamA' | 'teamB',
    teamLabel: string,
  ) => {
    const isWinner = teamId === winningTeam;
    return (
      <div className={`flex-1 min-w-0 ${!isWinner ? 'opacity-80' : ''}`}>
        <div className="flex items-center gap-2 mb-3 px-1">
          {isWinner && (
            <svg className="w-5 h-5 text-yellow-400 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
              <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5z" />
              <path d="M19 19H5v-2h14v2z" />
            </svg>
          )}
          <h4 className={`font-semibold text-sm ${isWinner ? 'text-yellow-400' : theme.textMuted}`}>
            {teamLabel}
          </h4>
          {isWinner && (
            <span className="text-xs px-2 py-0.5 rounded bg-yellow-500/20 text-yellow-400 font-medium">
              Winner
            </span>
          )}
        </div>
        <div className="space-y-3">
          {teamPlayers.map(({ player, role, playedCharacterId, playedCharacterName }) => {
            const effectiveRole = resolveEffectiveRole(role, playedCharacterId);
            const roleMismatch = effectiveRole !== role && role.toLowerCase() !== 'flex';
            const applicable = getApplicableMetrics(effectiveRole);
            if (applicable.length === 0) return null;
            return (
              <div
                key={player.id}
                className={`p-3 rounded-lg ${theme.surface} ${theme.border}`}
              >
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  {player.gameRank?.icon_url && (
                    <img
                      src={player.gameRank.icon_url}
                      alt=""
                      className="w-4 h-4 object-contain"
                    />
                  )}
                  <span className={`text-sm font-medium ${theme.textPrimary}`}>
                    {player.name}
                  </span>
                  <span className={`text-xs ${theme.textMuted}`}>({role})</span>
                  {playedCharacterName && (
                    <span className="text-xs text-slate-400">playing {playedCharacterName}</span>
                  )}
                </div>
                {roleMismatch && (
                  <div className="flex items-start gap-2 mb-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30">
                    <svg className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                    </svg>
                    <p className="text-[11px] text-amber-300 leading-snug">
                      Playing as <strong>{playedCharacterName}</strong> ({effectiveRole} role) — metrics and rating will count towards <strong>{effectiveRole}</strong>, not {role}.
                    </p>
                  </div>
                )}
                <div className="space-y-2">
                  {applicable.map(metric => (
                    <div key={metric.id}>
                      <div className="flex items-center gap-1.5 mb-1">
                        <p className={`text-xs ${theme.textMuted}`}>{metric.name}</p>
                        {(metric.weight || 1) > 1 && (
                          <span className="text-[10px] px-1 py-px rounded bg-amber-500/20 text-amber-400 font-medium">
                            x{metric.weight}
                          </span>
                        )}
                      </div>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => {
                          const currentScore = getScore(player.id, metric.id);
                          return (
                            <button
                              key={n}
                              onClick={readOnly ? undefined : () => setScore(player.id, metric.id, n)}
                              disabled={readOnly}
                              className={`w-7 h-7 rounded text-xs font-medium transition-all ${
                                currentScore === n
                                  ? 'bg-amber-500 text-white'
                                  : `${theme.bgTertiary} ${theme.textMuted} ${readOnly ? 'cursor-default' : 'hover:bg-slate-600'}`
                              }`}
                            >
                              {n}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div
        className={`rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto ${theme.surface} ${theme.border}`}
      >
        {/* Header */}
        <div className={`px-6 py-4 border-b ${theme.border}`}>
          <h2 className={`text-lg font-bold ${theme.textPrimary}`}>
            {readOnly ? 'View Ratings' : 'Rate Players'}: {lobbyName} {matchName}
          </h2>
          <p className={`text-sm mt-1 ${theme.textMuted}`}>
            {readOnly
              ? 'Ratings submitted by the team organiser.'
              : 'Rate each player on the metrics below. Unmodified scores default to 5.'}
          </p>
        </div>

        {/* Body */}
        <div className="p-6">
          <div className="flex flex-col lg:flex-row gap-6">
            {showTeamA && renderTeamSection(teamAPlayers, 'teamA', 'Team A')}
            {showTeamA && showTeamB && <div className="hidden lg:block w-px bg-slate-600 self-stretch" />}
            {showTeamA && showTeamB && <div className="lg:hidden h-px bg-slate-600" />}
            {showTeamB && renderTeamSection(teamBPlayers, 'teamB', 'Team B')}
          </div>
        </div>

        {/* Footer */}
        <div className={`px-6 py-4 border-t ${theme.border} flex justify-end gap-3`}>
          {readOnly ? (
            <button
              onClick={onClose}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${theme.bgTertiary} ${theme.textMuted} hover:opacity-80 transition-colors`}
            >
              Close
            </button>
          ) : (
            <>
              <button
                onClick={() => onSubmit(scores)}
                className={`px-4 py-2 rounded-lg text-sm font-medium ${theme.bgTertiary} ${theme.textMuted} hover:opacity-80 transition-colors`}
              >
                Use Defaults
              </button>
              <button
                onClick={() => onSubmit(scores)}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-amber-500 text-white hover:bg-amber-400 transition-colors"
              >
                Submit Ratings
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
