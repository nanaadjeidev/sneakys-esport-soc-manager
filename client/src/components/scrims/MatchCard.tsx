import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { TeamHoverCard } from '../shared/TeamHoverCard';
import { respondToMatch, cancelMatch, confirmMatchResult, disputeMatchResult } from '../../services/scrimsService';

interface Match {
  match_id: number;
  match_type: 'scrim' | 'exhibition';
  scheduled_at: string | null;
  status: string;
  notes: string | null;
  challenger_team_id: number;
  challenged_team_id: number;
  challenger_name: string;
  challenged_name: string;
  challenger_uni: string | null;
  challenged_uni: string | null;
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  winner_team_id: number | null;
  score: string | null;
  result_notes: string | null;
  result_status: string | null;        // 'pending' | 'confirmed' | null
  result_recorded_by: number | null;   // user_id who submitted result
  best_of: number | null;
  confirm_mode: 'per_game' | 'at_end' | null;
  create_discord_channels: boolean | null;
}

interface CaptainTeam {
  team_id: number;
  team_name: string;
  game_id: number;
}

interface Props {
  match: Match;
  captainTeams: CaptainTeam[];
  onUpdate: () => void;
  onRecordResult: (match: Match) => void;
}

const STATUS_STYLE: Record<string, { bg: string; color: string; label: string }> = {
  pending:   { bg: 'rgba(234,179,8,0.12)',  color: '#fbbf24', label: 'Pending Invite' },
  accepted:  { bg: 'rgba(34,197,94,0.12)',  color: '#4ade80', label: 'Upcoming' },
  completed: { bg: 'rgba(99,102,241,0.12)', color: '#a5b4fc', label: 'Completed' },
  cancelled: { bg: 'rgba(100,116,139,0.12)',color: '#94a3b8', label: 'Cancelled' },
};

const MATCH_TYPE_STYLE = {
  scrim:      { bg: 'rgba(99,102,241,0.12)', color: '#a5b4fc', label: 'Scrim' },
  exhibition: { bg: 'rgba(234,179,8,0.12)', color: '#fbbf24', label: 'Exhibition' },
};

