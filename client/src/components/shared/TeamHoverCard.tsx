import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { getTeamHover } from '../../services/teamsService';

// ─── Types ───────────────────────────────────────────────────────────────────

interface TeamData {
  team: {
    team_id: number;
    team_name: string;
    team_type: string | null;
    team_rating: string | null;
    game_name: string;
    game_image_url: string | null;
    uni_name: string;
    society_name: string | null;
    uni_slug: string | null;
    captain_name: string;
    captain_username: string;
    nse_link: string | null;
    nuel_link: string | null;
  };
  roster: Array<{
    user_id: number;
    username: string | null;
    display_name: string;
    avatar_url: string | null;
    player_role: string | null;
    is_captain: boolean;
  }>;
  exhibition_results: Array<{
    match_id: number;
    winner_team_id: number | null;
    challenger_team_id: number;
    challenged_team_id: number;
  }>;
}

// ─── Cache ────────────────────────────────────────────────────────────────────

const cache = new Map<number, TeamData>();

// ─── Component ────────────────────────────────────────────────────────────────

interface Props {
  teamId: number;
  children: React.ReactNode;
}

export const TeamHoverCard = ({ teamId, children }: Props) => {
  const [visible, setVisible] = useState(false);
  const [data, setData] = useState<TeamData | null>(null);
  const [loading, setLoading] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLSpanElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const fetchData = useCallback(async () => {
    if (cache.has(teamId)) { setData(cache.get(teamId)!); return; }
    setLoading(true);
    try {
      const d = await getTeamHover(teamId) as unknown as TeamData | null;
      if (!d) return;
      cache.set(teamId, d);
      setData(d);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, [teamId]);

  const computePos = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const cardH = 240;
    const cardW = 270;
    let top = rect.bottom + 8;
    let left = rect.left;

    if (top + cardH > window.innerHeight - 16) top = rect.top - cardH - 8;
    if (left + cardW > window.innerWidth - 16) left = window.innerWidth - cardW - 16;
    if (left < 8) left = 8;

    setPos({ top, left });
  }, []);

  const handleMouseEnter = () => {
    computePos();
    timerRef.current = setTimeout(() => {
      setVisible(true);
      fetchData();
    }, 280);
  };

  const scheduleHide = () => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setVisible(false), 150);
  };

  const cancelHide = () => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
  };

  const handleMouseLeave = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    scheduleHide();
  };

  const handleCardEnter = () => cancelHide();

  const handleCardLeave = () => scheduleHide();

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
  }, []);

  const wins = data
    ? data.exhibition_results.filter(r => r.winner_team_id === teamId).length
    : 0;
  const losses = data
    ? data.exhibition_results.filter(r => r.winner_team_id !== null && r.winner_team_id !== teamId).length
    : 0;
  const draws = data
    ? data.exhibition_results.filter(r => r.winner_team_id === null).length
    : 0;

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className="cursor-pointer hover:underline underline-offset-2"
        style={{ textDecorationColor: 'rgba(99,102,241,0.5)' }}>
        {children}
      </span>

      {visible && createPortal(
        <div
          ref={cardRef}
          onMouseEnter={handleCardEnter}
          onMouseLeave={handleCardLeave}
          className="fixed z-[9999] rounded-xl shadow-2xl overflow-hidden"
          style={{
            top: pos.top,
            left: pos.left,
            width: 270,
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
          }}>
          {loading || !data ? (
            <div className="p-4 flex items-center justify-center h-20">
              <div className="w-6 h-6 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="p-3.5 flex items-center gap-3"
                style={{ borderBottom: '1px solid var(--border)' }}>
                {data.team.game_image_url ? (
                  <img src={data.team.game_image_url} alt=""
                    className="w-9 h-9 rounded object-contain shrink-0" />
                ) : (
                  <div className="w-9 h-9 rounded flex items-center justify-center text-sm font-bold shrink-0"
                    style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff' }}>
                    {data.team.team_name[0]}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    {data.team.team_name}
                  </p>
                  <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                    {data.team.game_name} · {data.team.society_name || data.team.uni_name}
                  </p>
                </div>
              </div>

              <div className="p-3 space-y-2.5">
                {/* Exhibition record */}
                {data.exhibition_results.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                      style={{ backgroundColor: 'rgba(34,197,94,0.12)', color: '#4ade80' }}>{wins}W</span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                      style={{ backgroundColor: 'rgba(239,68,68,0.12)', color: '#f87171' }}>{losses}L</span>
                    {draws > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                        style={{ backgroundColor: 'rgba(100,116,139,0.15)', color: '#94a3b8' }}>{draws}D</span>
                    )}
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>exhibition</span>
                  </div>
                )}

                {/* Roster preview */}
                {data.roster.length > 0 && (
                  <div className="flex items-center gap-1 flex-wrap">
                    {data.roster.slice(0, 6).map(m => (
                      <div key={m.user_id} title={m.display_name}
                        className="relative">
                        {m.avatar_url ? (
                          <img src={m.avatar_url} alt={m.display_name}
                            className="w-6 h-6 rounded-full object-cover border"
                            style={{ borderColor: m.is_captain ? '#eab308' : 'var(--border)' }} />
                        ) : (
                          <div className="w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-bold border"
                            style={{
                              backgroundColor: 'rgba(99,102,241,0.2)', color: '#818cf8',
                              borderColor: m.is_captain ? '#eab308' : 'var(--border)',
                            }}>
                            {m.display_name[0]?.toUpperCase()}
                          </div>
                        )}
                      </div>
                    ))}
                    {data.roster.length > 6 && (
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        +{data.roster.length - 6}
                      </span>
                    )}
                  </div>
                )}

                {/* NSE / NUEL */}
                {(data.team.nse_link || data.team.nuel_link) && (
                  <div className="flex items-center gap-2">
                    {data.team.nse_link && (
                      <a href={data.team.nse_link} target="_blank" rel="noopener noreferrer"
                        className="inline-flex items-center px-2 py-1 rounded hover:opacity-80 transition-opacity"
                        style={{ backgroundColor: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.2)' }}
                        title="View on NSE">
                        <img src="/public/nse_sharing.png" alt="NSE" className="h-4 w-auto" />
                      </a>
                    )}
                    {data.team.nuel_link && (
                      <a href={data.team.nuel_link} target="_blank" rel="noopener noreferrer"
                        className="inline-flex items-center px-2 py-1 rounded hover:opacity-80 transition-opacity"
                        style={{ backgroundColor: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.2)' }}
                        title="View on NUEL">
                        <img src="/public/nuel.png" alt="NUEL" className="h-4 w-auto" />
                      </a>
                    )}
                  </div>
                )}

                {/* Link */}
                <Link
                  to={`/team/${teamId}`}
                  className="block w-full text-center text-xs py-1.5 rounded-lg font-medium transition-opacity hover:opacity-80"
                  style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff' }}>
                  View Team Page →
                </Link>
              </div>
            </>
          )}
        </div>,
        document.body
      )}
    </>
  );
};

export default TeamHoverCard;
