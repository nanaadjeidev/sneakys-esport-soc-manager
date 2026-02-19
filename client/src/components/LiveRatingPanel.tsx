import React, { useMemo, useState } from 'react';
import type { Match, MetricDefinition, MetricScores, PlayerNotes, PlayedCharacter } from '../types';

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
  gameCharacters?: Array<{ id: number; name: string; icon: string; icon_main: string; type: string }>;
  onSetPlayedCharacter?: (lobbyIndex: number, matchIndex: number, teamId: 'teamA' | 'teamB', slotId: string, character: PlayedCharacter | null) => void;
}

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
}) => {
  const currentScores = metricScores[matchKey] || {};
  const [characterPickerFor, setCharacterPickerFor] = useState<string | null>(null);
  const [characterSearch, setCharacterSearch] = useState('');
  const hasMetrics = metricsConfig.length > 0;
  const hasCharacters = gameCharacters.length > 0 && onSetPlayedCharacter;

  const getApplicableMetrics = (playerRole: string): MetricDefinition[] => {
    return metricsConfig.filter(
      m => m.roles.length === 0 || m.roles.includes(playerRole)
    );
  };

  const getTeamSlots = (team: typeof match.teamA) => {
    return team.slots
      .filter(slot => slot.player !== null)
      .map(slot => ({
        player: slot.player!,
        role: slot.role,
        slotId: slot.slotId,
        playedCharacter: slot.playedCharacter || null,
      }));
  };

  const teamASlots = useMemo(() => getTeamSlots(match.teamA), [match.teamA]);
  const teamBSlots = useMemo(() => getTeamSlots(match.teamB), [match.teamB]);

  const getScore = (playerId: number, metricId: string): number => {
    return currentScores[playerId]?.[metricId] ?? 5;
  };

  const handleScore = (playerId: number, metricId: string, value: number) => {
    onScoreChange(matchKey, playerId, metricId, value);
  };

  const filteredCharacters = useMemo(() => {
    if (!characterSearch.trim()) return gameCharacters;
    const q = characterSearch.toLowerCase();
    return gameCharacters.filter(c => c.name.toLowerCase().includes(q));
  }, [gameCharacters, characterSearch]);

  const handleSelectCharacter = (teamId: 'teamA' | 'teamB', slotId: string, character: PlayedCharacter | null) => {
    onSetPlayedCharacter?.(lobbyIndex, matchIndex, teamId, slotId, character);
    setCharacterPickerFor(null);
    setCharacterSearch('');
  };

  const renderPlayerRow = (
    player: any,
    role: string,
    slotId: string,
    playedCharacter: PlayedCharacter | null,
    teamColor: string,
    teamId: 'teamA' | 'teamB',
  ) => {
    const applicable = hasMetrics ? getApplicableMetrics(role) : [];
    const pickerKey = `${teamId}-${slotId}`;
    const isPickerOpen = characterPickerFor === pickerKey;

    return (
      <div key={player.id} className="py-2 border-b border-slate-700/50 last:border-0">
        {/* Player name + character */}
        <div className="flex items-center gap-2 mb-1.5">
          {player.gameRank?.icon_url && (
            <img src={player.gameRank.icon_url} alt="" className="w-4 h-4 object-contain" />
          )}
          <span className={`text-xs font-medium ${teamColor} flex-1 min-w-0 truncate`}>{player.name}</span>
          <span className="text-[10px] text-slate-500">({role})</span>
        </div>

        {/* Character picker row */}
        {hasCharacters && (
          <div className="mb-1.5">
            {playedCharacter ? (
              <div className="flex items-center gap-1.5">
                <img
                  src={playedCharacter.icon}
                  alt={playedCharacter.name}
                  className="w-5 h-5 rounded border border-amber-500/40 bg-slate-900/50"
                />
                <span className="text-[10px] text-amber-300/80 flex-1 truncate">{playedCharacter.name}</span>
                <button
                  onClick={() => setCharacterPickerFor(isPickerOpen ? null : pickerKey)}
                  className="text-[10px] text-slate-500 hover:text-slate-300 px-1"
                >
                  Change
                </button>
                <button
                  onClick={() => handleSelectCharacter(teamId, slotId, null)}
                  className="text-[10px] text-red-400/60 hover:text-red-400 px-1"
                >
                  Clear
                </button>
              </div>
            ) : (
              <button
                onClick={() => setCharacterPickerFor(isPickerOpen ? null : pickerKey)}
                className="text-[10px] text-slate-500 hover:text-amber-300 transition-colors flex items-center gap-1"
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Set character
              </button>
            )}

            {/* Inline character grid */}
            {isPickerOpen && (
              <div className="mt-1.5 bg-slate-800/80 border border-slate-700/50 rounded-lg p-2">
                <input
                  type="text"
                  value={characterSearch}
                  onChange={(e) => setCharacterSearch(e.target.value)}
                  placeholder="Search..."
                  className="w-full bg-slate-900/60 border border-slate-700/50 rounded px-2 py-1 text-[11px] text-slate-300 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-amber-500/50 mb-1.5"
                  autoFocus
                />
                <div className="grid grid-cols-6 gap-1 max-h-28 overflow-y-auto">
                  {filteredCharacters.map(c => (
                    <button
                      key={c.id}
                      onClick={() => handleSelectCharacter(teamId, slotId, { id: c.id, name: c.name, icon: c.icon })}
                      className="flex flex-col items-center p-1 rounded hover:bg-slate-700/60 transition-colors group"
                      title={c.name}
                    >
                      <img src={c.icon} alt={c.name} className="w-6 h-6 rounded" />
                    </button>
                  ))}
                  {filteredCharacters.length === 0 && (
                    <span className="col-span-6 text-[10px] text-slate-600 text-center py-2">No matches</span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Metric scores */}
        {applicable.map(metric => (
          <div key={metric.id} className="flex items-center gap-2 mb-1">
            <span className="text-[10px] text-slate-500 w-16 flex-shrink-0 truncate" title={metric.name}>
              {metric.name}
            </span>
            <div className="flex gap-px">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => {
                const current = getScore(player.id, metric.id);
                return (
                  <button
                    key={n}
                    onClick={() => handleScore(player.id, metric.id, n)}
                    className={`w-5 h-5 rounded text-[10px] font-medium transition-all ${
                      current === n
                        ? 'bg-amber-500 text-white'
                        : 'bg-slate-700/60 text-slate-500 hover:bg-slate-600 hover:text-slate-300'
                    }`}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Quick note */}
        <div className="mt-1">
          <input
            type="text"
            value={playerNotes[player.id] || ''}
            onChange={(e) => onSaveNote(player.id, e.target.value)}
            placeholder="Quick note..."
            className="w-full bg-slate-800/60 border border-slate-700/50 rounded px-2 py-0.5 text-[11px] text-slate-400 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-purple-500/50 focus:border-purple-500/50"
          />
        </div>
      </div>
    );
  };

  const renderTeam = (
    slots: ReturnType<typeof getTeamSlots>,
    teamColor: string,
    dotColor: string,
    label: string,
    teamId: 'teamA' | 'teamB',
  ) => (
    <div className="px-3 py-2">
      <div className="flex items-center gap-1.5 mb-1">
        <div className={`w-2 h-2 rounded-full ${dotColor}`} />
        <span className={`text-[10px] font-semibold ${teamColor} uppercase tracking-wide`}>{label}</span>
      </div>
      {slots.map(({ player, role, slotId, playedCharacter }) =>
        renderPlayerRow(player, role, slotId, playedCharacter, teamColor, teamId)
      )}
    </div>
  );

  return (
    <div className="fixed right-0 top-0 h-full w-80 bg-slate-900/95 backdrop-blur-md border-l border-slate-700/50 z-40 flex flex-col shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-slate-700/50 bg-gradient-to-r from-purple-900/30 to-cyan-900/30">
        <div className="min-w-0">
          <h3 className="text-xs font-semibold bg-gradient-to-r from-purple-300 to-cyan-300 bg-clip-text text-transparent truncate">Match Manager</h3>
          <p className="text-[10px] text-slate-500 truncate">{lobbyName} — {match.name}</p>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 transition-colors flex-shrink-0"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto">
        {renderTeam(teamASlots, 'text-blue-400', 'bg-blue-500', 'Team A', 'teamA')}
        <div className="h-px bg-slate-700/50 mx-3" />
        {renderTeam(teamBSlots, 'text-orange-400', 'bg-orange-500', 'Team B', 'teamB')}
      </div>

      {/* Footer */}
      <div className="px-3 py-2 border-t border-slate-700/50 bg-slate-800/30">
        <p className="text-[10px] text-slate-600 text-center">
          {hasMetrics ? 'Scores & notes save automatically' : 'Notes save automatically'}
        </p>
      </div>
    </div>
  );
};
