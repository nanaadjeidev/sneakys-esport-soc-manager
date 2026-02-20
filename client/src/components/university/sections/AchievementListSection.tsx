import { PublicAchievement } from '../../../types/universityProfile';

interface AchievementListSectionProps {
  achievements: PublicAchievement[];
  accentColor?: string;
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

const AchievementListSection = ({ achievements, accentColor = '#6366f1' }: AchievementListSectionProps) => {
  if (achievements.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        No achievements to display yet.
      </div>
    );
  }

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      <h2 className="text-3xl font-bold text-white mb-8">Achievements</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {achievements.map((a) => (
          <div
            key={a.achievement_id}
            className="rounded-xl p-5 border flex flex-col gap-2"
            style={{ backgroundColor: '#1e293b', borderColor: `${competitionColor(a.competition)}44` }}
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
                <span className="inline-flex items-center gap-1 text-xs text-gray-400">
                  {a.game_image_url && (
                    <img src={a.game_image_url} alt={a.game_name} className="w-4 h-4 rounded object-contain shrink-0" />
                  )}
                  {a.game_name}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-2xl">🏆</span>
              <div>
                <p className="text-xl font-bold text-white">{a.placement}</p>
                {a.season && (
                  <p className="text-xs text-gray-400">{a.season}</p>
                )}
              </div>
            </div>
            {a.team_name && (
              <p className="text-sm text-gray-300">{a.team_name}</p>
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
