import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import PremiumBadge from './PremiumBadge';
import * as userService from '../../services/userService';

// ─── Types ───────────────────────────────────────────────────────────────────

interface MiniProfile {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  preferred_playstyle: string | null;
  is_premium?: boolean;
  university: { uni_name: string; society_name: string | null } | null;
}

interface MiniTeam {
  team_id: number;
  team_name: string;
  game_name: string;
  game_image_url: string | null;
  is_captain: boolean;
}

interface UserData {
  profile: MiniProfile;
  teams: MiniTeam[];
}

const PLAYSTYLE_EMOJI: Record<string, string> = {
  competitive: '🏆', casual: '🎮', social: '💬', 'for-fun': '😄',
};

// ─── Cache ────────────────────────────────────────────────────────────────────

const cache = new Map<string, UserData>();

// ─── Component ────────────────────────────────────────────────────────────────

interface Props {
  username: string;
  children: React.ReactNode;
}

export const UserHoverCard = ({ username, children }: Props) => {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const fetchData = useCallback(async () => {
    if (cache.has(username)) { setData(cache.get(username)!); return; }
    setIsLoading(true);
    try {
      const raw = await userService.getUserProfile(username);
      if (!raw) return; // 404 — profile not found, leave card empty
      const d: UserData = {
        profile: raw.profile,
        teams: (raw.teams || []).filter((t: any) => t.is_active).slice(0, 4),
      };
      cache.set(username, d);
      setData(d);
    } catch { /* hover card: silent failure — non-critical UI */ }
    finally { setIsLoading(false); }
  }, [username]);

  const computePos = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const cardH = 260;
    const cardW = 280;
    let top = rect.bottom + 8;
    let left = rect.left;

    // Flip up if too close to bottom
    if (top + cardH > window.innerHeight - 16) top = rect.top - cardH - 8;
    // Clamp horizontally
    if (left + cardW > window.innerWidth - 16) left = window.innerWidth - cardW - 16;
    if (left < 8) left = 8;

    setPos({ top, left });
  }, []);

  const handleToggle = () => {
    if (!open) {
      computePos();
      fetchData();
    }
    setOpen(v => !v);
  };

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (
        triggerRef.current && triggerRef.current.contains(e.target as Node) ||
        cardRef.current && cardRef.current.contains(e.target as Node)
      ) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <>
      <span
        ref={triggerRef}
        onClick={handleToggle}
        className="cursor-pointer hover:underline underline-offset-2"
        style={{ textDecorationColor: 'rgba(99,102,241,0.5)' }}>
        {children}
      </span>

      {open && createPortal(
        <div
          ref={cardRef}
          className="fixed z-[9999] rounded-xl shadow-2xl overflow-hidden"
          style={{
            top: pos.top,
            left: pos.left,
            width: 280,
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
          }}>
          {isLoading || !data ? (
            <div className="p-4 flex items-center justify-center h-20">
              <div className="w-6 h-6 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="p-3.5 flex items-center gap-3"
                style={{ borderBottom: '1px solid var(--border)' }}>
                {data.profile.avatar_url ? (
                  <img src={data.profile.avatar_url} alt=""
                    className="w-10 h-10 rounded-full object-cover shrink-0" />
                ) : (
                  <div className="w-10 h-10 rounded-full flex items-center justify-center text-base font-bold shrink-0"
                    style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff' }}>
                    {data.profile.display_name[0]?.toUpperCase()}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {data.profile.display_name}
                    </p>
                    {data.profile.is_premium && <PremiumBadge variant="user" size={11} />}
                  </div>
                  <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                    @{data.profile.username}
                  </p>
                </div>
              </div>

              <div className="p-3 space-y-2">
                {/* Uni */}
                {data.profile.university && (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {data.profile.university.society_name || data.profile.university.uni_name}
                  </p>
                )}

                {/* Playstyle */}
                {data.profile.preferred_playstyle && (
                  <span className="inline-flex text-xs px-2 py-0.5 rounded-full"
                    style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                    {PLAYSTYLE_EMOJI[data.profile.preferred_playstyle] || '🎮'} {data.profile.preferred_playstyle}
                  </span>
                )}

                {/* Teams */}
                {data.teams.length > 0 && (
                  <div className="space-y-1 pt-1" style={{ borderTop: '1px solid var(--border)' }}>
                    {data.teams.map(t => (
                      <div key={t.team_id} className="flex items-center gap-1.5">
                        {t.game_image_url ? (
                          <img src={t.game_image_url} alt="" className="w-3.5 h-3.5 rounded object-contain shrink-0" />
                        ) : (
                          <div className="w-3.5 h-3.5 rounded text-[8px] flex items-center justify-center font-bold shrink-0"
                            style={{ backgroundColor: 'rgba(99,102,241,0.2)', color: '#818cf8' }}>
                            {t.game_name[0]}
                          </div>
                        )}
                        <span className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>{t.team_name}</span>
                        {t.is_captain && <span className="text-[9px] text-yellow-400 shrink-0">★</span>}
                      </div>
                    ))}
                  </div>
                )}

                {/* Link */}
                <Link
                  to={`/user/${data.profile.username}`}
                  onClick={() => setOpen(false)}
                  className="block w-full text-center text-xs py-1.5 rounded-lg font-medium mt-2 transition-opacity hover:opacity-80"
                  style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff' }}>
                  View Full Profile →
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

export default UserHoverCard;
