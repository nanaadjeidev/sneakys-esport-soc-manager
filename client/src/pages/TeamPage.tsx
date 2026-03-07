import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { UserHoverCard } from '../components/shared/UserHoverCard';
import PremiumBadge from '../components/shared/PremiumBadge';

// ─── Report Modal ────────────────────────────────────────────────────────────

const REPORT_REASONS = [
  { value: 'harassment',            label: 'Harassment or bullying' },
  { value: 'spam',                  label: 'Spam or fake content' },
  { value: 'inappropriate_content', label: 'Inappropriate content' },
  { value: 'impersonation',         label: 'Impersonation' },
  { value: 'other',                 label: 'Other' },
];

const ReportModal = ({ teamId, onClose }: { teamId: number; onClose: () => void }) => {
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const submit = async () => {
    if (!reason) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/teams/${teamId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ reason, description }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit report');
      setFeedback({ ok: true, msg: 'Report submitted. Thank you.' });
    } catch (e) {
      setFeedback({ ok: false, msg: e instanceof Error ? e.message : 'An error occurred' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.7)' }}>
      <div className="w-full max-w-md rounded-2xl p-6 space-y-4"
        style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>Report Team</h2>
          <button onClick={onClose} style={{ color: 'var(--text-muted)' }}>
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {feedback?.ok ? (
          <p className="text-sm py-4 text-center" style={{ color: '#4ade80' }}>{feedback.msg}</p>
        ) : (
          <>
            <div>
              <label className="text-xs font-medium block mb-1.5" style={{ color: 'var(--text-muted)' }}>Reason</label>
              <select
                value={reason}
                onChange={e => setReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border text-sm outline-none"
                style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                <option value="">Select a reason...</option>
                {REPORT_REASONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Additional details (optional)
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={e => setDescription(e.target.value)}
                maxLength={1000}
                placeholder="Provide any additional context..."
                className="w-full px-3 py-2 rounded-lg border text-sm outline-none resize-none"
                style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
            </div>
            {feedback && !feedback.ok && (
              <p className="text-sm" style={{ color: '#f87171' }}>{feedback.msg}</p>
            )}
            <div className="flex gap-2 justify-end">
              <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm border"
                style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                Cancel
              </button>
              <button
                onClick={submit}
                disabled={!reason || saving}
                className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
              >
                {saving ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

// ─── Types ───────────────────────────────────────────────────────────────────

interface TeamInfo {
  team_id: number;
  team_name: string;
  team_type: string | null;
  team_rating: string | null;
  captain_id: number | null;
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  logo_url: string | null;
  description: string | null;
  uni_id: number;
  uni_name: string;
  society_name: string | null;
  uni_slug: string | null;
  captain_name: string | null;
  captain_username: string | null;
  captain_avatar: string | null;
  nse_link?: string | null;
  nuel_link?: string | null;
  category_id?: number | null;
  category_name?: string | null;
  category_rank?: number | null;
}

interface RosterMember {
  user_id: number;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  player_role: string | null;
  is_active: boolean;
  is_captain: boolean;
  is_premium?: boolean;
}

interface Achievement {
  achievement_id: number;
  competition: string;
  placement: string;
  season: string | null;
  team_name: string | null;
  link_url: string | null;
  game_id: number | null;
  game_name: string | null;
  game_image_url: string | null;
}

interface MatchResult {
  match_id: number;
  match_type: 'scrim' | 'exhibition';
  scheduled_at: string | null;
  status?: string;
  challenger_team_id: number;
  challenged_team_id: number;
  challenger_name: string;
  challenged_name: string;
  challenger_uni: string;
  challenged_uni: string;
  game_name: string;
  game_image_url: string | null;
  winner_team_id: number | null;
  score: string | null;
  result_notes: string | null;
  result_status?: string | null;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const Spinner = () => (
  <div className="w-8 h-8 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin mx-auto" />
);

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="rounded-xl overflow-hidden" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
    <div className="px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
      <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{title}</h2>
    </div>
    <div className="p-4">{children}</div>
  </div>
);

const placementColour = (p: string) => {
  if (p === '1st' || p === '1') return '#fbbf24';
  if (p === '2nd' || p === '2') return '#94a3b8';
  if (p === '3rd' || p === '3') return '#b45309';
  return 'var(--text-secondary)';
};

const GameIcon = ({ url, name, size = 32 }: { url: string | null; name: string; size?: number }) =>
  url ? (
    <img src={url} alt={name} style={{ width: size, height: size }} className="rounded object-contain shrink-0" />
  ) : (
    <div style={{ width: size, height: size, backgroundColor: 'rgba(99,102,241,0.2)', color: '#818cf8' }}
      className="rounded flex items-center justify-center text-sm font-bold shrink-0">
      {name[0]}
    </div>
  );

const MatchRow = ({ match, teamId }: { match: MatchResult; teamId: number }) => {
  const isChallenger = match.challenger_team_id === teamId;
  const opponent = isChallenger ? match.challenged_name : match.challenger_name;
  const opponentUni = isChallenger ? match.challenged_uni : match.challenger_uni;
  const opponentId = isChallenger ? match.challenged_team_id : match.challenger_team_id;

  let outcome: 'win' | 'loss' | 'draw' | null = null;
  if (match.winner_team_id === teamId) outcome = 'win';
  else if (match.winner_team_id !== null) outcome = 'loss';
  else if (match.winner_team_id === null && (match.result_status === 'confirmed' || match.status === 'completed')) outcome = 'draw';

  const outcomeStyle: Record<string, { bg: string; color: string; label: string }> = {
    win:  { bg: 'rgba(34,197,94,0.12)',  color: '#4ade80', label: 'W' },
    loss: { bg: 'rgba(239,68,68,0.12)',  color: '#f87171', label: 'L' },
    draw: { bg: 'rgba(100,116,139,0.15)',color: '#94a3b8', label: 'D' },
  };

  const dateStr = match.scheduled_at
    ? new Date(match.scheduled_at).toLocaleDateString(undefined, { dateStyle: 'medium' })
    : null;

  return (
    <div className="flex items-center gap-3 py-2.5 border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
      {/* Outcome pill */}
      <span className="w-6 text-center text-xs font-bold rounded shrink-0 py-0.5"
        style={outcome ? { backgroundColor: outcomeStyle[outcome].bg, color: outcomeStyle[outcome].color } : { color: 'var(--text-muted)' }}>
        {outcome ? outcomeStyle[outcome].label : '?'}
      </span>

      {/* Game icon */}
      <GameIcon url={match.game_image_url} name={match.game_name} size={20} />

      {/* Opponent */}
      <div className="flex-1 min-w-0">
        <Link to={`/team/${opponentId}`} className="text-sm font-medium hover:underline underline-offset-2 truncate block"
          style={{ color: 'var(--text-primary)', textDecorationColor: 'rgba(99,102,241,0.5)' }}>
          vs {opponent}
        </Link>
        <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>{opponentUni}</p>
      </div>

      {/* Score + date */}
      <div className="text-right shrink-0">
        {match.score && <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>{match.score}</p>}
        {dateStr && <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{dateStr}</p>}
      </div>
    </div>
  );
};

// ─── Page ─────────────────────────────────────────────────────────────────────

const TeamPage = () => {
  const { team_id } = useParams<{ team_id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [team, setTeam] = useState<TeamInfo | null>(null);
  const [roster, setRoster] = useState<RosterMember[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [exhibition, setExhibition] = useState<MatchResult[]>([]);
  const [scrims, setScrims] = useState<MatchResult[]>([]);
  const [isMember, setIsMember] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [serverError, setServerError] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  // Captain edit state
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState('');
  const [descSaving, setDescSaving] = useState(false);
  const [descError, setDescError] = useState<string | null>(null);
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const teamId = parseInt(team_id || '', 10);

  const fetchTeam = useCallback(async () => {
    if (isNaN(teamId)) { setNotFound(true); setLoading(false); return; }
    try {
      const res = await fetch(`/api/teams/${teamId}`, { credentials: 'include' });
      if (res.status === 404) { setNotFound(true); return; }
      if (!res.ok) { setServerError(true); return; }
      const data = await res.json();
      setTeam(data.team);
      setRoster(data.roster || []);
      setAchievements(data.achievements || []);
      setExhibition(data.exhibition_results || []);
      setScrims(data.scrim_history || []);
      setIsMember(data.is_member || false);
    } catch { setServerError(true); }
    finally { setLoading(false); }
  }, [teamId]);

  useEffect(() => { fetchTeam(); }, [fetchTeam]);

  const isCaptain = !!(user && team && user.user_id === team.captain_id);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoUploading(true);
    setLogoError(null);
    const form = new FormData();
    form.append('logo', file);
    try {
      const res = await fetch(`/api/teams/${teamId}/logo`, {
        method: 'POST',
        credentials: 'include',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setTeam(t => t ? { ...t, logo_url: data.logo_url } : t);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setLogoUploading(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleLogoRemove = async () => {
    setLogoUploading(true);
    setLogoError(null);
    try {
      const res = await fetch(`/api/teams/${teamId}/logo`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to remove logo');
      setTeam(t => t ? { ...t, logo_url: null } : t);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Failed to remove logo');
    } finally {
      setLogoUploading(false);
    }
  };

  const startEditDesc = () => {
    setDescDraft(team?.description || '');
    setDescError(null);
    setEditingDesc(true);
  };

  const saveDesc = async () => {
    if (descDraft.length > 500) {
      setDescError('Maximum 500 characters');
      return;
    }
    setDescSaving(true);
    setDescError(null);
    try {
      const res = await fetch(`/api/teams/${teamId}/description`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: descDraft || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save');
      setTeam(t => t ? { ...t, description: data.description } : t);
      setEditingDesc(false);
    } catch (err) {
      setDescError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setDescSaving(false);
    }
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg-primary)' }}>
      <Spinner />
    </div>
  );

  if (serverError) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background: 'var(--bg-primary)' }}>
      <p style={{ color: 'var(--text-secondary)' }} className="text-lg">Failed to load team</p>
      <button onClick={() => navigate(window.history.state?.idx ? -1 : '/')} className="text-indigo-400 hover:underline text-sm">← Go back</button>
    </div>
  );

  if (notFound || !team) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background: 'var(--bg-primary)' }}>
      <p style={{ color: 'var(--text-secondary)' }} className="text-lg">Team not found</p>
      <button onClick={() => navigate(window.history.state?.idx ? -1 : '/')} className="text-indigo-400 hover:underline text-sm">← Go back</button>
    </div>
  );

  const exhibitionWins = exhibition.filter(r => r.winner_team_id === teamId).length;
  const exhibitionLosses = exhibition.filter(r => r.winner_team_id !== null && r.winner_team_id !== teamId).length;
  const exhibitionDraws = exhibition.filter(r => r.winner_team_id === null).length;

  const scrimWins = scrims.filter(r => r.winner_team_id === teamId).length;
  const scrimLosses = scrims.filter(r => r.winner_team_id !== null && r.winner_team_id !== teamId).length;
  const scrimDraws = scrims.filter(r => r.winner_team_id === null).length;

  const uniPath = team.uni_slug ? `/university/${team.uni_slug}` : `/university/${team.uni_id}`;

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      {reportOpen && (
        <ReportModal teamId={teamId} onClose={() => setReportOpen(false)} />
      )}

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="border-b" style={{ borderColor: 'var(--border)' }}>
        <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6">
          <div className="flex items-center justify-between mb-5">
          <button onClick={() => navigate(window.history.state?.idx ? -1 : '/')}
            className="flex items-center gap-1 text-sm hover:opacity-80"
            style={{ color: 'var(--text-muted)' }}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back
          </button>
          {user && (
            <button
              onClick={() => setReportOpen(true)}
              className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg hover:opacity-80 transition-opacity"
              style={{ color: 'var(--text-muted)', border: '1px solid var(--border)' }}
              title="Report this team"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 21V4m0 0l9-1 9 1v12l-9-1-9 1" />
              </svg>
              Report
            </button>
          )}
          </div>

          <div className="flex items-start gap-4 flex-wrap">

            {/* Team logo / game icon with captain upload controls */}
            <div className="relative shrink-0 group">
              {team.logo_url ? (
                <img src={team.logo_url} alt={team.team_name}
                  className="rounded-xl object-cover"
                  style={{ width: 64, height: 64, border: '1px solid var(--border)' }} />
              ) : (
                <GameIcon url={team.game_image_url} name={team.game_name} size={64} />
              )}
              {isCaptain && (
                <button
                  onClick={() => logoInputRef.current?.click()}
                  disabled={logoUploading}
                  className="absolute inset-0 rounded-xl flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  style={{ background: 'rgba(0,0,0,0.55)' }}
                  title="Upload team logo"
                >
                  {logoUploading ? (
                    <div className="w-5 h-5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  ) : (
                    <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  )}
                </button>
              )}
              <input
                ref={logoInputRef}
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                className="hidden"
                onChange={handleLogoUpload}
              />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>{team.team_name}</h1>
                {/* Show game icon inline when custom logo is set */}
                {team.logo_url && (
                  <GameIcon url={team.game_image_url} name={team.game_name} size={18} />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                <span className="text-sm" style={{ color: 'var(--text-muted)' }}>{team.game_name}</span>
                <a href={uniPath} target="_blank" rel="noopener noreferrer"
                  className="text-sm hover:underline underline-offset-2"
                  style={{ color: 'var(--text-secondary)' }}>
                  {team.society_name || team.uni_name}
                </a>
                {team.team_type && (
                  <span className="text-xs px-2 py-0.5 rounded-full font-medium"
                    style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
                    {team.team_type}
                  </span>
                )}
                {team.team_rating && (
                  <span className="text-xs px-2 py-0.5 rounded-full font-semibold"
                    style={{ backgroundColor: 'rgba(99,102,241,0.15)', color: '#a5b4fc', border: '1px solid rgba(99,102,241,0.25)' }}>
                    {team.team_rating}
                  </span>
                )}
                {team.category_name && (
                  <span className="text-xs px-2 py-0.5 rounded-full font-semibold"
                    style={{ backgroundColor: 'rgba(234,179,8,0.15)', color: '#fbbf24', border: '1px solid rgba(234,179,8,0.25)' }}>
                    {team.category_name}{team.category_rank ? ` · #${team.category_rank}` : ''}
                  </span>
                )}
              </div>

              {/* Logo remove button (captain, logo set) */}
              {isCaptain && team.logo_url && (
                <button
                  onClick={handleLogoRemove}
                  disabled={logoUploading}
                  className="mt-1 text-xs hover:underline disabled:opacity-50"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Remove logo
                </button>
              )}
              {logoError && (
                <p className="text-xs mt-1" style={{ color: '#f87171' }}>{logoError}</p>
              )}

              {/* NSE / NUEL links */}
              {(team.nse_link || team.nuel_link) && (
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  {team.nse_link && (
                    <a href={team.nse_link} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:opacity-80 transition-opacity"
                      style={{ backgroundColor: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.2)' }}
                      title="View on NSE">
                      <img src="/public/nse_sharing.png" alt="NSE" className="h-5 w-auto" />
                    </a>
                  )}
                  {team.nuel_link && (
                    <a href={team.nuel_link} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:opacity-80 transition-opacity"
                      style={{ backgroundColor: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.2)' }}
                      title="View on NUEL">
                      <img src="/public/nuel.png" alt="NUEL" className="h-5 w-auto" />
                    </a>
                  )}
                </div>
              )}

              {/* Exhibition record badges */}
              {exhibition.length > 0 && (
                <div className="flex items-center gap-1.5 mt-2">
                  <span className="text-xs font-semibold px-2 py-0.5 rounded"
                    style={{ backgroundColor: 'rgba(34,197,94,0.12)', color: '#4ade80' }}>
                    {exhibitionWins}W
                  </span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded"
                    style={{ backgroundColor: 'rgba(239,68,68,0.12)', color: '#f87171' }}>
                    {exhibitionLosses}L
                  </span>
                  {exhibitionDraws > 0 && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded"
                      style={{ backgroundColor: 'rgba(100,116,139,0.15)', color: '#94a3b8' }}>
                      {exhibitionDraws}D
                    </span>
                  )}
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>exhibition record</span>
                </div>
              )}

              {/* Team description */}
              {(team.description || isCaptain) && (
                <div className="mt-3">
                  {editingDesc ? (
                    <div className="space-y-2">
                      <textarea
                        value={descDraft}
                        onChange={e => setDescDraft(e.target.value)}
                        maxLength={500}
                        rows={3}
                        placeholder="Describe your team..."
                        className="w-full px-3 py-2 rounded-lg border text-sm outline-none resize-none"
                        style={{
                          backgroundColor: 'var(--bg-primary)',
                          borderColor: 'var(--border)',
                          color: 'var(--text-primary)',
                          fontSize: 16,
                        }}
                      />
                      <div className="flex items-center gap-2">
                        <span className="text-xs flex-1" style={{ color: 'var(--text-muted)' }}>
                          {descDraft.length}/500
                        </span>
                        {descError && (
                          <span className="text-xs" style={{ color: '#f87171' }}>{descError}</span>
                        )}
                        <button
                          onClick={() => setEditingDesc(false)}
                          className="text-xs px-3 py-1.5 rounded-lg border"
                          style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                        >
                          Cancel
                        </button>
                        <button
                          onClick={saveDesc}
                          disabled={descSaving}
                          className="text-xs px-3 py-1.5 rounded-lg font-medium text-white disabled:opacity-50"
                          style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
                        >
                          {descSaving ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </div>
                  ) : team.description ? (
                    <div className="flex items-start gap-2">
                      <p className="text-sm leading-relaxed flex-1" style={{ color: 'var(--text-secondary)' }}>
                        {team.description}
                      </p>
                      {isCaptain && (
                        <button
                          onClick={startEditDesc}
                          className="shrink-0 mt-0.5 hover:opacity-70"
                          style={{ color: 'var(--text-muted)' }}
                          title="Edit description"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                              d="M15.232 5.232l3.536 3.536M9 11l6-6 3.536 3.536-6 6H9v-3.536z" />
                          </svg>
                        </button>
                      )}
                    </div>
                  ) : (
                    isCaptain && (
                      <button
                        onClick={startEditDesc}
                        className="text-sm hover:underline underline-offset-2"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        + Add team description
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Body ───────────────────────────────────────────────────────────── */}
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Left: Roster */}
        <div className="lg:col-span-1 space-y-5">
          <Section title={`Roster · ${roster.length}`}>
            <div className="space-y-2">
              {roster.map(m => (
                <div key={m.user_id} className="flex items-center gap-2.5">
                  {m.username ? (
                    <Link to={`/user/${m.username}`} className="shrink-0">
                      {m.avatar_url ? (
                        <img src={m.avatar_url} alt=""
                          className="w-8 h-8 rounded-full object-cover"
                          style={{ border: m.is_captain ? '1.5px solid #eab308' : '1.5px solid var(--border)' }} />
                      ) : (
                        <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold"
                          style={{
                            backgroundColor: 'rgba(99,102,241,0.2)', color: '#818cf8',
                            border: m.is_captain ? '1.5px solid #eab308' : '1.5px solid var(--border)',
                          }}>
                          {m.display_name[0]?.toUpperCase()}
                        </div>
                      )}
                    </Link>
                  ) : (
                    m.avatar_url ? (
                      <img src={m.avatar_url} alt=""
                        className="w-8 h-8 rounded-full object-cover shrink-0"
                        style={{ border: m.is_captain ? '1.5px solid #eab308' : '1.5px solid var(--border)' }} />
                    ) : (
                      <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                        style={{
                          backgroundColor: 'rgba(99,102,241,0.2)', color: '#818cf8',
                          border: m.is_captain ? '1.5px solid #eab308' : '1.5px solid var(--border)',
                        }}>
                        {m.display_name[0]?.toUpperCase()}
                      </div>
                    )
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                    {m.username ? (
                      <UserHoverCard username={m.username}>
                        <Link to={`/user/${m.username}`}
                          className="text-sm font-medium truncate block hover:underline underline-offset-2"
                          style={{ color: 'var(--text-primary)' }}>
                          {m.display_name}
                        </Link>
                      </UserHoverCard>
                    ) : (
                      <span className="text-sm font-medium truncate block"
                        style={{ color: 'var(--text-primary)' }}>{m.display_name}</span>
                    )}
                    {m.is_premium && <PremiumBadge variant="user" size={11} />}
                    </div>
                    <div className="flex items-center gap-1">
                      {m.is_captain && (
                        <span className="text-[9px] font-bold text-yellow-400">★ Captain</span>
                      )}
                      {m.player_role && !m.is_captain && (
                        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{m.player_role}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {roster.length === 0 && (
                <p className="text-sm py-2" style={{ color: 'var(--text-muted)' }}>No members listed</p>
              )}
            </div>
          </Section>

          {/* Captain card */}
          {team.captain_name && team.captain_username ? (
            <div className="rounded-xl p-3.5 flex items-center gap-3"
              style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
              {team.captain_avatar ? (
                <img src={team.captain_avatar} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
              ) : (
                <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                  style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff' }}>
                  {team.captain_name[0].toUpperCase()}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Captain</p>
                <UserHoverCard username={team.captain_username}>
                  <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {team.captain_name}
                  </span>
                </UserHoverCard>
              </div>
            </div>
          ) : (
            <div className="rounded-xl p-3.5"
              style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>No captain assigned</p>
            </div>
          )}
        </div>

        {/* Right: Matches */}
        <div className="lg:col-span-2 space-y-5">

          {/* Exhibition results */}
          <Section title="Exhibition Results">
            {exhibition.length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No exhibition matches yet</p>
            ) : (
              <div>
                {exhibition.map(m => (
                  <MatchRow key={m.match_id} match={m} teamId={teamId} />
                ))}
              </div>
            )}
          </Section>

          {/* Achievements */}
          {achievements.length > 0 && (
            <Section title="Achievements">
              <div className="space-y-2">
                {achievements.map(a => (
                  <div key={a.achievement_id} className="flex items-center gap-3 py-2 border-b last:border-b-0"
                    style={{ borderColor: 'var(--border)' }}>
                    <span className="text-lg font-black w-9 text-center shrink-0"
                      style={{ color: placementColour(a.placement) }}>
                      {a.placement}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{a.competition}</p>
                      <div className="flex flex-wrap items-center gap-x-2 mt-0.5">
                        {a.game_name && (
                          <span className="flex items-center gap-1">
                            <GameIcon url={a.game_image_url} name={a.game_name} size={14} />
                            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{a.game_name}</span>
                          </span>
                        )}
                        {a.season && <span className="text-xs" style={{ color: 'var(--text-muted)' }}>· {a.season}</span>}
                      </div>
                    </div>
                    {a.link_url && (
                      <a href={a.link_url} target="_blank" rel="noopener noreferrer"
                        className="text-xs text-indigo-400 hover:text-indigo-300 shrink-0">
                        View →
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* Scrim history — members only */}
          {isMember && (
            <Section title="Scrim History (Members Only)">
              {scrims.length === 0 ? (
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No scrim history yet</p>
              ) : (
                <>
                  {/* Scrim record */}
                  {scrims.filter(s => s.result_status === 'confirmed').length > 0 && (
                    <div className="flex items-center gap-1.5 mb-3">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded"
                        style={{ backgroundColor: 'rgba(34,197,94,0.12)', color: '#4ade80' }}>{scrimWins}W</span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded"
                        style={{ backgroundColor: 'rgba(239,68,68,0.12)', color: '#f87171' }}>{scrimLosses}L</span>
                      {scrimDraws > 0 && (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded"
                          style={{ backgroundColor: 'rgba(100,116,139,0.15)', color: '#94a3b8' }}>{scrimDraws}D</span>
                      )}
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>confirmed</span>
                    </div>
                  )}
                  {scrims.map(m => (
                    <MatchRow key={m.match_id} match={m} teamId={teamId} />
                  ))}
                </>
              )}
            </Section>
          )}

          {!isMember && user && (
            <div className="rounded-xl p-4 text-sm" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
              Scrim history is only visible to team members.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TeamPage;
