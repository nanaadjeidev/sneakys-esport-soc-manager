import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  getMatchDashboard, submitGameResult, confirmGame, disputeGame,
  cancelMatch, MatchDashboardResponse, ScrimGame,
} from '../services/scrimsService';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const Spinner = () => (
  <div className="w-8 h-8 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin mx-auto" />
);

function winsNeededLabel(bestOf: number) {
  return `Best of ${bestOf} · First to ${Math.ceil(bestOf / 2)}`;
}

// ─── GameResultModal ──────────────────────────────────────────────────────────

interface GameResultModalProps {
  matchId: number;
  challengerTeamId: number;
  challengedTeamId: number;
  challengerName: string;
  challengedName: string;
  gameNumber: number;
  bestOf: number | null;
  currentChallengerWins: number;
  currentChallengedWins: number;
  onClose: () => void;
  onSubmitted: () => void;
}

const GameResultModal = ({
  matchId, challengerTeamId, challengedTeamId,
  challengerName, challengedName, gameNumber,
  bestOf, currentChallengerWins, currentChallengedWins,
  onClose, onSubmitted,
}: GameResultModalProps) => {
  const [challengerScore, setChallengerScore] = useState('');
  const [challengedScore, setChallengedScore] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const cScore = parseInt(challengerScore, 10);
  const dScore = parseInt(challengedScore, 10);
  const scoresValid = !isNaN(cScore) && !isNaN(dScore) && cScore >= 0 && dScore >= 0 && (cScore > 0 || dScore > 0);

  const getWinnerId = (): number | null => {
    if (!scoresValid) return null;
    if (cScore > dScore) return challengerTeamId;
    if (dScore > cScore) return challengedTeamId;
    return null; // draw
  };

  const getValidationError = (): string => {
    if (!scoresValid) return '';
    if (bestOf) {
      const winsNeeded = Math.ceil(bestOf / 2);
      const maxWinner = Math.max(cScore, dScore);
      const minLoser = Math.min(cScore, dScore);
      const projectedChallengerWins = currentChallengerWins + (cScore > dScore ? 1 : 0);
      const projectedChallengedWins = currentChallengedWins + (dScore > cScore ? 1 : 0);
      if (maxWinner > winsNeeded) {
        return `For a BO${bestOf}, the winning score cannot exceed ${winsNeeded}`;
      }
      if (maxWinner === minLoser && maxWinner > 0) {
        return 'Draw is not valid in a best-of series';
      }
      if (projectedChallengerWins > winsNeeded || projectedChallengedWins > winsNeeded) {
        return `Series already decided — a team would exceed the required ${winsNeeded} wins`;
      }
    }
    return '';
  };

  const validationError = getValidationError();
  const canSubmit = scoresValid && !validationError;

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true); setError('');
    try {
      await submitGameResult(matchId, {
        winner_team_id: getWinnerId(),
        notes: notes || null,
      });
      onSubmitted();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to submit');
    } finally {
      setSubmitting(false);
    }
  };

  const winnerId = scoresValid ? getWinnerId() : null;
  const winnerLabel = winnerId === challengerTeamId ? `${challengerName} wins` : winnerId === challengedTeamId ? `${challengedName} wins` : scoresValid ? 'Draw' : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="text-base font-bold text-white">Game {gameNumber} Result</h2>
            {bestOf && <p className="text-xs text-white/40">Best of {bestOf} · First to {Math.ceil(bestOf / 2)}</p>}
          </div>
          <button onClick={onClose} className="text-white/40 hover:text-white text-2xl leading-none">×</button>
        </div>
        <div className="p-5 space-y-4">
          {/* Score inputs */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div>
              <label className="block text-xs font-medium text-white/50 mb-1 truncate">{challengerName}</label>
              <input
                type="number" min="0" value={challengerScore}
                onChange={e => setChallengerScore(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-3 rounded-lg text-xl font-bold text-center bg-white/10 border border-white/20 text-white focus:outline-none focus:border-indigo-400"
                style={{ fontSize: '1.5rem' }}
              />
            </div>
            <span className="text-white/30 font-light text-lg">–</span>
            <div>
              <label className="block text-xs font-medium text-white/50 mb-1 truncate text-right">{challengedName}</label>
              <input
                type="number" min="0" value={challengedScore}
                onChange={e => setChallengedScore(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-3 rounded-lg text-xl font-bold text-center bg-white/10 border border-white/20 text-white focus:outline-none focus:border-indigo-400"
                style={{ fontSize: '1.5rem' }}
              />
            </div>
          </div>

          {/* Live winner label */}
          {winnerLabel && !validationError && (
            <p className="text-center text-sm font-semibold" style={{ color: '#4ade80' }}>{winnerLabel}</p>
          )}
          {validationError && (
            <p className="text-center text-xs text-red-400">{validationError}</p>
          )}

          <div>
            <label className="block text-xs font-medium text-white/50 mb-1">
              Notes <span className="text-white/25">(optional)</span>
            </label>
            <textarea
              className="w-full px-3 py-2 rounded-lg text-sm bg-white/10 border border-white/20 text-white placeholder-white/30 resize-none focus:outline-none focus:border-indigo-400"
              rows={2} value={notes} onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Game 2 was close..." />
          </div>
          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>
        <div className="px-5 pb-5 flex gap-3">
          <button onClick={onClose} className="flex-1 py-2 rounded-lg border border-white/15 text-white/60 text-sm hover:bg-white/5">
            Cancel
          </button>
          <button onClick={submit} disabled={submitting || !canSubmit}
            className="flex-1 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>
            {submitting ? 'Submitting…' : 'Submit'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── ScoreBar ─────────────────────────────────────────────────────────────────

interface ScoreBarProps {
  challengerWins: number;
  challengedWins: number;
  winsNeeded: number | null;
  bestOf: number | null;
  challengerName: string;
  challengedName: string;
}

const ScoreBar = ({ challengerWins, challengedWins, winsNeeded, bestOf, challengerName, challengedName }: ScoreBarProps) => (
  <div className="rounded-xl p-4 text-center" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
    <div className="flex items-center justify-center gap-6 mb-3">
      <div className="text-center">
        <p className="text-4xl font-bold" style={{ color: '#a5b4fc' }}>{challengerWins}</p>
        <p className="text-xs mt-1 max-w-[120px] truncate" style={{ color: 'var(--text-muted)' }}>{challengerName}</p>
      </div>
      <div className="text-2xl font-light" style={{ color: 'var(--text-muted)' }}>vs</div>
      <div className="text-center">
        <p className="text-4xl font-bold" style={{ color: '#f9a8d4' }}>{challengedWins}</p>
        <p className="text-xs mt-1 max-w-[120px] truncate" style={{ color: 'var(--text-muted)' }}>{challengedName}</p>
      </div>
    </div>
    {bestOf && winsNeeded && (
      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{winsNeededLabel(bestOf)}</p>
    )}
    {!bestOf && (
      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Open-ended scrim</p>
    )}
  </div>
);

// ─── GameHistory ──────────────────────────────────────────────────────────────

interface GameHistoryProps {
  games: ScrimGame[];
  challengerTeamId: number;
  challengedTeamId: number;
  challengerName: string;
  challengedName: string;
  myUserId: number | null;
  isChallengerCaptain: boolean;
  isChallengedCaptain: boolean;
  matchId: number;
  onUpdate: () => void;
}

const STATUS_STYLE = {
  confirmed: { bg: 'rgba(34,197,94,0.1)', color: '#4ade80', label: 'Confirmed' },
  pending:   { bg: 'rgba(234,179,8,0.1)', color: '#fbbf24', label: 'Pending' },
  disputed:  { bg: 'rgba(239,68,68,0.1)', color: '#f87171', label: 'Disputed' },
};

const GameHistory = ({
  games, challengerTeamId, challengedTeamId, challengerName, challengedName,
  myUserId, isChallengerCaptain, isChallengedCaptain, matchId, onUpdate,
}: GameHistoryProps) => {
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [error, setError] = useState('');

  const isEitherCaptain = isChallengerCaptain || isChallengedCaptain;

  const handleConfirm = async (game: ScrimGame) => {
    setActionLoading(game.game_id); setError('');
    try {
      await confirmGame(matchId, game.game_id);
      onUpdate();
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    finally { setActionLoading(null); }
  };

  const handleDispute = async (game: ScrimGame) => {
    setActionLoading(game.game_id); setError('');
    try {
      await disputeGame(matchId, game.game_id);
      onUpdate();
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    finally { setActionLoading(null); }
  };

  if (games.length === 0) {
    return (
      <div className="rounded-xl p-6 text-center" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No games recorded yet.</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl overflow-hidden" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
      <div className="px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
        <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Game History</h3>
      </div>
      <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
        {games.map(game => {
          const statusStyle = STATUS_STYLE[game.status] || STATUS_STYLE.pending;
          const winnerName = game.winner_team_id === challengerTeamId
            ? challengerName
            : game.winner_team_id === challengedTeamId
              ? challengedName
              : 'Draw';
          const canAct = isEitherCaptain && game.status === 'pending' && myUserId !== game.submitted_by;
          const isLoading = actionLoading === game.game_id;

          return (
            <div key={game.game_id} className="px-4 py-3 flex flex-wrap items-center gap-3 justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                  style={{ backgroundColor: 'rgba(99,102,241,0.15)', color: '#a5b4fc' }}>
                  {game.game_number}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>{winnerName}</p>
                  {game.notes && <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>{game.notes}</p>}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-full text-xs font-medium"
                  style={{ backgroundColor: statusStyle.bg, color: statusStyle.color }}>
                  {statusStyle.label}
                </span>
                {canAct && (
                  <div className="flex gap-1.5">
                    <button onClick={() => handleDispute(game)} disabled={isLoading}
                      className="px-2 py-1 rounded text-xs border disabled:opacity-50"
                      style={{ color: '#f87171', borderColor: 'rgba(239,68,68,0.3)' }}>
                      Dispute
                    </button>
                    <button onClick={() => handleConfirm(game)} disabled={isLoading}
                      className="px-2 py-1 rounded text-xs font-semibold text-white disabled:opacity-50"
                      style={{ background: 'linear-gradient(135deg,#22c55e,#16a34a)' }}>
                      {isLoading ? '…' : 'Confirm'}
                    </button>
                  </div>
                )}
                {game.status === 'pending' && isEitherCaptain && myUserId === game.submitted_by && (
                  <p className="text-xs italic" style={{ color: 'var(--text-muted)' }}>Awaiting confirmation</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {error && <p className="px-4 pb-3 text-xs text-red-400">{error}</p>}
    </div>
  );
};

// ─── Settings Panel ───────────────────────────────────────────────────────────

const SettingsPanel = ({ match }: { match: MatchDashboardResponse['match'] }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl overflow-hidden" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
      <button onClick={() => setOpen(o => !o)}
        className="w-full px-4 py-3 flex items-center justify-between text-left"
        style={{ color: 'var(--text-primary)' }}>
        <span className="text-sm font-semibold">Match Settings</span>
        <svg className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-2 border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="pt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg p-3 text-center" style={{ backgroundColor: 'var(--bg-tertiary)' }}>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Format</p>
              <p className="text-sm font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {match.best_of ? `Best of ${match.best_of}` : 'Open ended'}
              </p>
            </div>
            <div className="rounded-lg p-3 text-center" style={{ backgroundColor: 'var(--bg-tertiary)' }}>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Confirmation</p>
              <p className="text-sm font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {match.confirm_mode === 'per_game' ? 'After each game' : 'At the end'}
              </p>
            </div>
            <div className="rounded-lg p-3 text-center" style={{ backgroundColor: 'var(--bg-tertiary)' }}>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Discord</p>
              <p className="text-sm font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {match.create_discord_channels !== false ? 'Channels created' : 'Disabled'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── Page ─────────────────────────────────────────────────────────────────────

const ScrimDashboardPage = () => {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();

  const [data, setData] = useState<MatchDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showGameModal, setShowGameModal] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const fetchMatch = useCallback(async () => {
    if (!matchId) return;
    try {
      const d = await getMatchDashboard(Number(matchId));
      setData(d);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load match');
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    if (!isAuthenticated) { navigate('/scrims'); return; }
    fetchMatch();
    const interval = setInterval(fetchMatch, 10000);
    return () => clearInterval(interval);
  }, [isAuthenticated, fetchMatch, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg-primary)' }}>
        <Spinner />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background: 'var(--bg-primary)' }}>
        <p className="text-red-400">{error || 'Match not found'}</p>
        <button onClick={() => navigate('/scrims')} className="text-sm underline" style={{ color: 'var(--text-muted)' }}>
          Back to Scrims
        </button>
      </div>
    );
  }

  const { match, games, score, wins_needed } = data;

  const myUserId = user?.user_id ?? null;
  const isCaptainOfChallenger = myUserId !== null && myUserId === match.challenger_captain_id;
  const isCaptainOfChallenged = myUserId !== null && myUserId === match.challenged_captain_id;
  const isEitherCaptain = isCaptainOfChallenger || isCaptainOfChallenged;

  const canCancelMatch = isEitherCaptain && ['pending', 'accepted'].includes(match.status);
  const canRecordGame = isEitherCaptain && match.status === 'accepted';

  const matchTypeStyle = match.match_type === 'exhibition'
    ? { bg: 'rgba(234,179,8,0.12)', color: '#fbbf24', label: 'Exhibition' }
    : { bg: 'rgba(99,102,241,0.12)', color: '#a5b4fc', label: 'Scrim' };

  const statusStyle: Record<string, { bg: string; color: string; label: string }> = {
    pending:   { bg: 'rgba(234,179,8,0.12)', color: '#fbbf24', label: 'Pending' },
    accepted:  { bg: 'rgba(34,197,94,0.12)', color: '#4ade80', label: 'In Progress' },
    completed: { bg: 'rgba(99,102,241,0.12)', color: '#a5b4fc', label: 'Completed' },
    cancelled: { bg: 'rgba(100,116,139,0.12)', color: '#94a3b8', label: 'Cancelled' },
  };
  const ss = statusStyle[match.status] || statusStyle.accepted;

  const handleCancel = async () => {
    if (!window.confirm('Cancel this match?')) return;
    setCancelling(true);
    try {
      await cancelMatch(match.match_id);
      navigate('/scrims');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to cancel');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      {/* Header */}
      <div className="border-b" style={{ borderColor: 'var(--border)' }}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={() => navigate('/scrims')}
              className="flex items-center gap-1 text-sm hover:opacity-80 shrink-0"
              style={{ color: 'var(--text-muted)' }}>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Scrims
            </button>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  {match.challenger_name} vs {match.challenged_name}
                </h1>
                <span className="px-2 py-0.5 rounded-full text-xs font-medium"
                  style={{ backgroundColor: matchTypeStyle.bg, color: matchTypeStyle.color }}>
                  {matchTypeStyle.label}
                </span>
                <span className="px-2 py-0.5 rounded-full text-xs font-medium"
                  style={{ backgroundColor: ss.bg, color: ss.color }}>
                  {ss.label}
                </span>
              </div>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {match.game_name}
                {match.scheduled_at && ` · ${new Date(match.scheduled_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-4">
        {error && (
          <div className="px-4 py-3 rounded-lg text-sm" style={{ backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171' }}>
            {error}
          </div>
        )}

        {/* Live score */}
        <ScoreBar
          challengerWins={score.challenger_wins}
          challengedWins={score.challenged_wins}
          winsNeeded={wins_needed}
          bestOf={match.best_of}
          challengerName={match.challenger_name}
          challengedName={match.challenged_name}
        />

        {/* Completed match result banner */}
        {match.status === 'completed' && (
          <div className="rounded-xl px-4 py-3 text-center"
            style={{ backgroundColor: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.3)' }}>
            <p className="text-sm font-semibold" style={{ color: '#a5b4fc' }}>
              {match.winner_team_id === match.challenger_team_id
                ? `${match.challenger_name} wins!`
                : match.winner_team_id === match.challenged_team_id
                  ? `${match.challenged_name} wins!`
                  : 'Match drawn'}
              {match.score && ` · ${match.score}`}
            </p>
          </div>
        )}

        {/* Action buttons — only visible to captains of either team */}
        {(canRecordGame || canCancelMatch) && (
          <div className="flex flex-wrap gap-3">
            {canRecordGame && (
              <button onClick={() => setShowGameModal(true)}
                className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white min-h-[44px]"
                style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>
                Record Game Result
              </button>
            )}
            {canCancelMatch && (
              <button onClick={handleCancel} disabled={cancelling}
                className="px-4 py-2.5 rounded-lg text-sm font-medium border min-h-[44px] disabled:opacity-50"
                style={{ color: 'var(--text-muted)', borderColor: 'var(--border)' }}>
                {cancelling ? 'Cancelling…' : 'Cancel Match'}
              </button>
            )}
          </div>
        )}

        {/* Game history */}
        <GameHistory
          games={games}
          challengerTeamId={match.challenger_team_id}
          challengedTeamId={match.challenged_team_id}
          challengerName={match.challenger_name}
          challengedName={match.challenged_name}
          myUserId={myUserId}
          isChallengerCaptain={isCaptainOfChallenger}
          isChallengedCaptain={isCaptainOfChallenged}
          matchId={match.match_id}
          onUpdate={fetchMatch}
        />

        {/* Match settings (collapsible) */}
        <SettingsPanel match={match} />

        {/* per_game confirmation mode notice */}
        {match.confirm_mode === 'per_game' && match.status === 'accepted' && (
          <p className="text-xs text-center" style={{ color: 'var(--text-muted)' }}>
            Per-game confirmation is on — each game result must be confirmed before the next can be submitted.
          </p>
        )}
      </div>

      {/* Game result modal */}
      {showGameModal && (
        <GameResultModal
          matchId={match.match_id}
          challengerTeamId={match.challenger_team_id}
          challengedTeamId={match.challenged_team_id}
          challengerName={match.challenger_name}
          challengedName={match.challenged_name}
          gameNumber={games.length + 1}
          bestOf={match.best_of}
          currentChallengerWins={score.challenger_wins}
          currentChallengedWins={score.challenged_wins}
          onClose={() => setShowGameModal(false)}
          onSubmitted={fetchMatch}
        />
      )}
    </div>
  );
};

export default ScrimDashboardPage;
