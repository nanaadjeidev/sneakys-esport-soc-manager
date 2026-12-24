import { useState, useEffect } from 'react';
import { useDialog } from '../../contexts/DialogContext';
import homeTheme from '../../config/homeTheme';
import { GameBadge, GameSelect } from '../shared/GameBadge';
import type { GameOption } from '../shared/GameBadge';
import * as committeeService from '../../services/committeeService';
import * as publicService from '../../services/publicService';

interface DiscordScheduledEvent {
  id: string;
  name: string;
  description: string | null;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  user_count: number;
}

const DiscordIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" style={{ color: '#5865F2', flexShrink: 0 }}>
    <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286z" />
  </svg>
);

interface Event {
  event_id: number;
  title: string;
  description?: string;
  event_date: string;
  end_date?: string;
  location?: string;
  game_id?: number;
  game_name?: string;
  game_image_url?: string;
  banner_image_url?: string;
  event_type: string;
  link_url?: string;
  is_visible: boolean;
  is_trial?: boolean;
  rsvp_going_count?: number;
  rsvp_tentative_count?: number;
}

interface RsvpUser {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url?: string;
  status: string;
}

interface Reminder {
  reminder_id: number;
  remind_at: string;
  offset_label?: string;
  sent: boolean;
}

interface EventFormState {
  title: string;
  description: string;
  event_date: string;
  end_date: string;
  location: string;
  game_id: string; // stored as string for GameSelect compatibility
  event_type: string;
  link_url: string;
  is_visible: boolean;
  is_members_only: boolean;
  visible_to_outside: boolean;
  create_discord_event: boolean;
  reminders: { hours_before: number; label: string }[];
}

const BLANK_FORM: EventFormState = {
  title: '',
  description: '',
  event_date: '',
  end_date: '',
  location: '',
  game_id: '',
  event_type: 'event',
  link_url: '',
  is_visible: true,
  is_members_only: true,
  visible_to_outside: true,
  create_discord_event: false,
  reminders: [],
};

const EVENT_TYPES = ['event', 'tournament', 'social', 'tryout'];

