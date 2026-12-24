import { useState, useEffect } from 'react';
import { useDialog } from '../../../contexts/DialogContext';
import homeTheme from '../../../config/homeTheme';
import EventModal from './EventModal';
import { EventPayload } from '../../../types/universityProfile';
import PremiumBadge from '../../shared/PremiumBadge';
import {
  getPageEvents,
  createPageEvent,
  updatePageEvent,
  deletePageEvent,
  PageEvent,
} from '../../../services/committeePageService';
import {
  getDiscordStatus,
  getDiscordEvents,
  importDiscordEvent,
} from '../../../services/committeeService';
import { getGames } from '../../../services/publicService';

interface Props { uniId: number; }

interface DiscordScheduledEvent {
  id: string;
  name: string;
  description: string | null;
  start_time: string | null;
  end_time: string | null;
  status: number;
  location: string | null;
  user_count: number;
}

interface TrialEvent {
  event_id: number;
  title: string;
  status: string;
  event_date: string;
  game_id: number;
  game_name: string;
}

interface Game {
  game_id: number;
  game_name: string;
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const DiscordIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" style={{ color: '#5865F2', flexShrink: 0 }}>
    <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286z" />
  </svg>
);

const EventsManager = ({ uniId }: Props) => {
  const dialog = useDialog();
  const [events, setEvents] = useState<PageEvent[]>([]);
  const [trialEvents, setTrialEvents] = useState<TrialEvent[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<PageEvent | null>(null);
  const [error, setError] = useState('');

  // Discord features
  const [guildLinked, setGuildLinked] = useState(false);
  const [createDiscordEvent, setCreateDiscordEvent] = useState(false);
  const [discordEventSync, setDiscordEventSync] = useState(false);

  // Import from Discord
  const [showImportModal, setShowImportModal] = useState(false);
  const [discordEvents, setDiscordEvents] = useState<DiscordScheduledEvent[]>([]);
  const [loadingDiscordEvents, setLoadingDiscordEvents] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [importError, setImportError] = useState('');

  useEffect(() => {
    Promise.all([
      getPageEvents(uniId),
      getGames().catch(() => ({ games: [] })),
      getDiscordStatus(uniId).catch(() => ({ linked: false, guild_id: null, guild_name: null, guild_icon: null })),
    ]).then(([ev, gm, ds]) => {
      setEvents(ev.events || []);
      setTrialEvents((ev as any).trial_events || []);
      setGames(gm.games || []);
      setGuildLinked(!!ds.linked);
    }).finally(() => setIsLoading(false));
  }, [uniId]);

  const handleSave = async (data: EventPayload) => {
    const payload = {
      ...data,
      ...(editing ? { discord_event_sync: discordEventSync } : { create_discord_event: createDiscordEvent }),
    };
    try {
      if (editing) {
        const json = await updatePageEvent(uniId, editing.event_id, payload as any);
        if ((json as any).event) {
          setEvents(prev => prev.map(e => e.event_id === editing.event_id ? (json as any).event : e));
        } else {
          // Manual fallback if backend doesn't return full event object
          setEvents(prev => prev.map(e => e.event_id === editing.event_id ? { ...e, ...data } as PageEvent : e));
        }
      } else {
        const json = await createPageEvent(uniId, payload as any);
        setEvents(prev => [(json as any).event, ...prev]);
      }
      setShowModal(false);
      setEditing(null);
      setCreateDiscordEvent(false);
      setDiscordEventSync(false);
      setError('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    }
  };

  const handleDelete = async (id: number) => {
    if (!await dialog.confirm({ message: 'Delete this event?', variant: 'danger' })) return;
    try {
      await deletePageEvent(uniId, id);
      setEvents(prev => prev.filter(e => e.event_id !== id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const handleOpenImport = async () => {
    setShowImportModal(true);
    setImportError('');
    setLoadingDiscordEvents(true);
    try {
      const data = await getDiscordEvents(uniId);
      setDiscordEvents((data.events || []) as unknown as DiscordScheduledEvent[]);
    } catch (err: unknown) {
      setImportError(err instanceof Error ? err.message : 'Failed to fetch Discord events');
    } finally {
      setLoadingDiscordEvents(false);
    }
  };

  const handleImportEvent = async (discordEventId: string) => {
    setImportingId(discordEventId);
    setImportError('');
    try {
      const data = await importDiscordEvent(uniId, discordEventId);
      if ((data as any).event) {
        setEvents(prev => [(data as any).event, ...prev]);
      }
      setDiscordEvents(prev => prev.filter(e => e.id !== discordEventId));
    } catch (err: unknown) {
      setImportError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImportingId(null);
    }
  };

  if (isLoading) return <div className="text-center py-8" style={{ color: homeTheme.text.muted }}>Loading...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>Events</h2>
        <div className="flex items-center gap-2">
          {guildLinked && (
            <button
              onClick={handleOpenImport}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium"
              style={{ backgroundColor: '#5865F222', color: '#5865F2' }}
            >
              <DiscordIcon size={14} />
              Import from Discord
            </button>
          )}
          <button
            onClick={() => { setEditing(null); setCreateDiscordEvent(false); setShowModal(true); }}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ backgroundColor: homeTheme.accents.primary }}
          >
            + Add Event
          </button>
        </div>
      </div>
      {error && (
        <div className="border border-red-500 bg-red-500/10 rounded p-3 flex gap-2 text-red-400 text-sm mb-4">
          {error.toLowerCase().includes('premium') && <PremiumBadge variant="uni" size={12} />}
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
          <span>{error}</span>
        </div>
      )}

      {events.length > 0 ? (
        <div className="space-y-3 mb-6">
          {events.map((ev: PageEvent) => (
            <div key={ev.event_id} className="flex items-center gap-4 p-4 rounded-xl border"
              style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}22` }}>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-sm truncate" style={{ color: homeTheme.text.primary }}>{ev.title}</p>
                  {ev.discord_event_id && (
                    <span title="Linked to Discord event" className="shrink-0">
                      <DiscordIcon size={12} />
                    </span>
                  )}
                </div>
                <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                  {formatDate(ev.event_date)}{ev.location ? ` · ${ev.location}` : ''}
                </p>
              </div>
              {!ev.is_visible && (
                <span className="text-xs px-2 py-0.5 rounded-full shrink-0" style={{ backgroundColor: '#64748b22', color: '#94a3b8' }}>Hidden</span>
              )}
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={() => { setEditing(ev); setDiscordEventSync(ev.discord_event_sync || false); setShowModal(true); }}
                  className="text-xs px-3 py-1 rounded-lg"
                  style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                >
                  Edit
                </button>
                <button
                  onClick={() => handleDelete(ev.event_id)}
                  className="text-xs px-3 py-1 rounded-lg"
                  style={{ backgroundColor: '#ef444422', color: '#ef4444' }}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm mb-6" style={{ color: homeTheme.text.muted }}>No manual events yet.</p>
      )}

      {/* Trial sessions (read-only) */}
      {trialEvents.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold mb-3" style={{ color: homeTheme.text.secondary }}>
            Open Trial Sessions (auto-synced)
          </h3>
          <div className="space-y-2">
            {trialEvents.map((t: TrialEvent) => (
              <div key={t.event_id} className="flex items-center gap-3 p-3 rounded-lg border"
                style={{ backgroundColor: homeTheme.background.primary, borderColor: '#8b5cf622' }}>
                <span className="text-xs px-2 py-0.5 rounded-full font-medium shrink-0"
                  style={{ backgroundColor: '#8b5cf622', color: '#8b5cf6' }}>Tryout</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: homeTheme.text.primary }}>{t.title}</p>
                  <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                    Status: {t.status} · {formatDate(t.event_date)}
                  </p>
                </div>
                <span className="text-xs shrink-0" style={{ color: homeTheme.text.muted }}>Auto</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {showModal && (
        <EventModal
          initial={editing ? {
            title: editing.title,
            description: editing.description,
            event_date: editing.event_date,
            end_date: editing.end_date,
            location: editing.location,
            game_id: editing.game_id,
            event_type: editing.event_type,
            link_url: editing.link_url,
            is_visible: editing.is_visible,
            discord_event_sync: editing.discord_event_sync
          } : undefined}
          games={games}
          onSave={handleSave}
          onClose={() => { setShowModal(false); setEditing(null); setCreateDiscordEvent(false); setDiscordEventSync(false); }}
          discordSlot={guildLinked ? (
            editing ? (
              editing.discord_event_id ? (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={discordEventSync}
                    onChange={e => setDiscordEventSync(e.target.checked)}
                  />
                  <DiscordIcon size={14} />
                  <span className="text-sm" style={{ color: '#5865F2' }}>Sync changes to Discord event</span>
                </label>
              ) : null
            ) : (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createDiscordEvent}
                  onChange={e => setCreateDiscordEvent(e.target.checked)}
                />
                <DiscordIcon size={14} />
                <span className="text-sm" style={{ color: '#5865F2' }}>Create Discord scheduled event</span>
              </label>
            )
          ) : null}
        />
      )}

      {/* Import from Discord modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl p-6 space-y-4 max-h-[80vh] flex flex-col" style={{ backgroundColor: homeTheme.background.secondary }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DiscordIcon size={18} />
                <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>Import from Discord</h3>
              </div>
              <button onClick={() => setShowImportModal(false)} className="text-xl" style={{ color: homeTheme.text.muted }}>×</button>
            </div>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>
              Select a Discord scheduled event to import as a website event.
            </p>
            {importError && (
              <p className="text-sm p-3 rounded-lg" style={{ backgroundColor: '#dc262622', color: '#fca5a5' }}>{importError}</p>
            )}
            <div className="flex-1 overflow-y-auto space-y-2 min-h-0">
              {loadingDiscordEvents ? (
                <p className="text-sm" style={{ color: homeTheme.text.muted }}>Loading events...</p>
              ) : discordEvents.length === 0 ? (
                <p className="text-sm" style={{ color: homeTheme.text.muted }}>No upcoming Discord scheduled events found.</p>
              ) : (
                discordEvents.map((de) => (
                  <div key={de.id} className="flex items-center gap-3 p-3 rounded-lg border"
                    style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}22` }}>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm" style={{ color: homeTheme.text.primary }}>{de.name}</p>
                      <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                        {de.start_time ? formatDate(de.start_time) : 'No date'}
                        {de.location ? ` · ${de.location}` : ''}
                        {de.user_count > 0 ? ` · ${de.user_count} interested` : ''}
                      </p>
                    </div>
                    <button
                      onClick={() => handleImportEvent(de.id)}
                      disabled={importingId === de.id}
                      className="text-xs px-3 py-1 rounded-lg shrink-0 font-medium"
                      style={{ backgroundColor: '#5865F222', color: '#5865F2' }}
                    >
                      {importingId === de.id ? 'Importing...' : 'Import'}
                    </button>
                  </div>
                ))
              )}
            </div>
            <button onClick={() => setShowImportModal(false)} className="w-full px-4 py-2 rounded-lg border text-sm"
              style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default EventsManager;
