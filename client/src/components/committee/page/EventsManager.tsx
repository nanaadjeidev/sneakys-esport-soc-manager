import { useState, useEffect } from 'react';
import homeTheme from '../../../config/homeTheme';
import EventModal from './EventModal';
import { EventPayload } from '../../../types/universityProfile';

interface Props { uniId: number; }

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const EventsManager = ({ uniId }: Props) => {
  const [events, setEvents] = useState<any[]>([]);
  const [trialEvents, setTrialEvents] = useState<any[]>([]);
  const [games, setGames] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      fetch(`/api/committee/${uniId}/page/events`, { credentials: 'include' }).then(r => r.json()),
      fetch('/api/games').then(r => r.json()).catch(() => ({ games: [] })),
    ]).then(([ev, gm]) => {
      setEvents(ev.events || []);
      setTrialEvents(ev.trial_events || []);
      setGames(gm.games || []);
    }).finally(() => setLoading(false));
  }, [uniId]);

  const handleSave = async (data: EventPayload) => {
    const url = editing
      ? `/api/committee/${uniId}/page/events/${editing.event_id}`
      : `/api/committee/${uniId}/page/events`;
    const res = await fetch(url, {
      method: editing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) { setError(json.error || 'Failed to save'); return; }
    if (editing) {
      setEvents(prev => prev.map(e => e.event_id === editing.event_id ? json.event : e));
    } else {
      setEvents(prev => [json.event, ...prev]);
    }
    setShowModal(false);
    setEditing(null);
    setError('');
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this event?')) return;
    await fetch(`/api/committee/${uniId}/page/events/${id}`, { method: 'DELETE', credentials: 'include' });
    setEvents(prev => prev.filter(e => e.event_id !== id));
  };

  if (loading) return <div className="text-center py-8" style={{ color: homeTheme.text.muted }}>Loading...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>Events</h2>
        <button onClick={() => { setEditing(null); setShowModal(true); }}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
          style={{ backgroundColor: homeTheme.accents.primary }}>
          + Add Event
        </button>
      </div>
      {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

      {events.length > 0 ? (
        <div className="space-y-3 mb-6">
          {events.map((ev: any) => (
            <div key={ev.event_id} className="flex items-center gap-4 p-4 rounded-xl border"
              style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}22` }}>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm truncate" style={{ color: homeTheme.text.primary }}>{ev.title}</p>
                <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                  {formatDate(ev.event_date)}{ev.location ? ` · ${ev.location}` : ''}
                </p>
              </div>
              {!ev.is_visible && (
                <span className="text-xs px-2 py-0.5 rounded-full shrink-0" style={{ backgroundColor: '#64748b22', color: '#94a3b8' }}>Hidden</span>
              )}
              <div className="flex gap-2 shrink-0">
                <button onClick={() => { setEditing(ev); setShowModal(true); }}
                  className="text-xs px-3 py-1 rounded-lg"
                  style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}>
                  Edit
                </button>
                <button onClick={() => handleDelete(ev.event_id)}
                  className="text-xs px-3 py-1 rounded-lg"
                  style={{ backgroundColor: '#ef444422', color: '#ef4444' }}>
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
            {trialEvents.map((t: any) => (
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
        <EventModal initial={editing} games={games}
          onSave={handleSave} onClose={() => { setShowModal(false); setEditing(null); }} />
      )}
    </div>
  );
};

export default EventsManager;
