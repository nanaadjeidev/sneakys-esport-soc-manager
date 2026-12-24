import { useState, useEffect } from 'react';
import { PageSection } from '../../../types/universityProfile';
import SectionHeading from './SectionHeading';

interface GameEntry {
  game_id: number;
  game_name: string;
  image_url: string | null;
  team_count: number;
}

interface Props {
  section: PageSection;
  accentColor?: string;
  cardColor?: string;
  uniSlug: string;
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

const GamesShowcaseSection = ({ section, accentColor = '#6366f1', cardColor = 'rgba(255,255,255,0.05)', uniSlug, subtitleStyle, isPremium = false }: Props) => {
  const title = (section.config?.title as string) || 'Games We Play';
  const [games, setGames] = useState<GameEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/university/${encodeURIComponent(uniSlug)}/games-showcase`)
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(d => setGames(d.games || []))
      .catch(() => setGames([]))
      .finally(() => setLoading(false));
  }, [uniSlug]);

  if (loading) {
    return (
      <div className="py-10 flex justify-center">
        <div className="w-6 h-6 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: `${accentColor}55`, borderTopColor: 'transparent' }} />
      </div>
    );
  }

  if (games.length === 0) return null;

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      <SectionHeading text={title} accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} className="mb-8" />
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {games.map(game => (
          <div
            key={game.game_id}
            className="flex flex-col items-center gap-3 p-4 rounded-xl border text-center"
            style={{ backgroundColor: cardColor, borderColor: `${accentColor}22` }}
          >
            {game.image_url ? (
              <img src={game.image_url} alt={game.game_name} className="w-14 h-14 object-cover rounded-lg" />
            ) : (
              <div className="w-14 h-14 rounded-lg flex items-center justify-center text-xl font-bold"
                style={{ backgroundColor: `${accentColor}22`, color: accentColor }}>
                {game.game_name.charAt(0)}
              </div>
            )}
            <div>
              <p className="text-sm font-semibold leading-tight" style={{ color: 'rgba(255,255,255,0.9)' }}>{game.game_name}</p>
              <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.45)' }}>
                {game.team_count} {game.team_count === 1 ? 'team' : 'teams'}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default GamesShowcaseSection;
