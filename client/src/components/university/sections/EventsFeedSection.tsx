import { PublicEvent } from '../../../types/universityProfile';

interface EventsFeedSectionProps {
  events: PublicEvent[];
  uniSlug: string;
  accentColor?: string;
}

const eventTypeBadge = (type: string): { label: string; color: string; bg: string } => {
  switch (type) {
    case 'tournament': return { label: 'Tournament', color: '#f59e0b', bg: '#f59e0b22' };
    case 'social': return { label: 'Social', color: '#10b981', bg: '#10b98122' };
    case 'tryout':
    case 'trial': return { label: 'Tryout', color: '#8b5cf6', bg: '#8b5cf622' };
    default: return { label: 'Event', color: '#6366f1', bg: '#6366f122' };
  }
};

const formatDate = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

const EventsFeedSection = ({ events, uniSlug, accentColor = '#6366f1' }: EventsFeedSectionProps) => {
  if (events.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        No upcoming events.
      </div>
    );
  }

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      <h2 className="text-3xl font-bold text-white mb-8">Upcoming Events</h2>
      <div className="flex flex-col gap-4">
        {events.slice(0, 6).map((event) => {
          const badge = eventTypeBadge(event.event_type);
          const trialLink = event.is_trial && event.game_slug
            ? `/university/${uniSlug}/${event.game_slug}/trials`
            : event.link_url || null;

          return (
            <div
              key={`${event.is_trial ? 'trial' : 'event'}-${event.event_id}`}
              className="rounded-xl p-5 border flex flex-col sm:flex-row sm:items-center gap-4"
              style={{ backgroundColor: '#1e293b', borderColor: `${accentColor}22` }}
            >
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className="text-xs font-bold px-2 py-0.5 rounded-full"
                    style={{ backgroundColor: badge.bg, color: badge.color }}
                  >
                    {badge.label}
                  </span>
                  {event.game_name && (
                    <span className="text-xs text-gray-400">{event.game_name}</span>
                  )}
                </div>
                <h4 className="font-semibold text-white text-lg">{event.title}</h4>
                {event.description && (
                  <p className="text-sm text-gray-400 mt-1 line-clamp-2">{event.description}</p>
                )}
                <div className="flex flex-wrap gap-3 mt-2 text-xs text-gray-400">
                  <span>📅 {formatDate(event.event_date)}</span>
                  {event.location && <span>📍 {event.location}</span>}
                </div>
              </div>
              {trialLink && (
                <a
                  href={trialLink}
                  className="shrink-0 px-4 py-2 rounded-lg text-sm font-semibold text-white transition-opacity hover:opacity-80"
                  style={{ backgroundColor: accentColor }}
                >
                  {event.is_trial ? 'Sign Up' : 'Details'}
                </a>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default EventsFeedSection;