const formatDateDisplay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const toDatetimeLocal = (iso: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

interface Props {
  uniId: number;
  canManage: boolean;
}

const EventsManagement = ({ uniId, canManage }: Props) => {
  const dialog = useDialog();
  const [events, setEvents] = useState<Event[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [games, setGames] = useState<GameOption[]>([]);

  // Form modal
  const [showForm, setShowForm] = useState(false);
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);
  const [form, setForm] = useState<EventFormState>(BLANK_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSaving, setFormSaving] = useState(false);
  const [isDuplicating, setIsDuplicating] = useState(false);

  // RSVP panel
  const [rsvpEvent, setRsvpEvent] = useState<Event | null>(null);
  const [rsvpGoing, setRsvpGoing] = useState<RsvpUser[]>([]);
  const [rsvpTentative, setRsvpTentative] = useState<RsvpUser[]>([]);
  const [rsvpLoading, setRsvpLoading] = useState(false);

  // Blast modal
  const [blastMessage, setBlastMessage] = useState('');
  const [blasting, setBlasting] = useState(false);
  const [blastFeedback, setBlastFeedback] = useState<string | null>(null);

  // Reminders
  const [reminderSaving, setReminderSaving] = useState(false);

  // Banner image
  const [bannerUploading, setBannerUploading] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Discord import
  const [guildLinked, setGuildLinked] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [discordEvents, setDiscordEvents] = useState<DiscordScheduledEvent[]>([]);
  const [loadingDiscordEvents, setLoadingDiscordEvents] = useState(false);
  const [importError, setImportError] = useState('');
  const [sourceDiscordEventId, setSourceDiscordEventId] = useState<string | null>(null);

  useEffect(() => {
    fetchEvents();
    committeeService.getDiscordStatus(uniId)
      .then(ds => setGuildLinked(!!ds?.linked))
      .catch(() => {});
    publicService.getGames()
      .then(d => setGames(d.games || []))
      .catch(() => {});
  }, [uniId]);

  const fetchEvents = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await committeeService.getEvents(uniId);
      setEvents((data.events as Event[]) || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load events');
    } finally {
      setIsLoading(false);
    }
  };

  const openCreate = () => {
    setEditingEvent(null);
    setIsDuplicating(false);
    setSourceDiscordEventId(null);
    setForm(BLANK_FORM);
    setFormError(null);
    setShowForm(true);
  };

  const handleOpenImport = async () => {
    setShowImportModal(true);
    setImportError('');
    setLoadingDiscordEvents(true);
    try {
      const data = await committeeService.getDiscordEvents(uniId);
      setDiscordEvents((data.events as unknown as DiscordScheduledEvent[]) || []);
    } catch (err: any) {
      setImportError(err.message || 'Failed to fetch Discord events');
    } finally {
      setLoadingDiscordEvents(false);
    }
  };

  const fillFormFromDiscordEvent = (de: DiscordScheduledEvent) => {
    setEditingEvent(null);
    setSourceDiscordEventId(de.id);
    setForm({
      ...BLANK_FORM,
      title: de.name,
      description: de.description || '',
      event_date: de.start_time ? toDatetimeLocal(de.start_time) : '',
      end_date: de.end_time ? toDatetimeLocal(de.end_time) : '',
      location: de.location || '',
    });
    setFormError(null);
    setShowImportModal(false);
    setShowForm(true);
  };

  const openEdit = (ev: Event) => {
    setEditingEvent(ev);
    setIsDuplicating(false);
    setSourceDiscordEventId(null);
    setForm({
      title: ev.title,
      description: ev.description || '',
      event_date: toDatetimeLocal(ev.event_date),
      end_date: ev.end_date ? toDatetimeLocal(ev.end_date) : '',
      location: ev.location || '',
      game_id: ev.game_id ? String(ev.game_id) : '',
      event_type: ev.event_type,
      link_url: ev.link_url || '',
      is_visible: ev.is_visible,
      is_members_only: (ev as any).is_members_only ?? true,
      visible_to_outside: (ev as any).visible_to_outside ?? true,
      create_discord_event: false,
      reminders: [],
    });
    setFormError(null);
    setShowForm(true);
  };

  const openDuplicate = (ev: Event) => {
    setEditingEvent(null);
    setIsDuplicating(true);
    setSourceDiscordEventId(null);
    setForm({
      title: `${ev.title} (Copy)`,
      description: ev.description || '',
      event_date: '',
      end_date: '',
      location: ev.location || '',
      game_id: ev.game_id ? String(ev.game_id) : '',
      event_type: ev.event_type,
      link_url: ev.link_url || '',
      is_visible: ev.is_visible,
      is_members_only: (ev as any).is_members_only ?? true,
      visible_to_outside: (ev as any).visible_to_outside ?? true,
      create_discord_event: false,
      reminders: [],
    });
    setFormError(null);
    setShowForm(true);
  };

  const saveEvent = async () => {
    if (!form.title.trim()) { setFormError('Title is required'); return; }
    if (!form.event_date) { setFormError('Event date is required'); return; }
    setFormSaving(true);
    setFormError(null);

    const payload: Record<string, unknown> = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      event_date: new Date(form.event_date).toISOString(),
      end_date: form.end_date ? new Date(form.end_date).toISOString() : null,
      location: form.location.trim() || null,
      game_id: form.game_id ? parseInt(form.game_id) : null,
      event_type: form.event_type,
      link_url: form.link_url.trim() || null,
      is_visible: form.is_visible,
      is_members_only: form.is_members_only,
      visible_to_outside: form.visible_to_outside,
      create_discord_event: !sourceDiscordEventId && form.create_discord_event,
      ...(sourceDiscordEventId ? { source_discord_event_id: sourceDiscordEventId } : {}),
    };

    try {
      let eventId: number | undefined;

      if (editingEvent) {
        await committeeService.updateEvent(uniId, editingEvent.event_id, payload);
        eventId = editingEvent.event_id;
      } else {
        const data = await committeeService.createEvent(uniId, payload);
        eventId = data.event?.event_id;
      }

      // Save reminders if any
      if (form.reminders.length > 0 && eventId) {
        await committeeService.addEventReminders(uniId, eventId, form.reminders);
      }

      setShowForm(false);
      setSourceDiscordEventId(null);
      fetchEvents();
    } catch (err: any) {
      setFormError(err.message || 'Failed to save event');
    } finally {
      setFormSaving(false);
    }
  };

  const deleteEvent = async (ev: Event) => {
    if (!await dialog.confirm({ message: `Delete "${ev.title}"?`, variant: 'danger' })) return;
    try {
      await committeeService.deleteEvent(uniId, ev.event_id);
      fetchEvents();
    } catch {
      // Non-critical display error handled by fetchEvents refresh
    }
  };

  const openRsvps = async (ev: Event) => {
    setRsvpEvent(ev);
    setBlastMessage('');
    setBlastFeedback(null);
    setRsvpLoading(true);
    try {
      const data = await committeeService.getEventRsvps(uniId, ev.event_id);
      setRsvpGoing((data.going as RsvpUser[]) || []);
      setRsvpTentative((data.tentative as RsvpUser[]) || []);
    } catch {
      // Non-critical
    } finally {
      setRsvpLoading(false);
    }
  };

  const sendBlast = async () => {
    if (!blastMessage.trim() || !rsvpEvent) return;
    setBlasting(true);
    setBlastFeedback(null);
    try {
      const data = await committeeService.sendEventBlast(uniId, rsvpEvent.event_id, blastMessage.trim());
      setBlastFeedback(`Sent to ${data.recipients} attendees.`);
      setBlastMessage('');
    } catch (err: any) {
      setBlastFeedback(err.message || 'Failed to send blast');
    } finally {
      setBlasting(false);
    }
  };

  const addReminderPreset = (hours: number, label: string) => {
    setForm(f => ({
      ...f,
      reminders: [...f.reminders.filter(r => r.hours_before !== hours), { hours_before: hours, label }],
    }));
  };

  const removeReminder = (hours: number) => {
    setForm(f => ({ ...f, reminders: f.reminders.filter(r => r.hours_before !== hours) }));
  };

  const uploadBanner = async (file: File) => {
    if (!editingEvent) return;
    setBannerUploading(true);
    setBannerError(null);
    try {
      const data = await committeeService.uploadEventBanner(uniId, editingEvent.event_id, file);
      const updated = { ...editingEvent, banner_image_url: data.banner_image_url };
      setEditingEvent(updated);
      setEvents(evs => evs.map(e => e.event_id === updated.event_id ? updated : e));
    } catch (err: any) {
      setBannerError(err.message || 'Upload failed');
    } finally {
      setBannerUploading(false);
    }
  };

  const removeBanner = async () => {
    if (!editingEvent) return;
    setBannerUploading(true);
    setBannerError(null);
    try {
      await committeeService.removeEventBanner(uniId, editingEvent.event_id);
      const updated = { ...editingEvent, banner_image_url: undefined };
      setEditingEvent(updated);
      setEvents(evs => evs.map(e => e.event_id === updated.event_id ? updated : e));
    } catch (err: any) {
      setBannerError(err.message || 'Failed to remove banner');
    } finally {
      setBannerUploading(false);
    }
  };

  if (isLoading) return (
    <div className="p-6 text-center" style={{ color: homeTheme.text.muted }}>Loading events...</div>
  );

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <h2 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>Events</h2>
        {canManage && (
          <div className="flex items-center gap-2 flex-wrap">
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
              data-walkthrough="events-create-btn"
              onClick={openCreate}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
              style={{ backgroundColor: homeTheme.accents.primary, color: 'white' }}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Create Event
            </button>
          </div>
        )}
      </div>

      {error && <p className="text-sm mb-4" style={{ color: '#f87171' }}>{error}</p>}

      {/* Events table */}
      {events.length === 0 ? (
        <div className="text-center py-12 rounded-xl border" style={{ borderColor: `${homeTheme.accents.primary}22`, color: homeTheme.text.muted }}>
          No events yet.
        </div>
      ) : (
        <div className="rounded-xl border overflow-hidden" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr style={{ backgroundColor: `${homeTheme.accents.primary}11`, borderBottom: `1px solid ${homeTheme.accents.primary}22` }}>
                  {['Title', 'Game', 'Date', 'Type', 'RSVPs', 'Visible', 'Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left font-semibold" style={{ color: homeTheme.text.secondary }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {events.map(ev => (
                  <tr key={ev.event_id} style={{ borderBottom: `1px solid ${homeTheme.accents.primary}11` }}>
                    <td className="px-4 py-3 font-medium" style={{ color: homeTheme.text.primary }}>{ev.title}</td>
                    <td className="px-4 py-3">
                      {ev.game_name ? (
                        <GameBadge
                          game={{ game_id: ev.game_id!, game_name: ev.game_name, image_url: ev.game_image_url }}
                          size="xs"
                          className="text-gray-300"
                        />
                      ) : (
                        <span style={{ color: homeTheme.text.muted }}>-</span>
                      )}
                    </td>
                    <td className="px-4 py-3" style={{ color: homeTheme.text.secondary }}>{formatDateDisplay(ev.event_date)}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold" style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}>
                        {ev.is_trial ? 'Trial' : ev.event_type}
                      </span>
                    </td>
                    <td className="px-4 py-3" style={{ color: homeTheme.text.secondary }}>
                      {ev.is_trial ? '-' : (
                        <span className="text-xs">
                          {ev.rsvp_going_count ?? 0} going · {ev.rsvp_tentative_count ?? 0} interested
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs" style={{ color: ev.is_visible ? '#4ade80' : '#f87171' }}>
                        {ev.is_visible ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        {!ev.is_trial && canManage && (
                          <>
                            <button onClick={() => openRsvps(ev)} className="text-xs px-2 py-1 rounded transition-all" style={{ color: homeTheme.accents.primary, backgroundColor: `${homeTheme.accents.primary}11` }}>
                              RSVPs
                            </button>
                            <button onClick={() => openEdit(ev)} className="text-xs px-2 py-1 rounded transition-all" style={{ color: homeTheme.text.secondary, backgroundColor: `${homeTheme.accents.primary}11` }}>
                              Edit
                            </button>
                            <button onClick={() => openDuplicate(ev)} className="text-xs px-2 py-1 rounded transition-all" style={{ color: homeTheme.accents.primary, backgroundColor: `${homeTheme.accents.primary}11` }}>
                              Duplicate
                            </button>
                            <button onClick={() => deleteEvent(ev)} className="text-xs px-2 py-1 rounded transition-all" style={{ color: '#f87171', backgroundColor: '#ef444411' }}>
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Event Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.7)' }}>
          <div data-walkthrough="events-modal" className="w-full max-w-lg rounded-2xl overflow-y-auto max-h-[90vh]" style={{ backgroundColor: homeTheme.background.secondary, border: `1px solid ${homeTheme.accents.primary}33` }}>
            <div className="p-6">
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
                  {editingEvent ? 'Edit Event' : isDuplicating ? 'Duplicate Event' : 'Create Event'}
                </h3>
                <button onClick={() => setShowForm(false)} style={{ color: homeTheme.text.muted }}>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="space-y-4">
                {/* Title */}
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Title *</label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none"
                    style={{ backgroundColor: `${homeTheme.accents.primary}11`, border: `1px solid ${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                    placeholder="Event title"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Description</label>
                  <textarea
                    value={form.description}
                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    rows={3}
                    className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none resize-none"
                    style={{ backgroundColor: `${homeTheme.accents.primary}11`, border: `1px solid ${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                    placeholder="Optional description"
                  />
                </div>

                {/* Dates */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Start Date & Time *</label>
                    <input
                      type="datetime-local"
                      value={form.event_date}
                      onChange={e => setForm(f => ({ ...f, event_date: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none"
                      style={{ backgroundColor: `${homeTheme.accents.primary}11`, border: `1px solid ${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.secondary }}>End Date & Time</label>
                    <input
                      type="datetime-local"
                      value={form.end_date}
                      onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none"
                      style={{ backgroundColor: `${homeTheme.accents.primary}11`, border: `1px solid ${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                    />
                  </div>
                </div>

                {/* Game */}
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Game (optional)</label>
                  <GameSelect
                    games={games}
                    value={form.game_id}
                    onChange={v => setForm(f => ({ ...f, game_id: v }))}
                    placeholder="No specific game"
                    style={{
                      '--gs-bg': homeTheme.background.primary,
                      '--gs-border': `${homeTheme.accents.primary}33`,
                      '--gs-text': homeTheme.text.primary,
                      '--gs-muted': homeTheme.text.muted,
                    } as React.CSSProperties}
                  />
                </div>

                {/* Location + type */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Location</label>
                    <input
                      type="text"
                      value={form.location}
                      onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none"
                      style={{ backgroundColor: `${homeTheme.accents.primary}11`, border: `1px solid ${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                      placeholder="Optional"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Event Type</label>
                    <select
                      value={form.event_type}
                      onChange={e => setForm(f => ({ ...f, event_type: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none"
                      style={{ backgroundColor: `${homeTheme.accents.primary}11`, border: `1px solid ${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                    >
                      {EVENT_TYPES.map(t => <option key={t} value={t} style={{ backgroundColor: homeTheme.background.secondary, color: homeTheme.text.primary }}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
                    </select>
                  </div>
                </div>

                {/* Link URL */}
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Link URL</label>
                  <input
                    type="url"
                    value={form.link_url}
                    onChange={e => setForm(f => ({ ...f, link_url: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none"
                    style={{ backgroundColor: `${homeTheme.accents.primary}11`, border: `1px solid ${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                    placeholder="Optional"
                  />
                </div>

                {/* Discord source banner */}
                {sourceDiscordEventId && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm"
                    style={{ backgroundColor: '#5865F222', color: '#5865F2' }}>
                    <DiscordIcon size={14} />
                    <span>Imported from Discord event, will be linked automatically</span>
                  </div>
                )}

                {/* Visibility + Discord */}
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_visible}
                      onChange={e => setForm(f => ({ ...f, is_visible: e.target.checked }))}
                      className="w-4 h-4"
                    />
                    <span className="text-sm" style={{ color: homeTheme.text.secondary }}>Visible to public</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_members_only}
                      onChange={e => setForm(f => ({ ...f, is_members_only: e.target.checked }))}
                      className="w-4 h-4"
                    />
                    <span className="text-sm" style={{ color: homeTheme.text.secondary }}>Society members only (RSVP)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.visible_to_outside}
                      onChange={e => setForm(f => ({ ...f, visible_to_outside: e.target.checked }))}
                      className="w-4 h-4"
                    />
                    <span className="text-sm" style={{ color: homeTheme.text.secondary }}>Visible to outside members</span>
                  </label>
                  {!editingEvent && !sourceDiscordEventId && (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.create_discord_event}
                        onChange={e => setForm(f => ({ ...f, create_discord_event: e.target.checked }))}
                        className="w-4 h-4"
                      />
                      <span className="text-sm" style={{ color: homeTheme.text.secondary }}>Publish as Discord scheduled event</span>
                    </label>
                  )}
                </div>

                {/* Reminders (only when creating) */}
                {!editingEvent && (
                  <div>
                    <label className="block text-xs font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Send reminders</label>
                    <div className="flex flex-wrap gap-2">
                      {[{ hours: 24, label: '24h before' }, { hours: 1, label: '1h before' }].map(preset => {
                        const active = form.reminders.some(r => r.hours_before === preset.hours);
                        return (
                          <button
                            key={preset.hours}
                            type="button"
                            onClick={() => active ? removeReminder(preset.hours) : addReminderPreset(preset.hours, preset.label)}
                            className="px-3 py-1 rounded-full text-xs font-medium transition-all"
                            style={{
                              backgroundColor: active ? homeTheme.accents.primary : `${homeTheme.accents.primary}11`,
                              color: active ? 'white' : homeTheme.accents.primary,
                            }}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Banner Image - only available when editing an existing event */}
                {editingEvent && (
                  <div>
                    <label className="block text-xs font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Event Banner Image</label>
                    {editingEvent.banner_image_url ? (
                      <div className="relative rounded-lg overflow-hidden mb-2" style={{ height: '120px' }}>
                        <img
                          src={editingEvent.banner_image_url}
                          alt="Event banner"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={removeBanner}
                          disabled={bannerUploading}
                          className="absolute top-2 right-2 flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-all"
                          style={{ backgroundColor: 'rgba(239,68,68,0.85)', color: 'white' }}
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                          Remove
                        </button>
                      </div>
                    ) : (
                      <label
                        className="flex flex-col items-center justify-center w-full rounded-lg border-2 border-dashed cursor-pointer transition-all"
                        style={{ borderColor: `${homeTheme.accents.primary}44`, backgroundColor: `${homeTheme.accents.primary}08`, height: '80px' }}
                      >
                        <input
                          type="file"
                          accept="image/jpeg,image/jpg,image/png,image/webp"
                          className="hidden"
                          onChange={e => { const f = e.target.files?.[0]; if (f) uploadBanner(f); e.target.value = ''; }}
                          disabled={bannerUploading}
                        />
                        {bannerUploading ? (
                          <span className="text-xs" style={{ color: homeTheme.text.muted }}>Uploading...</span>
                        ) : (
                          <>
                            <svg className="w-5 h-5 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.accents.primary }}>
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                            <span className="text-xs" style={{ color: homeTheme.text.muted }}>Click to upload banner (jpg, png, webp - max 5MB)</span>
                          </>
                        )}
                      </label>
                    )}
                    {bannerError && <p className="text-xs mt-1" style={{ color: '#f87171' }}>{bannerError}</p>}
                  </div>
                )}

                {formError && <p className="text-sm" style={{ color: '#f87171' }}>{formError}</p>}

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    onClick={() => setShowForm(false)}
                    className="px-4 py-2 rounded-lg text-sm transition-all"
                    style={{ color: homeTheme.text.secondary, backgroundColor: `${homeTheme.accents.primary}11` }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={saveEvent}
                    disabled={formSaving}
                    className="px-4 py-2 rounded-lg text-sm font-semibold transition-all"
                    style={{ backgroundColor: homeTheme.accents.primary, color: 'white', opacity: formSaving ? 0.7 : 1 }}
                  >
                    {formSaving ? 'Saving...' : (editingEvent ? 'Save Changes' : 'Create Event')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import from Discord modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl p-6 space-y-4 max-h-[80vh] flex flex-col"
            style={{ backgroundColor: homeTheme.background.secondary }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DiscordIcon size={18} />
                <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>Import from Discord</h3>
              </div>
              <button onClick={() => setShowImportModal(false)} style={{ color: homeTheme.text.muted }}>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>
              Select a Discord scheduled event to fill the event form. You can review and edit before saving.
            </p>
            {importError && (
              <p className="text-sm p-3 rounded-lg" style={{ backgroundColor: '#dc262622', color: '#fca5a5' }}>{importError}</p>
            )}
            <div className="flex-1 overflow-y-auto space-y-2 min-h-0">
              {loadingDiscordEvents ? (
                <p className="text-sm" style={{ color: homeTheme.text.muted }}>Loading Discord events...</p>
              ) : discordEvents.length === 0 ? (
                <p className="text-sm" style={{ color: homeTheme.text.muted }}>No upcoming Discord scheduled events found (already-imported ones are hidden).</p>
              ) : (
                discordEvents.map((de) => (
                  <div key={de.id} className="flex items-center gap-3 p-3 rounded-lg border"
                    style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}22` }}>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm" style={{ color: homeTheme.text.primary }}>{de.name}</p>
                      <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                        {de.start_time ? new Date(de.start_time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'No date'}
                        {de.location ? ` · ${de.location}` : ''}
                        {de.user_count > 0 ? ` · ${de.user_count} interested` : ''}
                      </p>
                    </div>
                    <button
                      onClick={() => fillFormFromDiscordEvent(de)}
                      className="text-xs px-3 py-1.5 rounded-lg shrink-0 font-medium"
                      style={{ backgroundColor: '#5865F222', color: '#5865F2' }}
                    >
                      Fill Form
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

      {/* RSVP Panel */}
      {rsvpEvent && (
        <div className="fixed inset-0 z-50 flex" style={{ backgroundColor: 'rgba(0,0,0,0.7)' }} onClick={() => setRsvpEvent(null)}>
          <div
            className="ml-auto w-full max-w-md h-full overflow-y-auto"
            style={{ backgroundColor: homeTheme.background.secondary }}
            onClick={e => e.stopPropagation()}
          >
            <div className="p-6">
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>RSVPs: {rsvpEvent.title}</h3>
                <button onClick={() => setRsvpEvent(null)} style={{ color: homeTheme.text.muted }}>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {rsvpLoading ? (
                <p style={{ color: homeTheme.text.muted }}>Loading...</p>
              ) : (
                <>
                  <div className="mb-6">
                    <h4 className="text-sm font-semibold mb-3" style={{ color: homeTheme.text.primary }}>
                      Going ({rsvpGoing.length})
                    </h4>
                    {rsvpGoing.length === 0 ? (
                      <p className="text-sm" style={{ color: homeTheme.text.muted }}>None yet</p>
                    ) : rsvpGoing.map(u => (
                      <div key={u.user_id} className="flex items-center gap-3 py-2">
                        {u.avatar_url ? (
                          <img src={u.avatar_url} alt={u.display_name} className="w-7 h-7 rounded-full" />
                        ) : (
                          <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white" style={{ backgroundColor: homeTheme.accents.primary }}>
                            {u.display_name?.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <span className="text-sm" style={{ color: homeTheme.text.primary }}>{u.display_name}</span>
                      </div>
                    ))}
                  </div>

                  <div className="mb-6">
                    <h4 className="text-sm font-semibold mb-3" style={{ color: homeTheme.text.primary }}>
                      Interested ({rsvpTentative.length})
                    </h4>
                    {rsvpTentative.length === 0 ? (
                      <p className="text-sm" style={{ color: homeTheme.text.muted }}>None yet</p>
                    ) : rsvpTentative.map(u => (
                      <div key={u.user_id} className="flex items-center gap-3 py-2">
                        {u.avatar_url ? (
                          <img src={u.avatar_url} alt={u.display_name} className="w-7 h-7 rounded-full" />
                        ) : (
                          <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white" style={{ backgroundColor: '#f59e0b' }}>
                            {u.display_name?.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <span className="text-sm" style={{ color: homeTheme.text.primary }}>{u.display_name}</span>
                      </div>
                    ))}
                  </div>

                  {/* Blast section */}
                  {canManage && (rsvpGoing.length > 0 || rsvpTentative.length > 0) && (
                    <div className="border-t pt-5" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                      <h4 className="text-sm font-semibold mb-3" style={{ color: homeTheme.text.primary }}>Send Update to Attendees</h4>
                      <textarea
                        value={blastMessage}
                        onChange={e => setBlastMessage(e.target.value)}
                        rows={3}
                        className="w-full px-3 py-2 rounded-lg text-sm focus:outline-none resize-none mb-3"
                        style={{ backgroundColor: `${homeTheme.accents.primary}11`, border: `1px solid ${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                        placeholder="Type a message to send to all attendees..."
                      />
                      {blastFeedback && (
                        <p className="text-sm mb-2" style={{ color: blastFeedback.startsWith('Sent') ? '#4ade80' : '#f87171' }}>{blastFeedback}</p>
                      )}
                      <button
                        onClick={sendBlast}
                        disabled={blasting || !blastMessage.trim()}
                        className="w-full px-4 py-2 rounded-lg text-sm font-semibold transition-all"
                        style={{ backgroundColor: homeTheme.accents.primary, color: 'white', opacity: blasting || !blastMessage.trim() ? 0.6 : 1 }}
                      >
                        {blasting ? 'Sending...' : `Send to ${rsvpGoing.length + rsvpTentative.length} attendees`}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EventsManagement;
