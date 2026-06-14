import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import type { Match, MetricDefinition, PlayedCharacter } from '../types';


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
  onSetPlayedCharacter?: (teamId: 'teamA' | 'teamB', slotId: string, character: PlayedCharacter | null) => void;
}

const ROLE_COLORS: Record<string, string> = {
  tank:       'bg-blue-500/25 text-blue-200 border-blue-500/50',
  warrior:    'bg-blue-500/25 text-blue-200 border-blue-500/50',
  bruiser:    'bg-blue-400/25 text-blue-200 border-blue-400/50',
  dps:        'bg-red-500/25 text-red-200 border-red-500/50',
  damage:     'bg-red-500/25 text-red-200 border-red-500/50',
  duelist:    'bg-red-500/25 text-red-200 border-red-500/50',
  slayer:     'bg-red-400/25 text-red-200 border-red-400/50',
  assassin:   'bg-red-600/25 text-red-200 border-red-600/50',
  marksman:   'bg-orange-500/25 text-orange-200 border-orange-500/50',
  support:    'bg-green-500/25 text-green-200 border-green-500/50',
  healer:     'bg-green-500/25 text-green-200 border-green-500/50',
  heal:       'bg-green-500/25 text-green-200 border-green-500/50',
  anchor:     'bg-green-400/25 text-green-200 border-green-400/50',
  controller: 'bg-purple-500/25 text-purple-200 border-purple-500/50',
  flex:       'bg-purple-400/25 text-purple-200 border-purple-400/50',
  initiator:  'bg-cyan-500/25 text-cyan-200 border-cyan-500/50',
  sentinel:   'bg-yellow-500/25 text-yellow-200 border-yellow-500/50',
  skirmisher: 'bg-amber-500/25 text-amber-200 border-amber-500/50',
  roamer:     'bg-amber-400/25 text-amber-200 border-amber-400/50',
  mage:       'bg-violet-500/25 text-violet-200 border-violet-500/50',
  jungle:     'bg-emerald-500/25 text-emerald-200 border-emerald-500/50',
};
const getRoleColor = (role: string) =>
  ROLE_COLORS[role.toLowerCase()] ?? 'bg-slate-500/25 text-slate-200 border-slate-500/50';

