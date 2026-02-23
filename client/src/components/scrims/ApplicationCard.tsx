import { useState } from 'react';
import { TeamHoverCard } from '../shared/TeamHoverCard';

interface Application {
  application_id: number;
  request_id: number;
  applicant_team_id: number;
  applicant_team_name: string;
  applicant_uni: string;
  applicant_society: string | null;
  message: string | null;
  status: string;
  created_at: string;
  match_type: 'scrim' | 'exhibition';
  scheduled_at: string | null;
  poster_team_id: number;
  poster_team_name: string;
  game_name: string;
  game_image_url: string | null;
}

interface Props {
  application: Application;
  onResponded: () => void;
}

const MATCH_TYPE_STYLE = {
  scrim:      { bg: 'rgba(99,102,241,0.15)', color: '#a5b4fc', label: 'Scrim' },
  exhibition: { bg: 'rgba(234,179,8,0.15)',  color: '#fbbf24', label: 'Exhibition' },
};

export const ApplicationCard = ({ application, onResponded }: Props) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const style = MATCH_TYPE_STYLE[application.match_type];

  const respond = async (response: 'accepted' | 'declined') => {
    setLoading(true); setError('');
    try {
      const res = await fetch(`/api/scrims/application/${application.application_id}/respond`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ response }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      onResponded();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setLoading(false);
    }
  };

  const timeAgo = (() => {
    const diff = Date.now() - new Date(application.created_at).getTime();
    const h = Math.floor(diff / 3600000);
    if (h < 1) return 'just now';
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  })();

  const formattedDate = application.scheduled_at
    ? new Date(application.scheduled_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : null;

  return (
    <div className="rounded-xl p-3.5 flex flex-col gap-2.5"
      style={{ backgroundColor: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.2)' }}>

      {/* Label */}
      <div className="flex items-center gap-2 justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: '#818cf8' }}>
          Incoming Request
        </span>
        <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium"
          style={{ backgroundColor: style.bg, color: style.color }}>
          {style.label}
        </span>
      </div>

      {/* Applicant */}
      <div className="flex items-center gap-2.5">
        {application.game_image_url ? (
          <img src={application.game_image_url} alt={application.game_name} className="w-7 h-7 rounded object-contain shrink-0" />
        ) : (
          <div className="w-7 h-7 rounded flex items-center justify-center text-xs font-bold shrink-0"
            style={{ backgroundColor: 'rgba(99,102,241,0.2)', color: '#818cf8' }}>
            {application.game_name[0]}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
            <TeamHoverCard teamId={application.applicant_team_id}>{application.applicant_team_name}</TeamHoverCard>
          </p>
          <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
            {application.applicant_society || application.applicant_uni}
          </p>
        </div>
        <span className="text-xs shrink-0" style={{ color: 'var(--text-muted)' }}>{timeAgo}</span>
      </div>

      {/* Context: they're applying to your post */}
      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
        wants to play your <span style={{ color: 'var(--text-secondary)' }}>{application.poster_team_name}</span> post
        {formattedDate && <> · Preferred: {formattedDate}</>}
      </p>

      {/* Their message */}
      {application.message && (
        <p className="text-sm italic" style={{ color: 'var(--text-secondary)' }}>"{application.message}"</p>
      )}

      {error && <p className="text-xs text-red-400">{error}</p>}

      {/* Actions */}
      <div className="flex gap-2">
        <button onClick={() => respond('declined')} disabled={loading}
          className="flex-1 py-1.5 rounded-lg text-xs font-medium border disabled:opacity-50 transition-all hover:bg-white/5"
          style={{ color: '#f87171', borderColor: 'rgba(239,68,68,0.25)' }}>
          Decline
        </button>
        <button onClick={() => respond('accepted')} disabled={loading}
          className="flex-1 py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-50"
          style={{ background: 'linear-gradient(135deg,#22c55e,#16a34a)' }}>
          {loading ? 'Accepting…' : 'Accept → Start Match'}
        </button>
      </div>
    </div>
  );
};

export default ApplicationCard;
