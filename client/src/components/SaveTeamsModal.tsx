import React, { useState } from 'react';
import { useTheme } from '../contexts/ThemeContext';
import type { FinalTeam, EditableFinalTeam } from '../types';

interface TeamConfig {
  name: string;
  rating: string;
  playerIds: number[];
  playerNames: string[];
  isCasual: boolean;
  enabled: boolean;
  subs: number[];
  playerRoles: Record<number, string>;
}

interface SaveTeamsModalProps {
  isOpen: boolean;
  onClose: () => void;
  finalTeams: FinalTeam[] | EditableFinalTeam[];
  uniId: string;
  trialSessionId: string;
  onSaved: () => void;
}

const ratingLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

// Type guard for EditableFinalTeam
const isEditable = (t: FinalTeam | EditableFinalTeam): t is EditableFinalTeam =>
  'enabled' in t;

export const SaveTeamsModal: React.FC<SaveTeamsModalProps> = ({
  isOpen,
  onClose,
  finalTeams,
  uniId,
  trialSessionId,
  onSaved,
}) => {
  const { theme } = useTheme();

  const [mode, setMode] = useState<'replace' | 'add'>('replace');
  const [teamConfigs, setTeamConfigs] = useState<TeamConfig[]>(() =>
    finalTeams.map((team, idx) => ({
      name: team.name,
      rating: ratingLetters[idx] || '',
      playerIds: team.players.map(p => p.id),
      playerNames: team.players.map(p => p.name),
      isCasual: false,
      enabled: isEditable(team) ? team.enabled : true,
      subs: isEditable(team) ? team.subs : [],
      playerRoles: isEditable(team) ? team.playerRoles : {},
    }))
  );
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ createdTeams: any[]; warnings: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const updateTeamConfig = (idx: number, updates: Partial<TeamConfig>) => {
    setTeamConfigs(prev => prev.map((tc, i) => i === idx ? { ...tc, ...updates } : tc));
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/committee/${uniId}/trials/${trialSessionId}/save-teams`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            teams: teamConfigs.map(tc => ({
              name: tc.name,
              rating: tc.rating,
              isCasual: tc.isCasual,
              enabled: tc.enabled,
              players: tc.playerIds.map(id => ({
                signupId: id,
                isSub: tc.subs.includes(id),
                role: tc.playerRoles[id] || null,
              })),
            })),
            mode,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Failed to save teams');
        return;
      }

      setResult(data);
    } catch (err) {
      setError('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDone = () => {
    onSaved();
  };

  const enabledTeams = teamConfigs.filter(tc => tc.enabled);
  const disabledTeams = teamConfigs.filter(tc => !tc.enabled);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className={`relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl ${theme.surface} ${theme.border} border shadow-2xl`}>
        {/* Header */}
        <div className={`sticky top-0 z-10 px-6 py-4 border-b ${theme.border} ${theme.surface} rounded-t-2xl`}>
          <div className="flex items-center justify-between">
            <h2 className={`text-xl font-bold ${theme.textPrimary}`}>Save as Official Teams</h2>
            <button
              onClick={onClose}
              className={`p-2 rounded-lg ${theme.textMuted} hover:${theme.textPrimary} transition-colors`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="px-6 py-5 space-y-5">
          {result ? (
            // Success state
            <div className="space-y-4">
              <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-green-500/30 bg-green-500/10">
                <svg className="w-6 h-6 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span className={`text-sm font-medium text-green-300`}>
                  {result.createdTeams.length} team{result.createdTeams.length !== 1 ? 's' : ''} created successfully!
                </span>
              </div>

              {/* Created teams summary */}
              <div className="space-y-2">
                {result.createdTeams.map((team) => (
                  <div key={team.team_id} className={`flex items-center justify-between px-4 py-3 rounded-xl ${theme.surfaceActive}`}>
                    <div className="flex items-center gap-3">
                      <span className={`text-sm font-bold ${theme.textPrimary}`}>{team.team_name}</span>
                      {team.team_rating && (
                        <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-purple-500/20 text-purple-300">
                          {team.team_rating}
                        </span>
                      )}
                      {team.is_casual && (
                        <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-500/20 text-amber-300">
                          Casual
                        </span>
                      )}
                    </div>
                    <span className={`text-sm ${theme.textMuted}`}>{team.player_count} players</span>
                  </div>
                ))}
              </div>

              {/* Warnings */}
              {result.warnings.length > 0 && (
                <div className="px-4 py-3 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-1">
                  <div className="flex items-center gap-2 text-sm font-medium text-amber-300">
                    <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                    </svg>
                    <span>Skipped players:</span>
                  </div>
                  {result.warnings.map((w, i) => (
                    <p key={i} className="text-xs text-amber-200/80 pl-6">{w}</p>
                  ))}
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  onClick={handleDone}
                  className="px-5 py-2.5 rounded-xl font-medium text-sm text-white bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-400 hover:to-emerald-500 transition-all"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            // Config state
            <>
              {/* Mode selector */}
              <div>
                <label className={`block text-sm font-medium mb-2 ${theme.textSecondary}`}>Save mode</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => setMode('replace')}
                    className={`px-4 py-3 rounded-xl border text-left transition-all ${
                      mode === 'replace'
                        ? 'border-purple-500/50 bg-purple-500/10 ring-1 ring-purple-500/30'
                        : `${theme.border} ${theme.surfaceActive} hover:border-slate-500/50`
                    }`}
                  >
                    <div className={`text-sm font-semibold ${mode === 'replace' ? 'text-purple-300' : theme.textPrimary}`}>
                      Replace existing
                    </div>
                    <p className={`text-xs mt-1 ${theme.textMuted}`}>Deactivate current teams for this game</p>
                  </button>
                  <button
                    onClick={() => setMode('add')}
                    className={`px-4 py-3 rounded-xl border text-left transition-all ${
                      mode === 'add'
                        ? 'border-purple-500/50 bg-purple-500/10 ring-1 ring-purple-500/30'
                        : `${theme.border} ${theme.surfaceActive} hover:border-slate-500/50`
                    }`}
                  >
                    <div className={`text-sm font-semibold ${mode === 'add' ? 'text-purple-300' : theme.textPrimary}`}>
                      Add alongside
                    </div>
                    <p className={`text-xs mt-1 ${theme.textMuted}`}>Keep existing teams, add new ones</p>
                  </button>
                </div>
                {mode === 'replace' && (
                  <div className="flex items-center gap-2 mt-2 px-3 py-2 rounded-lg border border-amber-500/30 bg-amber-500/10">
                    <svg className="w-4 h-4 text-amber-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                    </svg>
                    <span className="text-xs text-amber-200">All existing teams for this game will be marked inactive</span>
                  </div>
                )}
              </div>

              {/* Team list */}
              <div className="space-y-3">
                <label className={`block text-sm font-medium ${theme.textSecondary}`}>
                  Teams to create ({enabledTeams.length} of {teamConfigs.length})
                </label>
                {teamConfigs.map((tc, idx) => {
                  const teamColors = [
                    { badge: 'bg-yellow-500/20 text-yellow-300', border: 'border-yellow-500/20' },
                    { badge: 'bg-slate-400/20 text-slate-300', border: 'border-slate-400/20' },
                    { badge: 'bg-orange-600/20 text-orange-300', border: 'border-orange-600/20' },
                  ];
                  const color = teamColors[idx] || { badge: 'bg-purple-500/20 text-purple-300', border: 'border-purple-500/20' };
                  const subCount = tc.subs.length;
                  const starterCount = tc.playerIds.length - subCount;

                  return (
                    <div key={idx} className={`rounded-xl border ${color.border} ${theme.surfaceActive} p-4 space-y-3 transition-opacity ${tc.enabled ? '' : 'opacity-50'}`}>
                      <div className="flex items-center gap-3">
                        {/* Rating badge */}
                        <span className={`px-2.5 py-1 rounded-lg text-sm font-bold ${color.badge}`}>
                          {tc.rating}
                        </span>

                        {/* Team name input */}
                        <input
                          type="text"
                          value={tc.name}
                          onChange={(e) => updateTeamConfig(idx, { name: e.target.value })}
                          className={`flex-1 px-3 py-1.5 rounded-lg border ${theme.border} ${theme.surface} ${theme.textPrimary} text-sm font-medium outline-none focus:ring-1 focus:ring-purple-500/50`}
                        />

                        {/* Casual toggle */}
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={tc.isCasual}
                            onChange={(e) => updateTeamConfig(idx, { isCasual: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className="relative w-9 h-5 bg-slate-600 peer-checked:bg-amber-500 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4" />
                          <span className={`text-xs font-medium ${tc.isCasual ? 'text-amber-300' : theme.textMuted}`}>Casual</span>
                        </label>
                      </div>

                      {/* Player list */}
                      <div className="flex flex-wrap gap-1.5">
                        {tc.playerNames.map((name, pIdx) => {
                          const playerId = tc.playerIds[pIdx];
                          const playerIsSub = tc.subs.includes(playerId);
                          return (
                            <span key={pIdx} className={`px-2 py-1 rounded-md text-xs ${theme.surface} ${playerIsSub ? 'text-amber-300' : theme.textSecondary}`}>
                              {name}{playerIsSub ? ' (sub)' : ''}
                            </span>
                          );
                        })}
                      </div>
                      <p className={`text-xs ${theme.textMuted}`}>
                        {starterCount} starter{starterCount !== 1 ? 's' : ''}{subCount > 0 ? `, ${subCount} sub${subCount !== 1 ? 's' : ''}` : ''}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Disabled teams info */}
              {disabledTeams.length > 0 && (
                <div className={`flex items-center gap-2 px-3 py-2 rounded-lg ${theme.surfaceActive}`}>
                  <svg className={`w-4 h-4 flex-shrink-0 ${theme.textMuted}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className={`text-xs ${theme.textMuted}`}>
                    {disabledTeams.length} team{disabledTeams.length !== 1 ? 's' : ''} excluded (disabled on the teams page)
                  </span>
                </div>
              )}

              {/* Error */}
              {error && (
                <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/10">
                  <svg className="w-4 h-4 text-red-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className="text-sm text-red-300">{error}</span>
                </div>
              )}

              {/* Footer */}
              <div className={`flex items-center justify-between pt-3 border-t ${theme.border}`}>
                <button
                  onClick={onClose}
                  className={`px-4 py-2 rounded-xl text-sm font-medium ${theme.textMuted} hover:${theme.textPrimary} ${theme.surfaceActive} transition-colors`}
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving || enabledTeams.some(tc => !tc.name.trim()) || enabledTeams.length === 0}
                  className="px-5 py-2.5 rounded-xl font-medium text-sm text-white bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-400 hover:to-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
                >
                  {saving ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Saving...
                    </>
                  ) : (
                    `Save ${enabledTeams.length} Team${enabledTeams.length !== 1 ? 's' : ''}`
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