export const MetricsRatingModal: React.FC<MetricsRatingModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  match,
  winningTeam,
  metricsConfig,
  lobbyName,
  matchName,
  initialScores,
  readOnly = false,
  filterTeam,
  gameCharacters = [],
  onScoreChange,
  onSetPlayedCharacter,
}) => {
  // Build default scores (5) for every player/metric combo, overlaid with initialScores
  const defaultScores = useMemo(() => {
    const resolveRoles = (slotRole: string, charId?: number): string[] => {
      if (charId == null || gameCharacters.length === 0) return [slotRole];
      const char = gameCharacters.find(c => c.id === charId);
      const charRoles = char?.roles?.length ? char.roles : char?.primaryRole ? [char.primaryRole] : [];
      return charRoles.length > 0 ? charRoles : [slotRole];
    };

    const getApplicable = (roles: string[]) =>
      metricsConfig.filter(m => m.roles.length === 0 || roles.some(r => m.roles.includes(r)));

    const defaults: Record<number, Record<string, number>> = {};
    [match.teamA, match.teamB].forEach(team => {
      team.slots.filter(s => s.player).forEach(slot => {
        const pid = slot.player!.id;
        const effectiveRoles = resolveRoles(slot.role, slot.playedCharacter?.id);
        defaults[pid] = {};
        getApplicable(effectiveRoles).forEach(metric => {
          defaults[pid][metric.id] = 5;
        });
      });
    });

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

  const [scores, setScores] = useState<Record<number, Record<string, number>>>(defaultScores);
  const [characterPickerFor, setCharacterPickerFor] = useState<string | null>(null);
  const [characterSearch, setCharacterSearch] = useState('');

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
      [playerId]: { ...(prev[playerId] || {}), [metricId]: value },
    }));
    onScoreChange?.(playerId, metricId, value);
  };

  const getScore = (playerId: number, metricId: string): number => {
    return scores[playerId]?.[metricId] ?? 5;
  };

  const resolveEffectiveRoles = (slotRole: string, charId?: number): string[] => {
    if (charId == null || gameCharacters.length === 0) return [slotRole];
    const char = gameCharacters.find(c => c.id === charId);
    const charRoles = char?.roles?.length ? char.roles : char?.primaryRole ? [char.primaryRole] : [];
    // Always include the slot role so metrics tagged to it show regardless of character mapping name
    return [...new Set([...charRoles, slotRole])];
  };

  const getApplicableMetrics = (effectiveRoles: string[]): MetricDefinition[] => {
    const seen = new Set<string>();
    return metricsConfig.filter(m => {
      const allowed = m.roles.length === 0 ||
        effectiveRoles.some(r => m.roles.some((mr: string) => mr.toLowerCase() === r.toLowerCase()));
      if (allowed && !seen.has(m.id)) { seen.add(m.id); return true; }
      return false;
    });
  };

  const getTeamSlots = (team: typeof match.teamA) =>
    team.slots.filter(s => s.player !== null).map(slot => {
      const charData = slot.playedCharacter?.id != null
        ? gameCharacters.find(c => c.id === slot.playedCharacter!.id)
        : undefined;
      return {
        player: slot.player!,
        role: slot.role,
        slotId: slot.slotId,
        playedCharacter: slot.playedCharacter || null,
        charData: charData ?? null,
      };
    });

  const teamASlots = getTeamSlots(match.teamA);
  const teamBSlots = getTeamSlots(match.teamB);
  const showTeamA = !filterTeam || filterTeam === 'teamA';
  const showTeamB = !filterTeam || filterTeam === 'teamB';
  const hasCharacters = gameCharacters.length > 0;
  const canSelectCharacter = hasCharacters && !!onSetPlayedCharacter && !readOnly;

  const handleSelectCharacter = (teamId: 'teamA' | 'teamB', slotId: string, character: PlayedCharacter | null) => {
    onSetPlayedCharacter?.(teamId, slotId, character);
    setCharacterPickerFor(null);
    setCharacterSearch('');
  };

  const renderPlayerRow = (
    player: any,
    role: string,
    slotId: string,
    playedCharacter: PlayedCharacter | null,
    charData: GameCharacter | null,
    teamId: 'teamA' | 'teamB',
  ) => {
    const pickerKey = `${teamId}-${slotId}`;
    const isPickerOpen = characterPickerFor === pickerKey;
    const charRoles: string[] = charData?.roles?.length
      ? charData.roles
      : charData?.primaryRole
        ? [charData.primaryRole]
        : [];
    const effectiveRoles = charRoles.length > 0 ? charRoles : [role];
    const applicable = getApplicableMetrics(effectiveRoles);
    const roleMismatch = role.toLowerCase() !== 'flex'
      && charRoles.length > 0
      && !charRoles.includes(role);

    // Characters valid for this slot's role (Flex shows all; unmapped chars always show)
    const slotCharacters = gameCharacters.filter(c => {
      const isFlexSlot = role.toLowerCase() === 'flex';
      const cRoles = c.roles?.length ? c.roles : c.primaryRole ? [c.primaryRole] : [];
      const matchesRole = isFlexSlot || cRoles.length === 0 ||
        cRoles.some(r => r.toLowerCase() === role.toLowerCase());
      if (!matchesRole) return false;
      if (!characterSearch.trim()) return true;
      return c.name.toLowerCase().includes(characterSearch.toLowerCase());
    });

    return (
      <div key={player.id} className="py-3 border-b border-slate-700/50 last:border-0">
        {/* Name / role row */}
        <div className="flex items-center gap-2 mb-2.5">
          {player.gameRank?.icon_url && (
            <img src={player.gameRank.icon_url} alt="" className="w-4 h-4 object-contain flex-shrink-0" />
          )}
          <span className="text-sm font-semibold text-white flex-1 min-w-0 truncate">{player.name}</span>
          <span className="text-[10px] text-slate-400 flex-shrink-0 bg-slate-700/70 px-1.5 py-0.5 rounded border border-slate-600/50">
            {role}
          </span>
          {winningTeam === teamId && (
            <svg className="w-4 h-4 text-yellow-400 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
              <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5z" />
              <path d="M19 19H5v-2h14v2z" />
            </svg>
          )}
        </div>

        {/* Character display / selection */}
        {hasCharacters && (
          <div className="mb-3">
            <p className="text-[9px] text-slate-500 uppercase tracking-wider font-semibold mb-1.5">Character played</p>
            {playedCharacter ? (
              <div className="bg-slate-700/60 border border-slate-600/60 rounded-lg p-2 flex items-center gap-2.5">
                <img
                  src={charData?.icon_main || playedCharacter.icon}
                  alt={playedCharacter.name}
                  className="w-10 h-10 rounded-lg border border-slate-500/50 object-cover flex-shrink-0 bg-slate-800"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{playedCharacter.name}</p>
                  {charRoles.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-0.5">
                      {charRoles.map(r => (
                        <span key={r} className={`text-[10px] font-medium px-1.5 py-px rounded border ${getRoleColor(r)}`}>
                          {r}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                {canSelectCharacter && (
                  <div className="flex flex-col gap-1 flex-shrink-0">
                    <button
                      onClick={() => { setCharacterPickerFor(isPickerOpen ? null : pickerKey); setCharacterSearch(''); }}
                      className="text-[10px] text-slate-300 hover:text-white bg-slate-600/70 hover:bg-slate-500/70 px-2 py-0.5 rounded transition-colors"
                    >
                      Change
                    </button>
                    <button
                      onClick={() => handleSelectCharacter(teamId, slotId, null)}
                      className="text-[10px] text-red-400 hover:text-red-200 bg-red-900/30 hover:bg-red-900/50 px-2 py-0.5 rounded transition-colors"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>
            ) : canSelectCharacter ? (
              <button
                onClick={() => { setCharacterPickerFor(isPickerOpen ? null : pickerKey); setCharacterSearch(''); }}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg border transition-colors text-left ${
                  isPickerOpen
                    ? 'bg-amber-900/30 border-amber-500/50 text-amber-200'
                    : 'bg-slate-700/40 border-dashed border-slate-600/50 text-slate-400 hover:text-amber-300 hover:border-amber-500/50 hover:bg-amber-900/20'
                }`}
              >
                <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
                <span className="text-xs font-medium">Select character played</span>
              </button>
            ) : (
              <div className="px-3 py-2 rounded-lg border border-dashed border-slate-600/40 text-slate-500 text-xs italic">
                No character selected
              </div>
            )}

            {/* Character picker dropdown */}
            {isPickerOpen && canSelectCharacter && (
              <div className="mt-1.5 bg-slate-800 border border-amber-500/40 rounded-lg p-2 shadow-xl">
                <input
                  type="text"
                  value={characterSearch}
                  onChange={(e) => setCharacterSearch(e.target.value)}
                  placeholder="Search characters..."
                  className="w-full bg-slate-900/80 border border-slate-700/60 rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500/60 mb-2"
                  autoFocus
                />
                <div className="grid grid-cols-5 gap-1 max-h-36 overflow-y-auto">
                  {slotCharacters.map(c => (
                    <button
                      key={c.id}
                      onClick={() => handleSelectCharacter(teamId, slotId, { id: c.id, name: c.name, icon: c.icon })}
                      className={`flex flex-col items-center gap-0.5 p-1.5 rounded-lg hover:bg-amber-500/15 hover:ring-1 hover:ring-amber-500/40 transition-colors group ${
                        playedCharacter?.id === c.id ? 'bg-amber-500/20 ring-1 ring-amber-500/50' : ''
                      }`}
                      title={c.primaryRole ? `${c.name} (${c.primaryRole})` : c.name}
                    >
                      <img src={c.icon} alt={c.name} className="w-8 h-8 rounded object-cover" />
                      <span className="text-[9px] text-slate-500 group-hover:text-slate-200 truncate w-full text-center leading-tight">{c.name}</span>
                    </button>
                  ))}
                  {slotCharacters.length === 0 && (
                    <span className="col-span-5 text-[10px] text-slate-500 text-center py-3">No matches</span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Role mismatch warning */}
        {roleMismatch && (
          <div className="flex items-start gap-2 mb-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30">
            <svg className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            <p className="text-[11px] text-amber-300 leading-snug">
              Playing as <strong>{playedCharacter?.name}</strong> - metrics shown cover all applicable roles.
            </p>
          </div>
        )}

        {/* Metrics */}
        {applicable.length > 0 && (
          <div className="space-y-1.5">
            {applicable.map(metric => {
              const current = getScore(player.id, metric.id);
              return (
                <div key={metric.id}>
                  <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                    <span className="text-[10px] text-slate-400 flex-shrink-0 truncate max-w-[80px]" title={metric.name}>
                      {metric.name}
                    </span>
                    {metric.roles.length > 0 && (
                      <span className="text-[9px] px-1 py-px rounded bg-purple-500/20 text-purple-300 font-medium border border-purple-500/30 flex-shrink-0">
                        {metric.roles.join(' / ')} specific
                      </span>
                    )}
                    {(metric.weight || 1) > 1 && (
                      <span className="text-[10px] px-1 py-px rounded bg-amber-500/20 text-amber-400 font-medium flex-shrink-0">
                        x{metric.weight}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-px flex-wrap">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
                      <button
                        key={n}
                        onClick={readOnly ? undefined : () => setScore(player.id, metric.id, n)}
                        disabled={readOnly}
                        className={`w-6 h-6 rounded text-[10px] font-medium transition-all ${
                          current === n
                            ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/30'
                            : `bg-slate-700/80 text-slate-400 ${readOnly ? 'cursor-default' : 'hover:bg-slate-600 hover:text-slate-200'}`
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderTeam = (
    slots: ReturnType<typeof getTeamSlots>,
    teamId: 'teamA' | 'teamB',
    label: string,
    dotColor: string,
  ) => (
    <div className="flex-1 min-w-0">
      {/* Team header */}
      <div className={`px-5 py-2 sticky top-0 bg-slate-900/90 z-10 flex items-center gap-2 border-b border-slate-700/40`}>
        <div className={`w-2 h-2 rounded-full ${dotColor}`} />
        <span className="text-[11px] font-bold text-slate-200 uppercase tracking-wider">{label}</span>
        {winningTeam === teamId && (
          <span className="text-[10px] px-2 py-0.5 rounded bg-yellow-500/20 text-yellow-400 font-medium border border-yellow-500/30 ml-auto">
            Winner
          </span>
        )}
      </div>
      <div className="px-5">
        {slots.map(({ player, role, slotId, playedCharacter, charData }) =>
          renderPlayerRow(player, role, slotId, playedCharacter, charData, teamId)
        )}
      </div>
    </div>
  );

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />

      {/* Modal panel */}
      <div className="relative z-10 w-full max-w-4xl max-h-[90vh] bg-slate-900/95 border border-slate-600/60 rounded-2xl shadow-2xl flex flex-col overflow-hidden backdrop-blur-md">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700/60 bg-gradient-to-r from-amber-900/30 to-slate-800/40 flex-shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold bg-gradient-to-r from-amber-300 to-purple-300 bg-clip-text text-transparent">
              {readOnly ? 'View Ratings' : 'Rate Players'}: {lobbyName} {matchName}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {readOnly
                ? 'Live view - updates as ratings are submitted.'
                : 'Rate each player on the metrics below. Scores save when you submit.'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-600/60 transition-colors flex-shrink-0 ml-4"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          <div className="flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-slate-700/50 h-full">
            {showTeamA && renderTeam(teamASlots, 'teamA', match.teamA?.name || 'Team A', 'bg-blue-500')}
            {showTeamB && renderTeam(teamBSlots, 'teamB', match.teamB?.name || 'Team B', 'bg-orange-500')}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-700/60 bg-slate-800/50 flex justify-end gap-3 flex-shrink-0">
          {readOnly ? (
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-slate-700 text-slate-300 hover:bg-slate-600 transition-colors"
            >
              Close
            </button>
          ) : (
            <>
              <button
                onClick={() => onSubmit(scores)}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-slate-700 text-slate-400 hover:bg-slate-600 transition-colors"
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
    </div>,
    document.body
  );
};
