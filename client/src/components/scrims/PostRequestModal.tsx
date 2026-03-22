import { useState, useEffect } from 'react';
import { getScrimUniversities, getScrimTeams, postScrimRequest, postScrimInvite } from '../../services/scrimsService';

interface CaptainTeam {
  team_id: number;
  team_name: string;
  game_id: number;
  game_name: string;
  game_image_url?: string | null;
}

interface University {
  uni_id: number;
  uni_name: string;
  society_name: string | null;
  url_slug: string | null;
  logo_url: string | null;
}

interface Team {
  team_id: number;
  team_name: string;
  uni_id: number;
  uni_name: string;
  society_name: string | null;
}

interface Props {
  captainTeams: CaptainTeam[];
  onClose: () => void;
  onPosted: () => void;
  initialMode?: 'board' | 'invite';
}

type Mode = 'board' | 'invite';

export const PostRequestModal = ({ captainTeams, onClose, onPosted, initialMode = 'board' }: Props) => {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [matchType, setMatchType] = useState<'scrim' | 'exhibition'>('scrim');
  const [selectedTeam, setSelectedTeam] = useState<number | ''>(captainTeams[0]?.team_id ?? '');
  const [message, setMessage] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [notes, setNotes] = useState('');

  // Hierarchical invite picker state
  const [universities, setUniversities] = useState<University[]>([]);
  const [selectedUni, setSelectedUni] = useState<number | ''>('');
  const [uniTeams, setUniTeams] = useState<Team[]>([]);
  const [opponentTeamId, setOpponentTeamId] = useState<number | ''>('');
  const [loadingUnis, setLoadingUnis] = useState(false);
  const [loadingUniTeams, setLoadingUniTeams] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const currentTeam = captainTeams.find(t => t.team_id === Number(selectedTeam));

  // Fetch universities when entering invite mode or changing team
  useEffect(() => {
    if (mode !== 'invite' || !currentTeam) return;
    setLoadingUnis(true);
    setSelectedUni('');
    setUniTeams([]);
    setOpponentTeamId('');
    getScrimUniversities(currentTeam.game_id)
      .then(d => setUniversities((d?.universities as unknown as University[]) || []))
      .catch(() => setUniversities([]))
      .finally(() => setLoadingUnis(false));
  }, [mode, currentTeam?.game_id]);

  // Fetch teams when a university is selected
  useEffect(() => {
    if (mode !== 'invite' || !currentTeam || !selectedUni) { setUniTeams([]); return; }
    setLoadingUniTeams(true);
    setOpponentTeamId('');
    getScrimTeams(currentTeam.game_id, Number(selectedUni))
      .then(d => setUniTeams(((d?.teams as unknown as Team[]) || []).filter(t => t.team_id !== currentTeam.team_id)))
      .catch(() => setUniTeams([]))
      .finally(() => setLoadingUniTeams(false));
  }, [selectedUni, currentTeam?.game_id]);

  // Reset invite state on team change
  useEffect(() => {
    setSelectedUni('');
    setUniTeams([]);
    setOpponentTeamId('');
  }, [selectedTeam]);

  const submit = async () => {
    if (!selectedTeam) return;
    setSubmitting(true); setError('');
    try {
      if (mode === 'board') {
        await postScrimRequest({
          team_id: Number(selectedTeam),
          match_type: matchType,
          message: message || null,
          scheduled_at: scheduledAt || null,
        });
      } else {
        if (!opponentTeamId) { setError('Select an opponent team'); setSubmitting(false); return; }
        await postScrimInvite({
          my_team_id: Number(selectedTeam),
          opponent_team_id: Number(opponentTeamId),
          match_type: matchType,
          scheduled_at: scheduledAt || null,
          notes: notes || null,
        });
      }
      onPosted();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls = 'w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-indigo-400 border bg-white/10 border-white/20 text-white placeholder-white/30';
  const selectCls = 'w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-indigo-400 border border-white/20 text-white';
  const selectStyle = { backgroundColor: '#1e1b3a' };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-white/10 rounded-2xl w-full max-w-md shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 shrink-0">
          <h2 className="text-base font-bold text-white">Create Match Request</h2>
          <button onClick={onClose} className="text-white/40 hover:text-white text-2xl leading-none">×</button>
        </div>

        {/* Mode toggle */}
        <div className="flex border-b border-white/10 shrink-0">
          {(['board', 'invite'] as Mode[]).map(m => (
            <button key={m} onClick={() => setMode(m)}
              className="flex-1 py-3 text-sm font-medium transition-colors"
              style={{
                color: mode === m ? '#818cf8' : 'rgba(255,255,255,0.4)',
                borderBottom: mode === m ? '2px solid #818cf8' : '2px solid transparent',
              }}>
              {m === 'board' ? 'Post to Board' : 'Challenge a Team'}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">

          {/* Not a captain guard */}
          {captainTeams.length === 0 && (
            <div className="py-4 text-center">
              <p className="text-sm font-medium text-white/70 mb-1">No captain teams found</p>
              <p className="text-xs text-white/40">
                You must be assigned as a team captain to post a request. Contact your committee to update your role.
              </p>
            </div>
          )}

          {/* Your team */}
          {captainTeams.length > 0 && (
          <div>
            <label className="block text-xs font-medium text-white/50 mb-1">Your Team</label>
            <select className={selectCls} style={selectStyle}
              value={selectedTeam}
              onChange={e => setSelectedTeam(e.target.value === '' ? '' : Number(e.target.value))}>
              {captainTeams.map(t => (
                <option key={t.team_id} value={t.team_id} style={selectStyle}>
                  {t.team_name} ({t.game_name})
                </option>
              ))}
            </select>
          </div>
          )}

          {/* Match type */}
          {captainTeams.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-white/50 mb-2">Match Type</label>
              <div className="grid grid-cols-2 gap-2">
                {(['scrim', 'exhibition'] as const).map(t => (
                  <button key={t} type="button" onClick={() => setMatchType(t)}
                    className="py-2 rounded-lg border text-sm font-medium transition-all"
                    style={{
                      borderColor: matchType === t ? '#6366f1' : 'rgba(255,255,255,0.1)',
                      backgroundColor: matchType === t ? 'rgba(99,102,241,0.15)' : 'transparent',
                      color: matchType === t ? '#a5b4fc' : 'rgba(255,255,255,0.5)',
                    }}>
                    {t === 'scrim' ? 'Scrim (Private)' : 'Exhibition (Public)'}
                  </button>
                ))}
              </div>
              {matchType === 'exhibition' && (
                <p className="text-[11px] mt-1.5" style={{ color: 'rgba(234,179,8,0.7)' }}>
                  Exhibition results appear publicly on both teams' profiles once confirmed.
                </p>
              )}
            </div>
          )}

          {/* ── Invite mode: hierarchical university → team picker ── */}
          {captainTeams.length > 0 && mode === 'invite' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-white/50 mb-1">
                  Step 1: Select University
                </label>
                {loadingUnis ? (
                  <p className="text-xs text-white/30">Loading universities…</p>
                ) : (
                  <select className={selectCls} style={selectStyle}
                    value={selectedUni}
                    onChange={e => setSelectedUni(e.target.value === '' ? '' : Number(e.target.value))}>
                    <option value="" style={selectStyle}>Choose a university…</option>
                    {universities.map(u => (
                      <option key={u.uni_id} value={u.uni_id} style={selectStyle}>
                        {u.society_name || u.uni_name}
                      </option>
                    ))}
                  </select>
                )}
                {!loadingUnis && universities.length === 0 && currentTeam && (
                  <p className="text-xs text-white/30 mt-1">No other universities with {currentTeam.game_name} teams found.</p>
                )}
              </div>

              {selectedUni !== '' && (
                <div>
                  <label className="block text-xs font-medium text-white/50 mb-1">
                    Step 2: Select Team
                  </label>
                  {loadingUniTeams ? (
                    <p className="text-xs text-white/30">Loading teams…</p>
                  ) : uniTeams.length === 0 ? (
                    <p className="text-xs text-white/30">No eligible teams at this university.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {uniTeams.map(t => (
                        <button key={t.team_id} type="button"
                          onClick={() => setOpponentTeamId(t.team_id)}
                          className="w-full text-left px-3 py-2 rounded-lg border text-sm transition-all"
                          style={{
                            borderColor: opponentTeamId === t.team_id ? '#6366f1' : 'rgba(255,255,255,0.1)',
                            backgroundColor: opponentTeamId === t.team_id ? 'rgba(99,102,241,0.15)' : 'transparent',
                            color: opponentTeamId === t.team_id ? '#a5b4fc' : 'rgba(255,255,255,0.6)',
                          }}>
                          {t.team_name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Preferred date/time */}
          {captainTeams.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-white/50 mb-1">
                Preferred Date/Time <span className="text-white/25">(optional)</span>
              </label>
              <input type="datetime-local" className={inputCls}
                value={scheduledAt}
                onChange={e => setScheduledAt(e.target.value)}
                style={{ colorScheme: 'dark' }}
              />
            </div>
          )}

          {/* Message / Notes */}
          {captainTeams.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-white/50 mb-1">
                {mode === 'board' ? 'Message' : 'Notes for opponent'}
                <span className="text-white/25 ml-1">(optional)</span>
              </label>
              <textarea
                className={`${inputCls} resize-none`} rows={3}
                value={mode === 'board' ? message : notes}
                onChange={e => mode === 'board' ? setMessage(e.target.value) : setNotes(e.target.value)}
                placeholder={mode === 'board'
                  ? 'e.g. Looking for a BO3, any rank welcome…'
                  : 'e.g. Would love to play Friday evening…'}
              />
            </div>
          )}

          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>

        <div className="px-5 py-4 border-t border-white/10 shrink-0 flex gap-3">
          <button onClick={onClose}
            className="flex-1 py-2 rounded-lg border border-white/15 text-white/60 text-sm hover:bg-white/5">
            Cancel
          </button>
          <button onClick={submit} disabled={submitting || !selectedTeam || captainTeams.length === 0}
            className="flex-1 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>
            {submitting ? 'Submitting…' : mode === 'board' ? 'Post to Board' : 'Send Invite'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PostRequestModal;
