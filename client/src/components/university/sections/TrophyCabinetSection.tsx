import { PageSection } from '../../../types/universityProfile';
import SectionHeading from './SectionHeading';
import { PublicAchievement } from '../../../types/universityProfile';

interface Props {
  section: PageSection;
  achievements: PublicAchievement[];
  accentColor?: string;
  cardColor?: string;
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

const PLACEMENT_STYLE: Record<string, { icon: string; color: string }> = {
  '1st': { icon: '1', color: '#FFD700' },
  '2nd': { icon: '2', color: '#C0C0C0' },
  '3rd': { icon: '3', color: '#CD7F32' },
};

function getPlacementStyle(placement: string): { icon: string; color: string } {
  const key = Object.keys(PLACEMENT_STYLE).find(k => placement.toLowerCase().includes(k.toLowerCase()));
  if (key) return PLACEMENT_STYLE[key];
  return { icon: placement.charAt(0).toUpperCase(), color: '#6366f1' };
}

const TrophyCabinetSection = ({
  section,
  achievements,
  accentColor = '#6366f1',
  cardColor = 'rgba(255,255,255,0.05)',
  subtitleStyle,
  isPremium = false,
}: Props) => {
  const title = (section.config?.title as string) || 'Trophy Cabinet';
  const limit = Math.min(parseInt((section.config?.limit as string) || '12', 10) || 12, 50);
  const selectedIds = (section.config?.selected_achievements as number[]) || [];

  const filtered = selectedIds.length > 0
    ? achievements.filter(a => selectedIds.includes(a.achievement_id))
    : achievements.filter(a => a.is_visible !== false);
  const displayed = filtered.slice(0, limit);

  if (displayed.length === 0) return null;

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      <SectionHeading text={title} accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} className="mb-8" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {displayed.map(a => {
          const ps = getPlacementStyle(a.placement);
          return (
            <div
              key={a.achievement_id}
              className="flex gap-4 items-start p-4 rounded-xl border"
              style={{ backgroundColor: cardColor, borderColor: `${ps.color}33` }}
            >
              {/* Trophy badge */}
              <div
                className="w-12 h-12 rounded-full shrink-0 flex items-center justify-center text-lg font-bold"
                style={{ backgroundColor: `${ps.color}22`, color: ps.color, border: `2px solid ${ps.color}55` }}
              >
                {a.game_image_url ? (
                  <img src={a.game_image_url} alt={a.game_name || ''} className="w-7 h-7 object-cover rounded-full" />
                ) : (
                  <span>{ps.icon}</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold leading-tight mb-0.5" style={{ color: ps.color }}>{a.placement}</p>
                <p className="text-sm font-semibold leading-snug" style={{ color: 'rgba(255,255,255,0.9)' }}>{a.competition}</p>
                {a.game_name && <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.5)' }}>{a.game_name}</p>}
                {a.season && <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.4)' }}>{a.season}</p>}
                {a.team_name && <p className="text-xs mt-1 truncate" style={{ color: 'rgba(255,255,255,0.4)' }}>{a.team_name}</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default TrophyCabinetSection;
