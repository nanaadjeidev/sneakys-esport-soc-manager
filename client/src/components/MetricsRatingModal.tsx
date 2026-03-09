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
  winningTeam?: 'teamA' | 'teamB';
  metricsConfig: MetricDefinition[];
  lobbyName: string;
  matchName: string;
  theme: any;
  initialScores?: Record<number, Record<string, number>>;
  readOnly?: boolean;
  filterTeam?: 'teamA' | 'teamB';
  gameCharacters?: GameCharacter[];
  onScoreChange?: (playerId: number, metricId: string, value: number) => void;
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
  onScoreChange,
}) => {
  // Build default scores (5) for every player/metric combo, overlaid with initialScores
  const defaultScores = useMemo(() => {
    // Returns all roles a character fills; falls back to [slotRole] if no character data
    const resolveRoles = (slotRole: string, charId?: number): string[] => {
      if (charId == null || gameCharacters.length === 0) return [slotRole];
      const char = gameCharacters.find(c => c.id === charId);
      const charRoles = char?.roles?.length ? char.roles : char?.primaryRole ? [char.primaryRole] : [];
      return charRoles.length > 0 ? charRoles : [slotRole];
    };

    const getApplicable = (roles: string[], _slotRole: string) =>
      metricsConfig.filter(m => {
        const isDefault = m.roles.length === 0;
        const matchesRole = roles.some(r => m.roles.includes(r));
        return isDefault || matchesRole;
      });

    const defaults: Record<number, Record<string, number>> = {};
    [match.teamA, match.teamB].forEach(team => {
      team.slots.filter(s => s.player).forEach(slot => {
        const pid = slot.player!.id;
        const effectiveRoles = resolveRoles(slot.role, slot.playedCharacter?.id);
        defaults[pid] = {};
        getApplicable(effectiveRoles, slot.role).forEach(metric => {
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

  // Sync with initialScores when it changes (enables live cross-operator view)
  React.useEffect(() => {
    if (initialScores) {
      setScores(prev => {
        const next = { ...prev };
        for (const [pid, metrics] of Object.entries(initialScores)) {
          const numPid = Number(pid);
          next[numPid] = { ...(next[numPid] || {}), ...metrics };
        }
        return next;
      });
    }
  }, [initialScores]);

  if (!isOpen) return null;

  const setScore = (playerId: number, metricId: string, value: number) => {
    setScores(prev => ({
      ...prev,
      [playerId]: {
        ...(prev[playerId] || {}),
        [metricId]: value,
      },
    }));
    onScoreChange?.(playerId, metricId, value);
  };

  const getScore = (playerId: number, metricId: string): number | null => {
    return scores[playerId]?.[metricId] ?? null;
  };

  // Resolve all roles a played character fills; falls back to [slotRole].
  const resolveEffectiveRoles = (slotRole: string, charId?: number): string[] => {
    if (charId == null || gameCharacters.length === 0) return [slotRole];
    const char = gameCharacters.find(c => c.id === charId);
    const charRoles = char?.roles?.length ? char.roles : char?.primaryRole ? [char.primaryRole] : [];
    return charRoles.length > 0 ? charRoles : [slotRole];
  };

  // Get metrics applicable to any of the player's effective roles (union, deduped by id).
  // Flex is "all roles" so it has no special case — default and role-matched metrics apply.
  const getApplicableMetrics = (effectiveRoles: string[], _slotRole: string): MetricDefinition[] => {
    const seen = new Set<string>();
    return metricsConfig.filter(m => {
      const isDefault = m.roles.length === 0;
      const matchesRole = effectiveRoles.some(r => m.roles.includes(r));
      const allowed = isDefault || matchesRole;
      if (allowed) {
        if (seen.has(m.id)) return false;
        seen.add(m.id);
        return true;
      }
      return false;
    });
  };

  // Extract players with their roles and played character from team slots
  const getTeamPlayers = (team: typeof match.teamA) => {
    return team.slots
      .filter(slot => slot.player !== null)
      .map(slot => {
        const charId = slot.playedCharacter?.id;
        const charData = charId != null ? gameCharacters.find(c => c.id === charId) : undefined;
        return {
          player: slot.player!,
          role: slot.role,
          playedCharacterId: charId,
          playedCharacterName: slot.playedCharacter?.name ?? undefined,
          playedCharacterIcon: charData?.icon_main || charData?.icon || undefined,
        };
      });
  };

  const teamAPlayers = getTeamPlayers(match.teamA);
  const teamBPlayers = getTeamPlayers(match.teamB);

  const showTeamA = !filterTeam || filterTeam === 'teamA';
  const showTeamB = !filterTeam || filterTeam === 'teamB';

  const renderTeamSection = (
    teamPlayers: ReturnType<typeof getTeamPlayers>,
    teamId: 'teamA' | 'teamB',
    teamLabel: string,
  ) => {
    const isWinner = teamId === winningTeam;
    const dimTeam = winningTeam != null && !isWinner;
    return (
      <div className={`flex-1 min-w-0 ${dimTeam ? 'opacity-80' : ''}`}>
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
          {teamPlayers.map(({ player, role, playedCharacterId, playedCharacterName, playedCharacterIcon }) => {
            const effectiveRoles = resolveEffectiveRoles(role, playedCharacterId);
            // Mismatch: character's roles don't include the slot role (and slot isn't Flex)
            const roleMismatch = role.toLowerCase() !== 'flex'
              && !effectiveRoles.includes(role)
              && !(effectiveRoles.length === 1 && effectiveRoles[0] === role);
            const applicable = getApplicableMetrics(effectiveRoles, role);
            if (applicable.length === 0) return null;
            return (
              <div
                key={player.id}
                className={`p-3 rounded-lg ${theme.surface} ${theme.border}`}
              >
                <div className="flex items-start gap-2 mb-2 flex-wrap">
                  {player.gameRank?.icon_url && (
                    <img
                      src={player.gameRank.icon_url}
                      alt=""
                      className="w-4 h-4 object-contain mt-0.5"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-sm font-medium ${theme.textPrimary}`}>
                        {player.name}
                      </span>
                      <span className={`text-xs ${theme.textMuted}`}>({role})</span>
                      {playedCharacterName && (
                        <span className="flex items-center gap-1 text-xs text-slate-400">
                          playing
                          {playedCharacterIcon && (
                            <img src={playedCharacterIcon} alt="" className="w-4 h-4 object-contain rounded-sm" />
                          )}
                          {playedCharacterName}
                        </span>
                      )}
                    </div>
                    {/* Show all role tags when a character is selected with roles differing from slot */}
                    {effectiveRoles.length > 0 && (effectiveRoles.length > 1 || effectiveRoles[0] !== role) && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {effectiveRoles.map(r => {
                          const ROLE_COLORS: Record<string, string> = {
                            tank: 'bg-blue-500/25 text-blue-200 border-blue-500/50',
                            warrior: 'bg-blue-500/25 text-blue-200 border-blue-500/50',
                            dps: 'bg-red-500/25 text-red-200 border-red-500/50',
                            damage: 'bg-red-500/25 text-red-200 border-red-500/50',
                            duelist: 'bg-red-500/25 text-red-200 border-red-500/50',
                            slayer: 'bg-red-400/25 text-red-200 border-red-400/50',
                            assassin: 'bg-red-600/25 text-red-200 border-red-600/50',
                            marksman: 'bg-orange-500/25 text-orange-200 border-orange-500/50',
                            support: 'bg-green-500/25 text-green-200 border-green-500/50',
                            healer: 'bg-green-500/25 text-green-200 border-green-500/50',
                            controller: 'bg-purple-500/25 text-purple-200 border-purple-500/50',
                            flex: 'bg-purple-400/25 text-purple-200 border-purple-400/50',
                            initiator: 'bg-cyan-500/25 text-cyan-200 border-cyan-500/50',
                            sentinel: 'bg-yellow-500/25 text-yellow-200 border-yellow-500/50',
                            skirmisher: 'bg-amber-500/25 text-amber-200 border-amber-500/50',
                            roamer: 'bg-amber-400/25 text-amber-200 border-amber-400/50',
                            mage: 'bg-violet-500/25 text-violet-200 border-violet-500/50',
                            jungle: 'bg-emerald-500/25 text-emerald-200 border-emerald-500/50',
                          };
                          const color = ROLE_COLORS[r.toLowerCase()] ?? 'bg-slate-500/25 text-slate-200 border-slate-500/50';
                          return (
                            <span key={r} className={`text-[10px] font-medium px-1.5 py-px rounded border ${color}`}>
                              {r}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
                {roleMismatch && (
                  <div className="flex items-start gap-2 mb-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30">
                    <svg className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                    </svg>
                    <p className="text-[11px] text-amber-300 leading-snug">
                      Playing as <strong>{playedCharacterName}</strong> ({effectiveRoles.join(' / ')} role{effectiveRoles.length > 1 ? 's' : ''}) — metrics shown cover all applicable roles. Rating will count towards <strong>{effectiveRoles.join(' & ')}</strong>, not {role}.
                    </p>
                  </div>
                )}
                <div className="space-y-2">
                  {applicable.map(metric => (
                    <div key={metric.id}>
                      <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                        <p className={`text-xs ${theme.textMuted}`}>{metric.name}</p>
                        {metric.roles.length > 0 && (
                          <span className="text-[9px] px-1.5 py-px rounded bg-purple-500/20 text-purple-300 font-medium border border-purple-500/30">
                            {metric.roles.join(' / ')} specific
                          </span>
                        )}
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
