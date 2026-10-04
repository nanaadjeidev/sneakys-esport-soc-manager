import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Match, MetricDefinition, MetricScores, PlayerNotes, PlayedCharacter } from '../types';

interface GameCharacter {
  id: number;
  name: string;
  icon: string;
  icon_main: string;
  type: string;
  roles: string[];
  primaryRole: string | null;
}

interface LiveRatingPanelProps {
  lobbyIndex: number;
  matchIndex: number;
  match: Match;
  lobbyName: string;
  metricsConfig: MetricDefinition[];
  metricScores: MetricScores;
  matchKey: string;
  playerNotes: PlayerNotes;
  onScoreChange: (matchKey: string, playerId: number, metricId: string, value: number) => void;
  onSaveNote: (playerId: number, note: string) => void;
  onClose: () => void;
  gameCharacters?: GameCharacter[];
  onSetPlayedCharacter?: (lobbyIndex: number, matchIndex: number, teamId: 'teamA' | 'teamB', slotId: string, character: PlayedCharacter | null) => void;
  /** When set, only show this team (non-lobby-mode single-team rate panel). */
  filterTeam?: 'teamA' | 'teamB';
}

// Colour a role badge based on the role name from GameCharacterRole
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

export const LiveRatingPanel: React.FC<LiveRatingPanelProps> = ({
  lobbyIndex,
  matchIndex,
  match,
  lobbyName,
  metricsConfig,
  metricScores,
  matchKey,
  playerNotes,
  onScoreChange,
  onSaveNote,
  onClose,
  gameCharacters = [],
  onSetPlayedCharacter,
  filterTeam,
}) => {
  const currentScores = metricScores[matchKey] || {};
  const [isExpanded, setIsExpanded] = useState(true);
  const [characterPickerFor, setCharacterPickerFor] = useState<string | null>(null);
  const [characterSearch, setCharacterSearch] = useState('');

  const hasMetrics = metricsConfig.length > 0;
  const hasCharacters = gameCharacters.length > 0 && !!onSetPlayedCharacter;

  const getTeamSlots = (team: typeof match.teamA) =>
    team.slots
      .filter(slot => slot.player !== null)
      .map(slot => ({
        player: slot.player!,
        role: slot.role,
        slotId: slot.slotId,
        playedCharacter: slot.playedCharacter || null,
      }));

  const teamASlots = useMemo(() => getTeamSlots(match.teamA), [match.teamA]);
  const teamBSlots = useMemo(() => getTeamSlots(match.teamB), [match.teamB]);


  const handleSelectCharacter = (teamId: 'teamA' | 'teamB', slotId: string, character: PlayedCharacter | null) => {
    onSetPlayedCharacter?.(lobbyIndex, matchIndex, teamId, slotId, character);
    setCharacterPickerFor(null);
    setCharacterSearch('');
  };

  const getCharFull = (playedCharacter: PlayedCharacter | null): GameCharacter | null => {
    if (!playedCharacter) return null;
    return gameCharacters.find(c => c.id === playedCharacter.id) ?? null;
  };

  // ─── Manage tab: per-player row ──────────────────────────────────────────────
  const renderManagePlayerRow = (
    player: any,
    role: string,
    slotId: string,
    playedCharacter: PlayedCharacter | null,
    teamId: 'teamA' | 'teamB',
  ) => {
    const pickerKey = `${teamId}-${slotId}`;
    const isPickerOpen = characterPickerFor === pickerKey;
    const charFull = getCharFull(playedCharacter);

    // Resolve the character's actual roles; fall back to the slot role if unknown
    const charRoles: string[] = charFull?.roles?.length
      ? charFull.roles
      : charFull?.primaryRole
        ? [charFull.primaryRole]
        : [];
    // Always include the slot role so metrics tagged to it show regardless of character mapping name
    const effectiveRoles = [...new Set([...charRoles, role])];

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

    // Metrics that apply to at least one of the character's effective roles.
    // Comparison is case-insensitive because DB role_name is lowercase while
    // metric.roles[] are stored as title-cased custom_role_config keys.
    const applicableMetrics = hasMetrics
      ? metricsConfig.filter(m =>
          m.roles.length === 0 ||
          effectiveRoles.some(r => m.roles.some((mr: string) => mr.toLowerCase() === r.toLowerCase()))
        )
      : [];

    return (
      <div key={player.id} className="py-3 border-b border-slate-700/50 last:border-0">
        {/* Name row */}
        <div className="flex items-center gap-2 mb-2.5">
          {player.gameRank?.icon_url && (
            <img src={player.gameRank.icon_url} alt="" className="w-4 h-4 object-contain flex-shrink-0" />
          )}
          <span className="text-sm font-semibold text-white flex-1 min-w-0 truncate">{player.name}</span>
          <span className="text-[10px] text-slate-400 flex-shrink-0 bg-slate-700/70 px-1.5 py-0.5 rounded border border-slate-600/50">
            {role}
          </span>
        </div>

        {/* ── Character selection ── */}
        {hasCharacters && (
          <div className="mb-3">
            <p className="text-[9px] text-slate-500 uppercase tracking-wider font-semibold mb-1.5">Character played</p>
            {playedCharacter ? (
              <div className="bg-slate-700/60 border border-slate-600/60 rounded-lg p-2 flex items-center gap-2.5">
                <img
                  src={charFull?.icon_main || playedCharacter.icon}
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
              </div>
            ) : (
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
            )}

            {isPickerOpen && (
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
                      className="flex flex-col items-center gap-0.5 p-1.5 rounded-lg hover:bg-amber-500/15 hover:ring-1 hover:ring-amber-500/40 transition-colors group"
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

        {/* ── Metrics ── */}
        {applicableMetrics.length > 0 && (
          <div className="space-y-1.5 mb-2.5">
            {applicableMetrics.map(metric => {
              const current = currentScores[player.id]?.[metric.id] ?? 5;
              return (
                <div key={metric.id}>
                  <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                    <span className="text-[10px] text-slate-400 flex-shrink-0 truncate max-w-[60px]" title={metric.name}>{metric.name}</span>
                    {metric.roles.length > 0 && (
                      <span className="text-[9px] px-1 py-px rounded bg-purple-500/20 text-purple-300 font-medium border border-purple-500/30 flex-shrink-0">
                        {metric.roles.join(' / ')} specific
                      </span>
                    )}
                  </div>
                  <div className="flex gap-px">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
                      <button
                        key={n}
                        onClick={() => onScoreChange(matchKey, player.id, metric.id, n)}
                        className={`w-5 h-5 rounded text-[10px] font-medium transition-all ${
                          current === n
                            ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/30'
                            : 'bg-slate-700/80 text-slate-400 hover:bg-slate-600 hover:text-slate-200'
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

        {/* Note */}
        <input
          type="text"
          value={playerNotes[player.id] || ''}
          onChange={(e) => onSaveNote(player.id, e.target.value)}
          placeholder="Quick note..."
          className="w-full bg-slate-700/50 border border-slate-600/50 rounded px-2 py-1 text-[11px] text-slate-300 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500/60 focus:border-purple-500/50"
        />
      </div>
    );
  };

  const teamLabel = filterTeam === 'teamA'
    ? (match.teamA?.name || 'Team A')
    : filterTeam === 'teamB'
      ? (match.teamB?.name || 'Team B')
      : null;

  // ─── Shared UI pieces ─────────────────────────────────────────────────────────
  const header = (
    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700/60 bg-gradient-to-r from-purple-900/50 to-slate-800/50 flex-shrink-0">
      <div className="min-w-0">
        <h3 className="text-sm font-bold bg-gradient-to-r from-amber-300 to-purple-300 bg-clip-text text-transparent">
          {teamLabel ? `Rate ${teamLabel}` : 'Match Manager'}
        </h3>
        <p className="text-[10px] text-slate-400 truncate mt-0.5">{lobbyName}: {match.name}</p>
      </div>
      <div className="flex items-center gap-1 flex-shrink-0 ml-2">
        {/* Expand / compress toggle - clearly different icons */}
        <button
          onClick={() => setIsExpanded(v => !v)}
          title={isExpanded ? 'Collapse to sidebar' : 'Pop out'}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-600/60 transition-colors"
        >
          {isExpanded ? (
            /* Arrow pointing inward = collapse */
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 9l-4-4m0 4V5h4M15 9l4-4m0 4V5h-4M9 15l-4 4m0-4v4h4M15 15l4 4m0-4v4h-4" />
            </svg>
          ) : (
            /* Arrows pointing outward = expand */
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4h4M4 4l5 5M20 8V4h-4m4 0l-5 5M4 16v4h4m-4 0l5-5M20 16v4h-4m4 0l-5-5" />
            </svg>
          )}
        </button>
        {/* Close */}
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-600/60 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  );

  const footer = (
    <div className="px-4 py-2 border-t border-slate-700/60 bg-slate-800/50 flex-shrink-0">
      <p className="text-[10px] text-slate-500 text-center">
        Character, ratings &amp; notes save automatically
      </p>
    </div>
  );

  // ─── Expanded popup ───────────────────────────────────────────────────────────
  if (isExpanded) {
    return createPortal(
      <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
        {/* Backdrop */}
        <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />

        {/* Popup panel */}
        <div data-demo="demo-rate-panel" className="relative z-10 w-full max-w-5xl max-h-[88vh] bg-slate-900/92 border border-slate-600/60 rounded-2xl shadow-2xl flex flex-col overflow-hidden backdrop-blur-md">
          {header}

          <div className="flex-1 overflow-y-auto">
            <div className="flex h-full divide-x divide-slate-700/50">
              {/* Team A */}
              {(!filterTeam || filterTeam === 'teamA') && (
                <div className="flex-1 overflow-y-auto">
                  <div className="px-5 py-2 sticky top-0 bg-slate-900/90 z-10 flex items-center gap-2 border-b border-slate-700/40">
                    <div className="w-2 h-2 rounded-full bg-blue-500" />
                    <span className="text-[11px] font-bold text-slate-200 uppercase tracking-wider">{match.teamA?.name || 'Team A'}</span>
                  </div>
                  <div className="px-5">
                    {teamASlots.map(({ player, role, slotId, playedCharacter }) =>
                      renderManagePlayerRow(player, role, slotId, playedCharacter, 'teamA')
                    )}
                  </div>
                </div>
              )}
              {/* Team B */}
              {(!filterTeam || filterTeam === 'teamB') && (
                <div className="flex-1 overflow-y-auto">
                  <div className="px-5 py-2 sticky top-0 bg-slate-900/90 z-10 flex items-center gap-2 border-b border-slate-700/40">
                    <div className="w-2 h-2 rounded-full bg-orange-500" />
                    <span className="text-[11px] font-bold text-slate-200 uppercase tracking-wider">{match.teamB?.name || 'Team B'}</span>
                  </div>
                  <div className="px-5">
                    {teamBSlots.map(({ player, role, slotId, playedCharacter }) =>
                      renderManagePlayerRow(player, role, slotId, playedCharacter, 'teamB')
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {footer}
        </div>
      </div>,
      document.body
    );
  }

  // ─── Sidebar ──────────────────────────────────────────────────────────────────
  return (
    <div data-demo="demo-rate-panel" className="fixed right-0 top-0 h-full w-[320px] bg-slate-900/92 backdrop-blur-md border-l border-slate-600/60 z-40 flex flex-col shadow-2xl">
      {header}

      <div className="flex-1 overflow-y-auto">
        {(!filterTeam || filterTeam === 'teamA') && (
          <div className="px-3 py-1">
            <div className="flex items-center gap-2 py-2 sticky top-0 bg-slate-900/95 z-10">
              <div className="w-2 h-2 rounded-full bg-blue-500" />
              <span className="text-[11px] font-bold text-slate-200 uppercase tracking-wider">{match.teamA?.name || 'Team A'}</span>
            </div>
            {teamASlots.map(({ player, role, slotId, playedCharacter }) =>
              renderManagePlayerRow(player, role, slotId, playedCharacter, 'teamA')
            )}
          </div>
        )}
        {!filterTeam && <div className="h-px bg-slate-700/50 mx-3 my-1" />}
        {(!filterTeam || filterTeam === 'teamB') && (
          <div className="px-3 py-1">
            <div className="flex items-center gap-2 py-2 sticky top-0 bg-slate-900/95 z-10">
              <div className="w-2 h-2 rounded-full bg-orange-500" />
              <span className="text-[11px] font-bold text-slate-200 uppercase tracking-wider">{match.teamB?.name || 'Team B'}</span>
            </div>
            {teamBSlots.map(({ player, role, slotId, playedCharacter }) =>
              renderManagePlayerRow(player, role, slotId, playedCharacter, 'teamB')
            )}
          </div>
        )}
      </div>

      {footer}
    </div>
  );
};
