import { useState } from 'react';
import { PublicEvent } from '../../../types/universityProfile';
import { GameBadge } from '../../shared/GameBadge';
import * as publicService from '../../../services/publicService';
import SectionHeading from './SectionHeading';

interface EventsFeedSectionProps {
  events: PublicEvent[];
  uniSlug: string;
  accentColor?: string;
  isAuthenticated?: boolean;
  userId?: number;
  isMember?: boolean;
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

function getContrastColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6 && clean.length !== 3) return 'white';
  const expanded = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean;
  const r = parseInt(expanded.slice(0, 2), 16) / 255;
  const g = parseInt(expanded.slice(2, 4), 16) / 255;
  const b = parseInt(expanded.slice(4, 6), 16) / 255;
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance > 0.5 ? '#1e293b' : 'white';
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

const EventsFeedSection = ({
  events,
  uniSlug,
  accentColor = '#6366f1',
  isAuthenticated = false,
  isMember = false,
  subtitleStyle,
  isPremium = false,
}: EventsFeedSectionProps) => {
  const [rsvpStatus, setRsvpStatus] = useState<Record<number, string | null>>({});
  const [rsvpCounts, setRsvpCounts] = useState<Record<number, { going: number; tentative: number }>>({});
  const [rsvpLoading, setRsvpLoading] = useState<Record<number, boolean>>({});

  // Initialise local rsvp state from props
  const getStatus = (event: PublicEvent) => {
    if (event.event_id in rsvpStatus) return rsvpStatus[event.event_id];
    return (event as any).my_rsvp_status ?? null;
  };

  const getGoing = (event: PublicEvent) => {
    if (event.event_id in rsvpCounts) return rsvpCounts[event.event_id].going;
    return (event as any).rsvp_going_count ?? 0;
  };

  const getTentative = (event: PublicEvent) => {
    if (event.event_id in rsvpCounts) return rsvpCounts[event.event_id].tentative;
    return (event as any).rsvp_tentative_count ?? 0;
  };

  const handleRsvp = async (event: PublicEvent, newStatus: 'going' | 'tentative') => {
    const current = getStatus(event);
    const isSame = current === newStatus;
    setRsvpLoading(p => ({ ...p, [event.event_id]: true }));

    try {
      if (isSame) {
        // Un-RSVP
        await publicService.rsvpEvent(uniSlug, event.event_id, null);
        setRsvpStatus(p => ({ ...p, [event.event_id]: null }));
        setRsvpCounts(p => ({
          ...p,
          [event.event_id]: {
            going: newStatus === 'going' ? Math.max(0, getGoing(event) - 1) : getGoing(event),
            tentative: newStatus === 'tentative' ? Math.max(0, getTentative(event) - 1) : getTentative(event),
          },
        }));
      } else {
        // Set or change RSVP
        const prev = getStatus(event);
        await publicService.rsvpEvent(uniSlug, event.event_id, newStatus);
        setRsvpStatus(p => ({ ...p, [event.event_id]: newStatus }));
        setRsvpCounts(p => ({
          ...p,
          [event.event_id]: {
            going: newStatus === 'going'
              ? getGoing(event) + 1
              : prev === 'going' ? Math.max(0, getGoing(event) - 1) : getGoing(event),
            tentative: newStatus === 'tentative'
              ? getTentative(event) + 1
              : prev === 'tentative' ? Math.max(0, getTentative(event) - 1) : getTentative(event),
          },
        }));
      }
    } catch {
      // Non-fatal
    } finally {
      setRsvpLoading(p => ({ ...p, [event.event_id]: false }));
    }
  };

  if (events.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        No upcoming events.
      </div>
    );
  }

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      <SectionHeading text="Upcoming Events" accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} />
      <div className="flex flex-col gap-4">
        {events.slice(0, 6).map((event) => {
          const badge = eventTypeBadge(event.event_type);
          const trialLink = event.is_trial && event.game_slug
            ? `/university/${uniSlug}/${event.game_slug}/trials`
            : event.link_url || null;

          const isFuture = new Date(event.event_date) > new Date();
          const myStatus = getStatus(event);
          const goingCount = getGoing(event);
          const tentativeCount = getTentative(event);
          const loading = rsvpLoading[event.event_id] || false;

          return (
            <div
              key={`${event.is_trial ? 'trial' : 'event'}-${event.event_id}`}
              className="rounded-xl border overflow-hidden flex flex-col sm:flex-row sm:items-stretch"
              style={{ backgroundColor: '#1e293b', borderColor: `${accentColor}22` }}
            >
              {/* Banner image - left strip on desktop, top strip on mobile */}
              {event.banner_image_url && (
                <div
                  className="w-full sm:w-40 sm:shrink-0 h-36 sm:h-auto bg-cover bg-center"
                  style={{ backgroundImage: `url(${event.banner_image_url})` }}
                  aria-hidden="true"
                />
              )}

              {/* Content + actions */}
              <div className="flex-1 flex flex-col sm:flex-row sm:items-start gap-4 p-5">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span
                      className="text-xs font-bold px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: badge.bg, color: badge.color }}
                    >
                      {badge.label}
                    </span>
                    {event.game_name && (
                      <GameBadge
                        game={{ game_id: event.game_id!, game_name: event.game_name, image_url: event.game_image_url }}
                        size="xs"
                        className="text-gray-400"
                      />
                    )}
                    {!event.is_trial && (goingCount > 0 || tentativeCount > 0) && (
                      <span className="text-xs text-gray-400">
                        {goingCount > 0 && `${goingCount} going`}
                        {goingCount > 0 && tentativeCount > 0 && ' · '}
                        {tentativeCount > 0 && `${tentativeCount} interested`}
                      </span>
                    )}
                  </div>
                  <h4 className="font-semibold text-white text-lg">{event.title}</h4>
                  {event.description && (
                    <p className="text-sm text-gray-400 mt-1 line-clamp-2">{event.description}</p>
                  )}
                  <div className="flex flex-wrap gap-3 mt-2 text-xs text-gray-400">
                    <span>{formatDate(event.event_date)}</span>
                    {event.location && <span>{event.location}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  {/* RSVP buttons for future non-trial events when authenticated */}
                  {isAuthenticated && !event.is_trial && isFuture && (
                    event.is_members_only && !isMember ? (
                      <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium min-h-[36px]"
                        style={{ backgroundColor: `${accentColor}11`, color: accentColor }}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                        Members only
                      </span>
                    ) : (
                      <>
                        <button
                          disabled={loading}
                          onClick={() => handleRsvp(event, 'going')}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all min-h-[36px]"
                          style={{
                            backgroundColor: myStatus === 'going' ? accentColor : `${accentColor}22`,
                            color: myStatus === 'going' ? getContrastColor(accentColor) : accentColor,
                            opacity: loading ? 0.6 : 1,
                          }}
                        >
                          Going{goingCount > 0 ? ` (${goingCount})` : ''}
                        </button>
                        <button
                          disabled={loading}
                          onClick={() => handleRsvp(event, 'tentative')}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all min-h-[36px]"
                          style={{
                            backgroundColor: myStatus === 'tentative' ? '#f59e0b' : '#f59e0b22',
                            color: myStatus === 'tentative' ? 'white' : '#f59e0b',
                            opacity: loading ? 0.6 : 1,
                          }}
                        >
                          Interested{tentativeCount > 0 ? ` (${tentativeCount})` : ''}
                        </button>
                      </>
                    )
                  )}

                  {/* Details / sign-up link */}
                  {trialLink && (
                    <a
                      href={trialLink}
                      className="shrink-0 px-4 py-2 rounded-lg text-sm font-semibold text-white transition-opacity hover:opacity-80 min-h-[36px] flex items-center"
                      style={{ backgroundColor: accentColor }}
                    >
                      {event.is_trial ? 'Sign Up' : 'Details'}
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default EventsFeedSection;
