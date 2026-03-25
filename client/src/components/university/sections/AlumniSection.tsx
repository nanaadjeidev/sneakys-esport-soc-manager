import { PageSection } from '../../../types/universityProfile';
import SectionHeading from './SectionHeading';

interface AlumniEntry {
  name: string;
  role?: string;
  years?: string;
  achievement?: string;
  avatar_url?: string;
  link_url?: string;
}

interface Props {
  section: PageSection;
  accentColor?: string;
  cardColor?: string;
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

const AlumniCard = ({ entry, accentColor, cardColor }: { entry: AlumniEntry; accentColor: string; cardColor: string }) => {
  const initials = entry.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const inner = (
    <div
      className="flex flex-col sm:flex-row items-center sm:items-start gap-4 p-5 rounded-xl border transition-colors"
      style={{ backgroundColor: cardColor, borderColor: `${accentColor}22` }}
    >
      {entry.avatar_url ? (
        <img src={entry.avatar_url} alt={entry.name} className="w-14 h-14 rounded-full object-cover shrink-0" style={{ outline: `2px solid ${accentColor}33` }} />
      ) : (
        <div className="w-14 h-14 rounded-full shrink-0 flex items-center justify-center text-base font-bold"
          style={{ backgroundColor: `${accentColor}22`, color: accentColor }}>
          {initials || '?'}
        </div>
      )}
      <div className="flex-1 min-w-0 text-center sm:text-left">
        <p className="font-semibold text-base" style={{ color: 'rgba(255,255,255,0.95)' }}>{entry.name}</p>
        {entry.role && <p className="text-sm mt-0.5" style={{ color: accentColor }}>{entry.role}</p>}
        {entry.years && <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.4)' }}>{entry.years}</p>}
        {entry.achievement && <p className="text-xs mt-2 leading-relaxed" style={{ color: 'rgba(255,255,255,0.6)' }}>{entry.achievement}</p>}
      </div>
    </div>
  );

  if (entry.link_url) {
    const safe = entry.link_url.startsWith('http://') || entry.link_url.startsWith('https://') ? entry.link_url : '#';
    return <a href={safe} target="_blank" rel="noopener noreferrer" className="block hover:opacity-90 transition-opacity">{inner}</a>;
  }
  return inner;
};

const AlumniSection = ({ section, accentColor = '#6366f1', cardColor = 'rgba(255,255,255,0.05)', subtitleStyle, isPremium = false }: Props) => {
  const title = (section.config?.title as string) || 'Alumni';
  const entries: AlumniEntry[] = (section.config?.entries as AlumniEntry[]) || [];

  if (entries.length === 0) return null;

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      <SectionHeading text={title} accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} className="mb-8" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {entries.map((entry, i) => (
          <AlumniCard key={i} entry={entry} accentColor={accentColor} cardColor={cardColor} />
        ))}
      </div>
    </div>
  );
};

export default AlumniSection;
