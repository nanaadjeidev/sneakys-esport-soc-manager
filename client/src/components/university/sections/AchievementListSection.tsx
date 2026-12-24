import { Link } from 'react-router-dom';
import { PublicAchievement } from '../../../types/universityProfile';
import SectionHeading from './SectionHeading';

interface AchievementListSectionProps {
  achievements: PublicAchievement[];
  accentColor?: string;
  cardColor?: string;
  textColor?: string;
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

const competitionColor = (competition: string): string => {
  const c = competition.toLowerCase();
  if (c.includes('nse')) return '#16a34a';
  if (c.includes('nuel varsity')) return '#7c3aed';
  if (c.includes('nuel')) return '#2563eb';
  return '#4f46e5';
};

const competitionBg = (competition: string): string => {
  const c = competition.toLowerCase();
  if (c.includes('nse')) return '#16a34a22';
  if (c.includes('nuel varsity')) return '#7c3aed22';
  if (c.includes('nuel')) return '#2563eb22';
  return '#4f46e522';
};

/** Returns true if the given #rrggbb hex colour is perceptually dark. */
const isHexDark = (hex: string): boolean => {
  const h = hex.replace('#', '');
  if (h.length < 6) return true;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5;
};

const AchievementListSection = ({ achievements, accentColor = '#6366f1', cardColor = '#1e293b', textColor = '#e2e8f0', subtitleStyle, isPremium = false }: AchievementListSectionProps) => {
  const cardIsDark = isHexDark(cardColor);
  const onCard      = cardIsDark ? '#ffffff' : '#0f172a';
  const onCardMuted = cardIsDark ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.5)';

  if (achievements.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        No achievements to display yet.
      </div>
    );
  }

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      <SectionHeading text="Achievements" accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {achievements.map((a) => (
          <div
            key={a.achievement_id}
            className="rounded-xl p-5 border flex flex-col gap-2"
            style={{ backgroundColor: cardColor, borderColor: `${competitionColor(a.competition)}44` }}
          >
            <div className="flex items-center justify-between">
              <span
                className="text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wide"
                style={{
                  backgroundColor: competitionBg(a.competition),
                  color: competitionColor(a.competition),
                }}
              >
                {a.competition}
              </span>
              {a.game_name && (
                <span className="inline-flex items-center gap-1 text-xs" style={{ color: onCardMuted }}>
                  {a.game_image_url && (
                    <img src={a.game_image_url} alt={a.game_name} className="w-4 h-4 rounded object-contain shrink-0" />
                  )}
                  {a.game_name}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <svg className="w-6 h-6 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: accentColor }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <p className="text-xl font-bold" style={{ color: onCard }}>{a.placement}</p>
                {a.season && (
                  <p className="text-xs" style={{ color: onCardMuted }}>{a.season}</p>
                )}
              </div>
            </div>
            {a.team_name && (
              <p className="text-sm" style={{ color: onCardMuted }}>
                {a.team_id ? (
                  <Link
                    to={`/team/${a.team_id}`}
                    className="hover:underline underline-offset-2 inline-flex items-center gap-1"
                    style={{ color: accentColor }}
                  >
                    {a.team_name}
                    <svg className="w-3 h-3 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                    </svg>
                  </Link>
                ) : a.team_name}
              </p>
            )}
            {a.link_url && (
              <a
                href={a.link_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs mt-1 hover:underline"
                style={{ color: accentColor }}
              >
                View details →
              </a>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default AchievementListSection;
