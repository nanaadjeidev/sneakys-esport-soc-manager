import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { TeamHoverCard } from '../shared/TeamHoverCard';

interface ScrimRequest {
  request_id: number;
  team_id: number;
  uni_id: number;
  game_id: number;
  match_type: 'scrim' | 'exhibition';
  message: string | null;
  scheduled_at: string | null;
  status: string;
  created_at: string;
  team_name: string;
  captain_id: number;
  uni_name: string;
  society_name: string | null;
  uni_slug: string | null;
  game_name: string;
  game_image_url: string | null;
  created_by_username: string;
  created_by_name: string;
  application_count?: number;
}

interface CaptainTeam {
  team_id: number;
  team_name: string;
  game_id: number;
  game_name: string;
}

interface Props {
  request: ScrimRequest;
  captainTeams: CaptainTeam[];
  appliedRequestIds: number[]; // request_ids this user already applied to
  onApplied: () => void;
  onCancelled: () => void;
}

const MATCH_TYPE_STYLE = {
  scrim:      { bg: 'rgba(99,102,241,0.15)', color: '#a5b4fc', border: 'rgba(99,102,241,0.3)', label: 'Scrim' },
  exhibition: { bg: 'rgba(234,179,8,0.15)',  color: '#fbbf24', border: 'rgba(234,179,8,0.3)',  label: 'Exhibition' },
};

export const ScrimRequestCard = ({ request, captainTeams, appliedRequestIds, onApplied, onCancelled }: Props) => {
  const { user } = useAuth();
  const [showApplyForm, setShowApplyForm] = useState(false);
  const [applyTeamId, setApplyTeamId] = useState<number | ''>('');
  const [applyMessage, setApplyMessage] = useState('');
  const [applying, setApplying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');

  const style = MATCH_TYPE_STYLE[request.match_type];

  // Teams in same game that current captain can use to apply
  const eligibleTeams = captainTeams.filter(t =>
    t.game_id === request.game_id && t.team_id !== request.team_id
  );
  const isOwn = captainTeams.some(t => t.team_id === request.team_id);
  const alreadyApplied = appliedRequestIds.includes(request.request_id);

  const apply = async () => {
    if (!applyTeamId) { setError('Select which team to apply with'); return; }
    setApplying(true); setError('');
    try {
      const res = await fetch(`/api/scrims/board/${request.request_id}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ my_team_id: applyTeamId, message: applyMessage || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      setShowApplyForm(false);
      onApplied();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setApplying(false);
    }
  };

  const cancel = async () => {
    setCancelling(true); setError('');
    try {
      const res = await fetch(`/api/scrims/request/${request.request_id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      onCancelled();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setCancelling(false);
    }
  };

  const formattedDate = request.scheduled_at
    ? new Date(request.scheduled_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : null;

  const postedAgo = (() => {
    const diff = Date.now() - new Date(request.created_at).getTime();
    const h = Math.floor(diff / 3600000);
    if (h < 1) return 'just now';
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  })();

  const selectStyle = { backgroundColor: '#1e1b3a' };

  return (
    <div className="rounded-xl p-4 flex flex-col gap-3" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {request.game_image_url ? (
            <img src={request.game_image_url} alt={request.game_name} className="w-8 h-8 rounded object-contain shrink-0" />
          ) : (
            <div className="w-8 h-8 rounded flex items-center justify-center text-xs font-bold shrink-0"
              style={{ backgroundColor: 'rgba(99,102,241,0.2)', color: '#818cf8' }}>
              {request.game_name[0]}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-semibold text-sm truncate" style={{ color: 'var(--text-primary)' }}>
              <TeamHoverCard teamId={request.team_id}>{request.team_name}</TeamHoverCard>
            </p>
            <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
              {request.society_name || request.uni_name}
            </p>
          </div>
        </div>
        <span className="shrink-0 px-2 py-0.5 rounded-full text-xs font-semibold"
          style={{ backgroundColor: style.bg, color: style.color, border: `1px solid ${style.border}` }}>
          {style.label}
        </span>
      </div>

      {/* Message */}
      {request.message && (
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{request.message}</p>
      )}

      {/* Meta */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <span>{request.game_name}</span>
        {formattedDate && <span>Preferred: {formattedDate}</span>}
        <span>Posted {postedAgo}</span>
        {(request.application_count ?? 0) > 0 && (
          <span style={{ color: '#a5b4fc' }}>{request.application_count} request{Number(request.application_count) !== 1 ? 's' : ''}</span>
        )}
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      {/* Actions */}
      {user && !isOwn && eligibleTeams.length > 0 && (
        <>
          {alreadyApplied ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium px-2.5 py-1 rounded-full"
                style={{ backgroundColor: 'rgba(99,102,241,0.15)', color: '#a5b4fc' }}>
                ✓ Request sent — waiting for response
              </span>
            </div>
          ) : showApplyForm ? (
            <div className="space-y-2.5 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
              <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>Request a match</p>

              {eligibleTeams.length === 1 ? (
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Playing as: <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{eligibleTeams[0].team_name}</span>
                </p>
              ) : (
                <select
                  className="w-full px-3 py-2 rounded-lg text-sm border border-white/20 text-white focus:outline-none focus:border-indigo-400"
                  style={selectStyle}
                  value={applyTeamId}
                  onChange={e => setApplyTeamId(e.target.value === '' ? '' : Number(e.target.value))}>
                  <option value="" style={selectStyle}>Select your team…</option>
                  {eligibleTeams.map(t => (
                    <option key={t.team_id} value={t.team_id} style={selectStyle}>{t.team_name}</option>
                  ))}
                </select>
              )}

              <textarea
                className="w-full px-3 py-2 rounded-lg text-sm border bg-white/10 border-white/20 text-white placeholder-white/30 focus:outline-none focus:border-indigo-400 resize-none"
                rows={2}
                value={applyMessage}
                onChange={e => setApplyMessage(e.target.value)}
                placeholder="Optional message to the other team…"
              />

              <div className="flex gap-2">
                <button onClick={() => { setShowApplyForm(false); setError(''); }}
                  className="flex-1 py-1.5 rounded-lg text-xs border"
                  style={{ color: 'var(--text-muted)', borderColor: 'var(--border)' }}>
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (eligibleTeams.length === 1) setApplyTeamId(eligibleTeams[0].team_id);
                    apply();
                  }}
                  disabled={applying || (eligibleTeams.length > 1 && !applyTeamId)}
                  className="flex-1 py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-50"
                  style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>
                  {applying ? 'Sending…' : 'Send Request'}
                </button>
              </div>
            </div>
          ) : (
            <button onClick={() => { setShowApplyForm(true); if (eligibleTeams.length === 1) setApplyTeamId(eligibleTeams[0].team_id); }}
              className="self-start px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
              style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>
              Request Match
            </button>
          )}
        </>
      )}

      {/* Own request controls */}
      {isOwn && (
        <div className="flex items-center gap-3">
          {(request.application_count ?? 0) > 0 && (
            <span className="text-xs" style={{ color: '#a5b4fc' }}>
              {request.application_count} incoming request{Number(request.application_count) !== 1 ? 's' : ''} — check My Matches
            </span>
          )}
          <button onClick={cancel} disabled={cancelling}
            className="ml-auto px-3 py-1.5 rounded-lg text-xs font-medium border disabled:opacity-50"
            style={{ color: 'var(--text-muted)', borderColor: 'var(--border)' }}>
            {cancelling ? 'Cancelling…' : 'Cancel Post'}
          </button>
        </div>
      )}
    </div>
  );
};

export default ScrimRequestCard;
