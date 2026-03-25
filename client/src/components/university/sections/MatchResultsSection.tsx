import { useState, useEffect } from 'react';
import { PageSection } from '../../../types/universityProfile';
import SectionHeading from './SectionHeading';

interface MatchResult {
  match_id: number;
  match_type: string;
  scheduled_at: string;
  confirmed_at: string | null;
  challenger_team_id: number;
  challenged_team_id: number;
  challenger_name: string;
  challenger_logo: string | null;
  challenged_name: string;
  challenged_logo: string | null;
  challenger_uni: string | null;
  challenged_uni: string | null;
  winner_team_id: number | null;
  score: string | null;
  game_name: string;
  game_image_url: string | null;
}

interface Props {
  section: PageSection;
  uniSlug: string;
  accentColor?: string;
  cardColor?: string;
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

const TeamLogo = ({ logo, name, size = 'md' }: { logo: string | null; name: string; size?: 'sm' | 'md' }) => {
  const dim = size === 'sm' ? 'w-7 h-7 text-xs' : 'w-10 h-10 text-sm';
  const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  if (logo) return <img src={logo} alt={name} className={`${dim} rounded-full object-cover shrink-0`} />;
  return (
    <div className={`${dim} rounded-full shrink-0 flex items-center justify-center font-bold`}
      style={{ backgroundColor: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.6)' }}>
      {initials || '?'}
    </div>
  );
};

const MatchResultsSection = ({
  section,
  uniSlug,
  accentColor = '#6366f1',
  cardColor = 'rgba(255,255,255,0.05)',
  subtitleStyle,
  isPremium = false,
}: Props) => {
  const title = (section.config?.title as string) || 'Recent Results';
  const limit = Math.min(parseInt((section.config?.limit as string) || '10', 10) || 10, 50);
  const [results, setResults] = useState<MatchResult[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/university/${encodeURIComponent(uniSlug)}/match-results?limit=${limit}`)
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(d => setResults(d.results || []))
      .catch(() => setResults([]))
      .finally(() => setLoading(false));
  }, [uniSlug, limit]);

  if (loading) {
    return (
      <div className="py-10 flex justify-center">
        <div className="w-6 h-6 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: `${accentColor}55`, borderTopColor: 'transparent' }} />
      </div>
    );
  }

  if (results.length === 0) return null;

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      <SectionHeading text={title} accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} className="mb-8" />
      <div className="space-y-3">
        {results.map(r => {
          const challengerWon = r.winner_team_id === r.challenger_team_id;
          const challengedWon = r.winner_team_id === r.challenged_team_id;
          const draw = r.winner_team_id === null;
          return (
            <div
              key={r.match_id}
              className="flex items-center gap-3 p-3 sm:p-4 rounded-xl border flex-wrap sm:flex-nowrap"
              style={{ backgroundColor: cardColor, borderColor: `${accentColor}18` }}
            >
              {/* Game icon */}
              {r.game_image_url ? (
                <img src={r.game_image_url} alt={r.game_name} className="w-7 h-7 rounded shrink-0 object-cover hidden sm:block" />
              ) : (
                <div className="w-7 h-7 rounded shrink-0 hidden sm:flex items-center justify-center text-xs font-bold"
                  style={{ backgroundColor: `${accentColor}22`, color: accentColor }}>
                  {r.game_name.charAt(0)}
                </div>
              )}

              {/* Challenger */}
              <div className={`flex items-center gap-2 flex-1 min-w-0 ${challengerWon ? 'opacity-100' : 'opacity-60'}`}>
                <TeamLogo logo={r.challenger_logo} name={r.challenger_name} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate" style={{ color: challengerWon ? accentColor : 'rgba(255,255,255,0.85)' }}>
                    {r.challenger_name}
                  </p>
                  {r.challenger_uni && <p className="text-xs truncate" style={{ color: 'rgba(255,255,255,0.35)' }}>{r.challenger_uni}</p>}
                </div>
              </div>

              {/* Score / result */}
              <div className="flex flex-col items-center shrink-0 px-2">
                {r.score ? (
                  <span className="text-base font-bold tabular-nums" style={{ color: 'rgba(255,255,255,0.9)' }}>{r.score}</span>
                ) : draw ? (
                  <span className="text-xs font-medium px-2 py-0.5 rounded" style={{ backgroundColor: `${accentColor}22`, color: accentColor }}>Draw</span>
                ) : (
                  <span className="text-base font-bold" style={{ color: 'rgba(255,255,255,0.4)' }}>vs</span>
                )}
                <span className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.3)' }}>{r.game_name}</span>
              </div>

              {/* Challenged */}
              <div className={`flex items-center gap-2 flex-1 min-w-0 justify-end ${challengedWon ? 'opacity-100' : 'opacity-60'}`}>
                <div className="min-w-0 text-right">
                  <p className="text-sm font-semibold truncate" style={{ color: challengedWon ? accentColor : 'rgba(255,255,255,0.85)' }}>
                    {r.challenged_name}
                  </p>
                  {r.challenged_uni && <p className="text-xs truncate" style={{ color: 'rgba(255,255,255,0.35)' }}>{r.challenged_uni}</p>}
                </div>
                <TeamLogo logo={r.challenged_logo} name={r.challenged_name} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default MatchResultsSection;
