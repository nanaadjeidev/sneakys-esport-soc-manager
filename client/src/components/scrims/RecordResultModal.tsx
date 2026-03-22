import { useState } from 'react';
import { recordMatchResult } from '../../services/scrimsService';

interface Match {
  match_id: number;
  challenger_team_id: number;
  challenged_team_id: number;
  challenger_name: string;
  challenged_name: string;
  game_name: string;
  match_type: 'scrim' | 'exhibition';
  best_of: number | null;
}

interface Props {
  match: Match;
  onClose: () => void;
  onRecorded: () => void;
}

export const RecordResultModal = ({ match, onClose, onRecorded }: Props) => {
  const [challengerScore, setChallengerScore] = useState<string>('');
  const [challengedScore, setChallengedScore] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const winsNeeded = match.best_of ? Math.ceil(match.best_of / 2) : null;

  const cScore = challengerScore === '' ? null : parseInt(challengerScore, 10);
  const dScore = challengedScore === '' ? null : parseInt(challengedScore, 10);
  const bothFilled = cScore !== null && dScore !== null && !isNaN(cScore) && !isNaN(dScore);

  // Derived result shown in real time
  let derivedWinnerId: number | null = null;
  let derivedLabel: string | null = null;
  if (bothFilled) {
    if (cScore > dScore) {
      derivedWinnerId = match.challenger_team_id;
      derivedLabel = `${match.challenger_name} wins`;
    } else if (dScore > cScore) {
      derivedWinnerId = match.challenged_team_id;
      derivedLabel = `${match.challenged_name} wins`;
    } else {
      derivedWinnerId = null;
      derivedLabel = 'Draw';
    }
  }

  const validate = (): string | null => {
    if (!bothFilled) return 'Enter a score for both teams';
    if (cScore! < 0 || dScore! < 0) return 'Scores cannot be negative';
    if (winsNeeded !== null) {
      const maxScore = Math.max(cScore!, dScore!);
      if (maxScore !== winsNeeded) {
        return `With Best of ${match.best_of}, one team must reach exactly ${winsNeeded} wins`;
      }
      if (cScore === dScore) {
        return `A draw is not possible in Best of ${match.best_of}`;
      }
    }
    return null;
  };

  const submit = async () => {
    const validationError = validate();
    if (validationError) { setError(validationError); return; }
    setSubmitting(true); setError('');
    try {
      await recordMatchResult(match.match_id, {
        winner_team_id: derivedWinnerId,
        score: `${cScore}-${dScore}`,
        notes: notes.trim() || null,
      });
      onRecorded();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls = 'w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-indigo-400 border bg-white/10 border-white/20 text-white placeholder-white/30 text-center text-xl font-bold';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="text-base font-bold text-white">Submit Result</h2>
          <button onClick={onClose} className="text-white/40 hover:text-white text-2xl leading-none">×</button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm font-medium text-center" style={{ color: 'var(--text-secondary)' }}>
            {match.game_name}
            {match.best_of && (
              <span className="ml-2 text-xs px-2 py-0.5 rounded-full"
                style={{ backgroundColor: 'rgba(99,102,241,0.15)', color: '#a5b4fc' }}>
                Best of {match.best_of} · First to {winsNeeded}
              </span>
            )}
          </p>

          {/* Score inputs */}
          <div className="flex items-center gap-3">
            <div className="flex-1 flex flex-col gap-1">
              <label className="text-xs font-medium text-center truncate" style={{ color: 'var(--text-muted)' }}>
                {match.challenger_name}
              </label>
              <input
                type="number"
                min={0}
                max={match.best_of ?? 999}
                className={inputCls}
                value={challengerScore}
                onChange={e => { setChallengerScore(e.target.value); setError(''); }}
                placeholder="0"
              />
            </div>
            <span className="text-white/30 font-bold text-lg shrink-0 pt-5">–</span>
            <div className="flex-1 flex flex-col gap-1">
              <label className="text-xs font-medium text-center truncate" style={{ color: 'var(--text-muted)' }}>
                {match.challenged_name}
              </label>
              <input
                type="number"
                min={0}
                max={match.best_of ?? 999}
                className={inputCls}
                value={challengedScore}
                onChange={e => { setChallengedScore(e.target.value); setError(''); }}
                placeholder="0"
              />
            </div>
          </div>

          {/* Live derived result */}
          {bothFilled && !error && (
            <div className="rounded-lg px-3 py-2 text-center text-sm font-semibold"
              style={{
                backgroundColor: derivedLabel === 'Draw' ? 'rgba(100,116,139,0.12)' : 'rgba(34,197,94,0.10)',
                color: derivedLabel === 'Draw' ? '#94a3b8' : '#4ade80',
                border: `1px solid ${derivedLabel === 'Draw' ? 'rgba(100,116,139,0.2)' : 'rgba(34,197,94,0.2)'}`,
              }}>
              {derivedLabel}
            </div>
          )}

          {/* Info banner */}
          <div className="rounded-lg px-3 py-2 text-xs"
            style={{ backgroundColor: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)', color: '#a5b4fc' }}>
            The other team will need to confirm this result.
            {match.match_type === 'exhibition' && ' Once confirmed, it will appear publicly on both teams\' profiles.'}
            {match.match_type === 'scrim' && ' Scrim results are only visible to captains.'}
          </div>

          <div>
            <label className="block text-xs font-medium text-white/50 mb-1">
              Notes <span className="text-white/25">(optional)</span>
            </label>
            <textarea
              className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-indigo-400 border bg-white/10 border-white/20 text-white placeholder-white/30 resize-none"
              rows={2}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Good match, GGs…"
            />
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>

        <div className="px-5 py-4 border-t border-white/10 flex gap-3">
          <button onClick={onClose} className="flex-1 py-2 rounded-lg border border-white/15 text-white/60 text-sm hover:bg-white/5">
            Cancel
          </button>
          <button onClick={submit} disabled={submitting || !bothFilled}
            className="flex-1 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>
            {submitting ? 'Submitting…' : 'Submit Result'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default RecordResultModal;
