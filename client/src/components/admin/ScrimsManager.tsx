import { useState, useEffect, useCallback } from 'react';
import homeTheme from '../../config/homeTheme';
import { adminGetMatches, adminOverrideMatch } from '../../services/scrimsService';

interface AdminMatch {
  match_id: number;
  match_type: 'scrim' | 'exhibition';
  status: string;
  scheduled_at: string | null;
  created_at: string;
  best_of: number | null;
  confirm_mode: string | null;
  challenger_name: string;
  challenged_name: string;
  challenger_uni: string | null;
  challenged_uni: string | null;
  game_name: string;
  winner_team_id: number | null;
  score: string | null;
  result_status: string | null;
}

interface OverrideModalProps {
  match: AdminMatch;
  onClose: () => void;
  onDone: () => void;
}

const OverrideModal = ({ match, onClose, onDone }: OverrideModalProps) => {
  // Pre-populate scores from existing match.score ("X-Y")
  const existingScores = match.score?.split('-') ?? [];
  const [challengerScore, setChallengerScore] = useState(existingScores[0] ?? '');
  const [challengedScore, setChallengedScore] = useState(existingScores[1] ?? '');
  const [winnerId, setWinnerId] = useState<'challenger' | 'challenged' | 'draw' | ''>('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // We need team IDs for the override - fetch from match detail on open.
  const [challengerTeamId, setChallengerTeamId] = useState<number | null>(null);
  const [challengedTeamId, setChallengedTeamId] = useState<number | null>(null);

  useEffect(() => {
    fetch(`/api/scrims/match/${match.match_id}`, { credentials: 'include' })
      .then(r => r.json())
      .then(d => {
        setChallengerTeamId(d.match?.challenger_team_id ?? null);
        setChallengedTeamId(d.match?.challenged_team_id ?? null);
      })
      .catch(() => {});
  }, [match.match_id]);

  const resolvedWinnerId =
    winnerId === 'challenger' ? challengerTeamId
    : winnerId === 'challenged' ? challengedTeamId
    : null;

  const cScore = challengerScore === '' ? null : parseInt(challengerScore, 10);
  const dScore = challengedScore === '' ? null : parseInt(challengedScore, 10);
  const bothFilled = cScore !== null && dScore !== null && !isNaN(cScore) && !isNaN(dScore);

  // Auto-suggest winner when scores change, but admin can still override
  useEffect(() => {
    if (!bothFilled) return;
    if (cScore! > dScore!) setWinnerId('challenger');
    else if (dScore! > cScore!) setWinnerId('challenged');
    else setWinnerId('draw');
  }, [challengerScore, challengedScore]);

  const scoreString = bothFilled ? `${cScore}-${dScore}` : null;

  const handleSubmit = async () => {
    if (!winnerId) { setError('Select a winner or draw'); return; }
    setSubmitting(true); setError('');
    try {
      await adminOverrideMatch(match.match_id, {
        winner_team_id: resolvedWinnerId,
        score: scoreString,
        notes: notes || null,
      });
      onDone();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to override');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls = 'w-full px-3 py-2 rounded-lg text-sm border focus:outline-none';
  const inputStyle = { backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary };
  const scoreInputCls = 'w-full px-3 py-2 rounded-lg text-sm border focus:outline-none text-center text-xl font-bold';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="rounded-2xl w-full max-w-md shadow-2xl" style={{ backgroundColor: homeTheme.background.secondary, border: `1px solid ${homeTheme.accents.primary}33` }}>
        <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
          <h2 className="text-base font-bold" style={{ color: homeTheme.text.primary }}>Override Match Result</h2>
          <button onClick={onClose} className="text-2xl leading-none" style={{ color: homeTheme.text.muted }}>×</button>
        </div>
        <div className="p-5 space-y-4">
          <div className="rounded-lg px-3 py-2" style={{ backgroundColor: homeTheme.background.primary }}>
            <p className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
              {match.challenger_name} vs {match.challenged_name}
            </p>
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>{match.game_name}{match.best_of ? ` · Best of ${match.best_of}` : ''}</p>
          </div>

          {/* Per-team score inputs */}
          <div>
            <label className="block text-xs font-medium mb-2" style={{ color: homeTheme.text.muted }}>Score</label>
            <div className="flex items-center gap-3">
              <div className="flex-1 flex flex-col gap-1">
                <span className="text-xs text-center truncate" style={{ color: homeTheme.text.muted }}>{match.challenger_name}</span>
                <input type="number" min={0} className={scoreInputCls} style={inputStyle}
                  value={challengerScore} onChange={e => setChallengerScore(e.target.value)} placeholder="0" />
              </div>
              <span className="shrink-0 font-bold pt-5" style={{ color: homeTheme.text.muted }}>-</span>
              <div className="flex-1 flex flex-col gap-1">
                <span className="text-xs text-center truncate" style={{ color: homeTheme.text.muted }}>{match.challenged_name}</span>
                <input type="number" min={0} className={scoreInputCls} style={inputStyle}
                  value={challengedScore} onChange={e => setChallengedScore(e.target.value)} placeholder="0" />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium" style={{ color: homeTheme.text.muted }}>Result (auto-suggested from score, override if needed)</label>
            {[
              { val: 'challenger' as const, label: `${match.challenger_name} wins` },
              { val: 'challenged' as const, label: `${match.challenged_name} wins` },
              { val: 'draw' as const, label: 'Draw' },
            ].map(opt => (
              <button key={opt.val} type="button" onClick={() => setWinnerId(opt.val)}
                className="w-full py-2.5 px-4 rounded-lg border text-sm font-medium transition-all text-left"
                style={{
                  borderColor: winnerId === opt.val ? homeTheme.accents.primary : `${homeTheme.accents.primary}33`,
                  backgroundColor: winnerId === opt.val ? `${homeTheme.accents.primary}22` : 'transparent',
                  color: winnerId === opt.val ? homeTheme.accents.primary : homeTheme.text.secondary,
                }}>
                {opt.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>
              Admin notes <span style={{ color: homeTheme.text.muted }}>(optional)</span>
            </label>
            <textarea className={`${inputCls} resize-none`} style={inputStyle} rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Reason for override..." />
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>
        <div className="px-5 pb-5 flex gap-3">
          <button onClick={onClose} className="flex-1 py-2 rounded-lg border text-sm"
            style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.muted }}>
            Cancel
          </button>
          <button onClick={handleSubmit} disabled={submitting || !winnerId}
            className="flex-1 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}>
            {submitting ? 'Overriding…' : 'Override Result'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Main Manager ─────────────────────────────────────────────────────────────

const STATUS_LABELS: Record<string, { color: string; label: string }> = {
  pending:   { color: '#fbbf24', label: 'Pending' },
  accepted:  { color: '#4ade80', label: 'In Progress' },
  completed: { color: '#a5b4fc', label: 'Completed' },
  cancelled: { color: '#94a3b8', label: 'Cancelled' },
};

interface Dispute {
  dispute_id: number;
  match_id: number;
  reason: string | null;
  status: 'open' | 'resolved';
  resolved_at: string | null;
  resolution_note: string | null;
  created_at: string;
  disputed_by_username: string;
  disputed_by_name: string;
  resolved_by_name: string | null;
  challenger_name: string;
  challenged_name: string;
  game_name: string;
}

const ScrimsManager = () => {
  const [tab, setTab] = useState<'matches' | 'disputes'>('matches');
  const [matches, setMatches] = useState<AdminMatch[]>([]);
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterType, setFilterType] = useState<string>('');
  const [overrideMatch, setOverrideMatch] = useState<AdminMatch | null>(null);
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const [resolveNote, setResolveNote] = useState('');
  const [resolveError, setResolveError] = useState('');

  const fetchMatches = useCallback(async () => {
    try {
      const data = await adminGetMatches();
      setMatches((data.matches as AdminMatch[]) || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load matches');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchDisputes = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/scrims/disputes', { credentials: 'include' });
      const data = await res.json();
      setDisputes(data.disputes || []);
    } catch { /* non-critical */ }
  }, []);

  useEffect(() => { fetchMatches(); fetchDisputes(); }, [fetchMatches, fetchDisputes]);

  const resolveDispute = async (disputeId: number) => {
    setResolveError('');
    try {
      const res = await fetch(`/api/admin/scrims/disputes/${disputeId}/resolve`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resolution_note: resolveNote }),
      });
      if (!res.ok) { const d = await res.json(); throw new Error(d.error); }
      setResolvingId(null);
      setResolveNote('');
      fetchDisputes();
    } catch (e) {
      setResolveError(e instanceof Error ? e.message : 'Failed');
    }
  };

  const filtered = matches.filter(m => {
    if (filterStatus && m.status !== filterStatus) return false;
    if (filterType && m.match_type !== filterType) return false;
    return true;
  });

  const selectStyle = {
    backgroundColor: homeTheme.background.primary,
    borderColor: `${homeTheme.accents.primary}33`,
    color: homeTheme.text.secondary,
  };

  const openDisputes = disputes.filter(d => d.status === 'open').length;

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>Scrims &amp; Matches</h2>
        <p className="text-sm mt-1" style={{ color: homeTheme.text.muted }}>
          View all matches, override results, and manage disputes.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
        {([['matches', 'Matches'], ['disputes', `Disputes${openDisputes > 0 ? ` (${openDisputes})` : ''}`]] as const).map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)}
            className="px-4 py-2 text-sm font-medium transition-colors relative"
            style={{ color: tab === key ? homeTheme.accents.primary : homeTheme.text.muted }}>
            {label}
            {tab === key && <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-t" style={{ backgroundColor: homeTheme.accents.primary }} />}
          </button>
        ))}
      </div>

      {tab === 'disputes' && (
        <div className="space-y-3">
          {disputes.length === 0 ? (
            <div className="py-12 text-center rounded-xl" style={{ backgroundColor: homeTheme.background.secondary, border: `1px solid ${homeTheme.accents.primary}22` }}>
              <p className="text-sm" style={{ color: homeTheme.text.muted }}>No disputes on record.</p>
            </div>
          ) : disputes.map(d => (
            <div key={d.dispute_id} className="rounded-xl p-4 space-y-2"
              style={{ backgroundColor: homeTheme.background.secondary, border: `1px solid ${d.status === 'open' ? 'rgba(239,68,68,0.3)' : `${homeTheme.accents.primary}22`}` }}>
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <p className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>
                    {d.challenger_name} vs {d.challenged_name}
                    <span className="ml-2 text-xs font-normal" style={{ color: homeTheme.text.muted }}>#{d.match_id} · {d.game_name}</span>
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                    Disputed by <span style={{ color: homeTheme.text.secondary }}>{d.disputed_by_name}</span>
                    {' · '}{new Date(d.created_at).toLocaleString()}
                  </p>
                </div>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full shrink-0"
                  style={{ backgroundColor: d.status === 'open' ? 'rgba(239,68,68,0.12)' : 'rgba(34,197,94,0.12)', color: d.status === 'open' ? '#f87171' : '#4ade80' }}>
                  {d.status === 'open' ? 'Open' : 'Resolved'}
                </span>
              </div>
              {d.reason && <p className="text-sm italic" style={{ color: homeTheme.text.secondary }}>"{d.reason}"</p>}
              {d.status === 'resolved' && d.resolved_by_name && (
                <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                  Resolved by {d.resolved_by_name}{d.resolution_note ? `: ${d.resolution_note}` : ''}
                </p>
              )}
              {d.status === 'open' && (
                resolvingId === d.dispute_id ? (
                  <div className="flex gap-2 pt-1">
                    <input
                      className="flex-1 px-3 py-1.5 rounded-lg text-xs border focus:outline-none"
                      style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary }}
                      placeholder="Resolution note (optional)"
                      value={resolveNote}
                      onChange={e => setResolveNote(e.target.value)}
                    />
                    <button onClick={() => resolveDispute(d.dispute_id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
                      style={{ background: `linear-gradient(135deg,${homeTheme.accents.primary},${homeTheme.accents.secondary})` }}>
                      Confirm
                    </button>
                    <button onClick={() => { setResolvingId(null); setResolveNote(''); }}
                      className="px-3 py-1.5 rounded-lg text-xs border"
                      style={{ color: homeTheme.text.muted, borderColor: `${homeTheme.accents.primary}33` }}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button onClick={() => { setResolvingId(d.dispute_id); setResolveError(''); }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border"
                    style={{ color: '#4ade80', borderColor: 'rgba(34,197,94,0.3)' }}>
                    Mark Resolved
                  </button>
                )
              )}
              {resolveError && resolvingId === d.dispute_id && <p className="text-xs text-red-400">{resolveError}</p>}
            </div>
          ))}
        </div>
      )}

      {tab === 'matches' && error && (

        <div className="mb-4 px-4 py-3 rounded-lg text-sm text-red-400" style={{ backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)' }}>
          {error}
        </div>
      )}

      {tab === 'matches' && <div className="flex flex-wrap gap-3 mb-4">
        <select className="px-3 py-2 rounded-lg text-sm border focus:outline-none"
          style={selectStyle} value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="accepted">In Progress</option>
          <option value="completed">Completed</option>
          <option value="pending">Pending</option>
        </select>
        <select className="px-3 py-2 rounded-lg text-sm border focus:outline-none"
          style={selectStyle} value={filterType} onChange={e => setFilterType(e.target.value)}>
          <option value="">All types</option>
          <option value="scrim">Scrims</option>
          <option value="exhibition">Exhibition</option>
        </select>
      </div>}

      {tab === 'matches' && (loading ? (
        <div className="py-12 flex justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center rounded-xl" style={{ backgroundColor: homeTheme.background.secondary, border: `1px solid ${homeTheme.accents.primary}22` }}>
          <p className="text-sm" style={{ color: homeTheme.text.muted }}>No matches found.</p>
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${homeTheme.accents.primary}22` }}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr style={{ backgroundColor: homeTheme.background.secondary, borderBottom: `1px solid ${homeTheme.accents.primary}22` }}>
                  {['#', 'Type', 'Match', 'Game', 'Status', 'Result', 'Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide"
                      style={{ color: homeTheme.text.muted }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((m, i) => {
                  const sl = STATUS_LABELS[m.status] || STATUS_LABELS.accepted;
                  const typeColor = m.match_type === 'exhibition' ? '#fbbf24' : '#a5b4fc';
                  return (
                    <tr key={m.match_id}
                      style={{
                        backgroundColor: i % 2 === 0 ? homeTheme.background.secondary : homeTheme.background.primary,
                        borderBottom: `1px solid ${homeTheme.accents.primary}11`,
                      }}>
                      <td className="px-4 py-3 text-xs" style={{ color: homeTheme.text.muted }}>{m.match_id}</td>
                      <td className="px-4 py-3">
                        <span className="text-xs font-medium capitalize" style={{ color: typeColor }}>
                          {m.match_type}
                          {m.best_of && <span className="ml-1 opacity-70">BO{m.best_of}</span>}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium" style={{ color: homeTheme.text.primary }}>
                          {m.challenger_name} vs {m.challenged_name}
                        </p>
                        <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                          {m.challenger_uni} vs {m.challenged_uni}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs" style={{ color: homeTheme.text.secondary }}>{m.game_name}</td>
                      <td className="px-4 py-3">
                        <span className="text-xs font-medium" style={{ color: sl.color }}>{sl.label}</span>
                      </td>
                      <td className="px-4 py-3 text-xs" style={{ color: homeTheme.text.muted }}>
                        {m.result_status === 'confirmed' && m.score
                          ? m.score
                          : m.result_status === 'confirmed'
                            ? 'Confirmed'
                            : m.result_status === 'pending'
                              ? 'Pending'
                              : '-'}
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => setOverrideMatch(m)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium border transition-all"
                          style={{
                            borderColor: `${homeTheme.accents.primary}44`,
                            color: homeTheme.accents.primary,
                          }}
                          onMouseEnter={e => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; }}
                          onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; }}>
                          Override
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {overrideMatch && (
        <OverrideModal
          match={overrideMatch}
          onClose={() => setOverrideMatch(null)}
          onDone={fetchMatches}
        />
      )}
    </div>
  );
};

export default ScrimsManager;
