import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useDialog } from '../contexts/DialogContext';
import {
  getMatchDashboard, submitGameResult, confirmGame, disputeGame,
  cancelMatch, requestMatchStart, confirmMatchStart, cancelMatchStart,
  MatchDashboardResponse, ScrimGame,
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
  // undefined = nothing selected yet, null = draw, number = team id
  const [winnerId, setWinnerId] = useState<number | null | undefined>(undefined);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const winsNeeded = bestOf ? Math.ceil(bestOf / 2) : null;

  const submit = async () => {
    if (winnerId === undefined) return;
    setSubmitting(true); setError('');
    try {
      await submitGameResult(matchId, {
        winner_team_id: winnerId,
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

  const teamBtn = (teamId: number, name: string) => {
    const selected = winnerId === teamId;
    return (
      <button
        key={teamId} type="button"
        onClick={() => setWinnerId(teamId)}
        className="py-5 px-3 rounded-xl border text-sm font-semibold transition-all min-h-[64px]"
        style={{
          borderColor: selected ? '#6366f1' : 'rgba(255,255,255,0.1)',
          backgroundColor: selected ? 'rgba(99,102,241,0.2)' : 'transparent',
          color: selected ? '#a5b4fc' : 'rgba(255,255,255,0.55)',
        }}>
        {name}
        {selected && <span className="block text-[10px] mt-1 opacity-70">won game {gameNumber}</span>}
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="text-base font-bold text-white">Game {gameNumber} Result</h2>
            {bestOf && winsNeeded && (
              <p className="text-xs text-white/40">
                {currentChallengerWins}–{currentChallengedWins} · First to {winsNeeded} wins
              </p>
            )}
          </div>
          <button onClick={onClose} className="text-white/40 hover:text-white text-2xl leading-none">×</button>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-xs text-center" style={{ color: 'rgba(255,255,255,0.35)' }}>Who won game {gameNumber}?</p>
          <div className="grid grid-cols-2 gap-3">
            {teamBtn(challengerTeamId, challengerName)}
            {teamBtn(challengedTeamId, challengedName)}
          </div>
          {!bestOf && (
            <button type="button"
              onClick={() => setWinnerId(null)}
              className="w-full py-2 rounded-xl border text-xs transition-all"
              style={{
                borderColor: winnerId === null ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.07)',
                color: winnerId === null ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.25)',
              }}>
              Draw
            </button>
          )}
          <div>
            <label className="block text-xs font-medium text-white/50 mb-1">
              Notes <span className="text-white/25">(optional)</span>
            </label>
            <textarea
              className="w-full px-3 py-2 rounded-lg text-sm bg-white/10 border border-white/20 text-white placeholder-white/30 resize-none focus:outline-none focus:border-indigo-400"
              rows={2} value={notes} onChange={e => setNotes(e.target.value)}
              style={{ fontSize: 16 }}
              placeholder="e.g. Very close, went to overtime…" />
          </div>
          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>
        <div className="px-5 pb-5 flex gap-3">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-lg border border-white/15 text-white/60 text-sm hover:bg-white/5">
            Cancel
          </button>
          <button onClick={submit} disabled={submitting || winnerId === undefined}
            className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>
            {submitting ? 'Submitting…' : 'Submit Result'}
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

// ─── Start Match Panel ────────────────────────────────────────────────────────

interface StartMatchPanelProps {
  matchId: number;
  myUserId: number | null;
  match: MatchDashboardResponse['match'];
  isChallengerCaptain: boolean;
  isChallengedCaptain: boolean;
  onUpdate: () => void;
}

const StartMatchPanel = ({
  matchId, myUserId, match, isChallengerCaptain, isChallengedCaptain, onUpdate,
}: StartMatchPanelProps) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const expiresAt = match.start_request_expires_at ? new Date(match.start_request_expires_at) : null;
  const hasActiveRequest = !!(match.start_requested_at && expiresAt && expiresAt > new Date());
  const iAmRequester = match.start_requested_by === myUserId;
  const isEitherCaptain = isChallengerCaptain || isChallengedCaptain;

  // Countdown timer
  useEffect(() => {
    if (!hasActiveRequest || !expiresAt) {
      setTimeLeft(null);
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    const tick = () => {
      const secs = Math.max(0, Math.round((expiresAt.getTime() - Date.now()) / 1000));
      setTimeLeft(secs);
      if (secs === 0) {
        if (timerRef.current) clearInterval(timerRef.current);
        onUpdate(); // refresh to clear stale request
      }
    };
    tick();
    timerRef.current = setInterval(tick, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [match.start_request_expires_at, match.start_requested_at]); // eslint-disable-line

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  const handleRequest = async () => {
    setLoading(true); setError('');
    try { await requestMatchStart(matchId); onUpdate(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed'); }
    finally { setLoading(false); }
  };

  const handleConfirm = async () => {
    setLoading(true); setError('');
    try { await confirmMatchStart(matchId); onUpdate(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed'); }
    finally { setLoading(false); }
  };

  const handleCancel = async () => {
    setLoading(true); setError('');
    try { await cancelMatchStart(matchId); onUpdate(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed'); }
    finally { setLoading(false); }
  };

  // Channels already created - show confirmation
  if (match.discord_category_id) {
    return (
      <div className="rounded-xl px-4 py-3 flex items-center gap-3"
        style={{ backgroundColor: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)' }}>
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="#4ade80" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
        <p className="text-sm font-medium" style={{ color: '#4ade80' }}>Discord voice channels are live</p>
      </div>
    );
  }

  // Active request pending
  if (hasActiveRequest) {
    return (
      <div className="rounded-xl p-4 space-y-3"
        style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              {iAmRequester ? 'Waiting for opponent to confirm start' : 'Opponent wants to start - confirm?'}
            </p>
            {timeLeft !== null && (
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Expires in {formatTime(timeLeft)}
              </p>
            )}
          </div>
          {!iAmRequester && isEitherCaptain && (
            <div className="flex gap-2 shrink-0">
              <button onClick={handleCancel} disabled={loading}
                className="px-3 py-1.5 rounded-lg text-xs border min-h-[36px] disabled:opacity-50"
                style={{ color: 'var(--text-muted)', borderColor: 'var(--border)' }}>
                Decline
              </button>
              <button onClick={handleConfirm} disabled={loading}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white min-h-[36px] disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg,#22c55e,#16a34a)' }}>
                {loading ? '…' : 'Confirm Start'}
              </button>
            </div>
          )}
          {iAmRequester && (
            <button onClick={handleCancel} disabled={loading}
              className="px-3 py-1.5 rounded-lg text-xs border min-h-[36px] disabled:opacity-50 shrink-0"
              style={{ color: 'var(--text-muted)', borderColor: 'var(--border)' }}>
              {loading ? '…' : 'Cancel Request'}
            </button>
          )}
        </div>
        {error && <p className="text-xs text-red-400">{error}</p>}
      </div>
    );
  }

  // No active request - show Request Start button
  if (!isEitherCaptain) return null;

  return (
    <div className="rounded-xl p-4 space-y-3"
      style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Ready to start?</p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Request the Discord voice channels. The opponent must confirm within 5 minutes.
          </p>
        </div>
        <button onClick={handleRequest} disabled={loading}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white min-h-[44px] shrink-0 disabled:opacity-50"
          style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>
          {loading ? '…' : 'Request Start'}
        </button>
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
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
                {!match.create_discord_channels
                  ? 'Disabled'
                  : match.discord_category_id
                    ? 'Channels live'
                    : 'Awaiting start'}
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
  const dialog = useDialog();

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
    if (!await dialog.confirm({ message: 'Cancel this match?', variant: 'danger' })) return;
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

        {/* Discord channel start-request panel (only for accepted matches with channels enabled) */}
        {match.status === 'accepted' && match.create_discord_channels && (
          <StartMatchPanel
            matchId={match.match_id}
            myUserId={myUserId}
            match={match}
            isChallengerCaptain={isCaptainOfChallenger}
            isChallengedCaptain={isCaptainOfChallenged}
            onUpdate={fetchMatch}
          />
        )}

        {/* Action buttons - only visible to captains of either team */}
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
            Per-game confirmation is on - each game result must be confirmed before the next can be submitted.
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