export const MatchCard = ({ match, captainTeams, onUpdate, onRecordResult }: Props) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const statusStyle = STATUS_STYLE[match.status] || STATUS_STYLE.accepted;
  const typeStyle = MATCH_TYPE_STYLE[match.match_type];

  const isChallengerCaptain = captainTeams.some(t => t.team_id === match.challenger_team_id);
  const isChallengedCaptain = captainTeams.some(t => t.team_id === match.challenged_team_id);
  const isEitherCaptain = isChallengerCaptain || isChallengedCaptain;

  // For result confirmation: the submitter can't confirm their own result
  const iSubmittedResult = user && match.result_recorded_by === user.user_id;
  const canConfirmResult =
    match.result_status === 'pending' && isEitherCaptain && !iSubmittedResult;
  const showPendingResult =
    match.result_status === 'pending' && isEitherCaptain;

  const respond = async (response: 'accepted' | 'declined') => {
    setLoading(true); setError('');
    try {
      await respondToMatch(match.match_id, response === 'accepted' ? 'accept' : 'decline');
      onUpdate();
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    finally { setLoading(false); }
  };

  const cancel = async () => {
    setLoading(true); setError('');
    try {
      await cancelMatch(match.match_id);
      onUpdate();
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    finally { setLoading(false); }
  };

  const confirmResult = async () => {
    setLoading(true); setError('');
    try {
      await confirmMatchResult(match.match_id);
      onUpdate();
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    finally { setLoading(false); }
  };

  const disputeResult = async () => {
    setLoading(true); setError('');
    try {
      await disputeMatchResult(match.match_id, '');
      onUpdate();
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    finally { setLoading(false); }
  };

  const formattedDate = match.scheduled_at
    ? new Date(match.scheduled_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : null;

  const winnerName = match.winner_team_id === match.challenger_team_id
    ? match.challenger_name
    : match.winner_team_id === match.challenged_team_id
      ? match.challenged_name
      : 'Draw';

  return (
    <div className="rounded-xl p-4 flex flex-col gap-3"
      style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>

      {/* Header */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          {match.game_image_url ? (
            <img src={match.game_image_url} alt={match.game_name} className="w-7 h-7 rounded object-contain" />
          ) : (
            <div className="w-7 h-7 rounded flex items-center justify-center text-xs font-bold"
              style={{ backgroundColor: 'rgba(99,102,241,0.2)', color: '#818cf8' }}>
              {match.game_name[0]}
            </div>
          )}
          <span className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>{match.game_name}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-full text-xs font-medium"
            style={{ backgroundColor: typeStyle.bg, color: typeStyle.color }}>
            {typeStyle.label}
          </span>
          <span className="px-2 py-0.5 rounded-full text-xs font-medium"
            style={{ backgroundColor: statusStyle.bg, color: statusStyle.color }}>
            {statusStyle.label}
          </span>
        </div>
      </div>

      {/* Teams */}
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
            <TeamHoverCard teamId={match.challenger_team_id}>{match.challenger_name}</TeamHoverCard>
          </p>
          {match.challenger_uni && <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>{match.challenger_uni}</p>}
        </div>
        <span className="text-xs font-bold shrink-0" style={{ color: 'var(--text-muted)' }}>vs</span>
        <div className="flex-1 min-w-0 text-right">
          <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
            <TeamHoverCard teamId={match.challenged_team_id}>{match.challenged_name}</TeamHoverCard>
          </p>
          {match.challenged_uni && <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>{match.challenged_uni}</p>}
        </div>
      </div>

      {formattedDate && (
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Scheduled: {formattedDate}</p>
      )}

      {/* Pending result — waiting for other team to confirm */}
      {showPendingResult && (
        <div className="rounded-lg px-3 py-2.5 space-y-2"
          style={{ backgroundColor: 'rgba(234,179,8,0.08)', border: '1px solid rgba(234,179,8,0.2)' }}>
          <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: '#fbbf24' }}>
            Result Submitted, Awaiting Confirmation
          </p>
          <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
            {winnerName}{match.score ? ` · ${match.score}` : ''}
          </p>
          {match.result_notes && (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{match.result_notes}</p>
          )}
          {iSubmittedResult && (
            <p className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
              You submitted this result. Waiting for the other team to confirm.
            </p>
          )}
          {canConfirmResult && (
            <div className="flex gap-2 pt-1">
              <button onClick={disputeResult} disabled={loading}
                className="flex-1 py-1.5 rounded-lg text-xs font-medium border disabled:opacity-50"
                style={{ color: '#f87171', borderColor: 'rgba(239,68,68,0.3)' }}>
                Dispute
              </button>
              <button onClick={confirmResult} disabled={loading}
                className="flex-1 py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>
                {loading ? 'Confirming…' : 'Confirm Result'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Confirmed result */}
      {match.status === 'completed' && match.result_status === 'confirmed' && (
        <div className="rounded-lg px-3 py-2" style={{ backgroundColor: 'var(--bg-tertiary)' }}>
          <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            Result: {winnerName}{match.score ? ` · ${match.score}` : ''}
            {match.match_type === 'exhibition' && (
              <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded font-medium"
                style={{ backgroundColor: 'rgba(234,179,8,0.15)', color: '#fbbf24' }}>
                Public
              </span>
            )}
          </p>
          {match.result_notes && (
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>{match.result_notes}</p>
          )}
        </div>
      )}

      {/* Settings summary for pending invites (challenged captain sees these before accepting) */}
      {match.status === 'pending' && isChallengedCaptain && (match.best_of || match.confirm_mode || match.create_discord_channels !== null) && (
        <div className="rounded-lg px-3 py-2 space-y-1"
          style={{ backgroundColor: 'rgba(99,102,241,0.07)', border: '1px solid rgba(99,102,241,0.2)' }}>
          <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: '#818cf8' }}>Match Settings</p>
          <div className="flex flex-wrap gap-x-4 gap-y-0.5">
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Format: <span style={{ color: 'var(--text-primary)' }}>{match.best_of ? `Best of ${match.best_of} · First to ${Math.ceil(match.best_of / 2)}` : 'Open ended'}</span>
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Confirmation: <span style={{ color: 'var(--text-primary)' }}>{match.confirm_mode === 'per_game' ? 'After each game' : 'At the end'}</span>
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Discord VCs: <span style={{ color: 'var(--text-primary)' }}>{match.create_discord_channels !== false ? 'Yes' : 'No'}</span>
            </p>
          </div>
        </div>
      )}

      {error && <p className="text-xs text-red-400">{error}</p>}

      {/* Action buttons */}
      <div className="flex gap-2 flex-wrap">
        {/* Direct invite: challenged captain can accept/decline */}
        {match.status === 'pending' && isChallengedCaptain && (
          <>
            <button onClick={() => respond('accepted')} disabled={loading}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg,#22c55e,#16a34a)' }}>
              Accept Invite
            </button>
            <button onClick={() => respond('declined')} disabled={loading}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border disabled:opacity-50"
              style={{ color: '#f87171', borderColor: 'rgba(239,68,68,0.3)' }}>
              Decline
            </button>
          </>
        )}

        {/* Cancel for pending/accepted matches */}
        {['pending', 'accepted'].includes(match.status) && isEitherCaptain && (
          <button onClick={cancel} disabled={loading}
            className="px-3 py-1.5 rounded-lg text-xs font-medium border disabled:opacity-50"
            style={{ color: 'var(--text-muted)', borderColor: 'var(--border)' }}>
            Cancel
          </button>
        )}

        {/* Record result — only when accepted and no pending result */}
        {match.status === 'accepted' && isEitherCaptain && !match.result_status && (
          <button onClick={() => onRecordResult(match)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
            style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>
            Record Result
          </button>
        )}

        {/* Dashboard link for active/completed matches */}
        {['accepted', 'completed'].includes(match.status) && (
          <Link to={`/scrims/match/${match.match_id}`}
            className="px-3 py-1.5 rounded-lg text-xs font-medium border"
            style={{ color: '#a5b4fc', borderColor: 'rgba(99,102,241,0.3)' }}>
            Open Dashboard
          </Link>
        )}
      </div>
    </div>
  );
};

export default MatchCard;
