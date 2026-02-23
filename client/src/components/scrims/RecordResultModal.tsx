import { useState } from 'react';

interface Match {
  match_id: number;
  challenger_team_id: number;
  challenged_team_id: number;
  challenger_name: string;
  challenged_name: string;
  game_name: string;
  match_type: 'scrim' | 'exhibition';
}

interface Props {
  match: Match;
  onClose: () => void;
  onRecorded: () => void;
}

export const RecordResultModal = ({ match, onClose, onRecorded }: Props) => {
  const [winner, setWinner] = useState<'challenger' | 'challenged' | 'draw'>('challenger');
  const [score, setScore] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setSubmitting(true); setError('');
    const winner_team_id =
      winner === 'challenger' ? match.challenger_team_id
      : winner === 'challenged' ? match.challenged_team_id
      : null;
    try {
      const res = await fetch(`/api/scrims/match/${match.match_id}/result`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ winner_team_id, score: score || null, notes: notes || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      onRecorded();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls = 'w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-indigo-400 border bg-white/10 border-white/20 text-white placeholder-white/30';

  const options = [
    { value: 'challenger', label: match.challenger_name },
    { value: 'challenged', label: match.challenged_name },
    { value: 'draw',       label: 'Draw' },
  ] as const;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="text-base font-bold text-white">Submit Result</h2>
          <button onClick={onClose} className="text-white/40 hover:text-white text-2xl leading-none">×</button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm font-medium text-center" style={{ color: 'var(--text-secondary)' }}>
            {match.challenger_name} vs {match.challenged_name}
            <span className="block text-xs text-white/30 mt-0.5">{match.game_name}</span>
          </p>

          {/* Info banner */}
          <div className="rounded-lg px-3 py-2 text-xs"
            style={{ backgroundColor: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)', color: '#a5b4fc' }}>
            The other team will need to confirm this result.
            {match.match_type === 'exhibition' && ' Once confirmed, it will appear publicly on both teams\' profiles.'}
            {match.match_type === 'scrim' && ' Scrim results are only visible to captains.'}
          </div>

          <div>
            <label className="block text-xs font-medium text-white/50 mb-2">Who won?</label>
            <div className="flex flex-col gap-2">
              {options.map(opt => (
                <button key={opt.value} type="button" onClick={() => setWinner(opt.value)}
                  className="py-2.5 px-3 rounded-lg border text-sm text-left font-medium transition-all"
                  style={{
                    borderColor: winner === opt.value ? '#6366f1' : 'rgba(255,255,255,0.1)',
                    backgroundColor: winner === opt.value ? 'rgba(99,102,241,0.15)' : 'transparent',
                    color: winner === opt.value ? '#a5b4fc' : 'rgba(255,255,255,0.5)',
                  }}>
                  {opt.value === 'draw' ? '🤝 ' : winner === opt.value ? '✓ ' : ''}{opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-white/50 mb-1">
              Score <span className="text-white/25">(optional)</span>
            </label>
            <input className={inputCls} value={score} onChange={e => setScore(e.target.value)}
              placeholder='e.g. 2-1 or 16-12' maxLength={50} />
          </div>

          <div>
            <label className="block text-xs font-medium text-white/50 mb-1">
              Notes <span className="text-white/25">(optional)</span>
            </label>
            <textarea className={`${inputCls} resize-none`} rows={2} value={notes}
              onChange={e => setNotes(e.target.value)} placeholder='Good match, GGs…' />
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>

        <div className="px-5 py-4 border-t border-white/10 flex gap-3">
          <button onClick={onClose} className="flex-1 py-2 rounded-lg border border-white/15 text-white/60 text-sm hover:bg-white/5">
            Cancel
          </button>
          <button onClick={submit} disabled={submitting}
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
