import { useState, type ReactNode } from 'react';
import homeTheme from '../../../config/homeTheme';
import { EventPayload } from '../../../types/universityProfile';

interface Game {
  game_id: number;
  game_name: string;
}

interface Props {
  initial?: EventPayload;
  games: Game[];
  onSave: (data: EventPayload) => void;
  onClose: () => void;
  discordSlot?: ReactNode;
}

const EVENT_TYPES = [
  { value: 'event', label: 'Event' },
  { value: 'tournament', label: 'Tournament' },
  { value: 'social', label: 'Social' },
  { value: 'tryout', label: 'Tryout' },
];

const toLocalInput = (iso?: string | null): string => {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch { return ''; }
};

const EventModal = ({ initial, games, onSave, onClose, discordSlot }: Props) => {
  const [form, setForm] = useState<EventPayload>({
    title: initial?.title || '',
    description: initial?.description || '',
    event_date: toLocalInput(initial?.event_date),
    end_date: toLocalInput(initial?.end_date),
    location: initial?.location || '',
    game_id: initial?.game_id || null,
    event_type: initial?.event_type || 'event',
    link_url: initial?.link_url || '',
    is_visible: initial?.is_visible !== false,
  });

  const set = <K extends keyof EventPayload>(k: K, v: EventPayload[K]) => 
    setForm(prev => ({ ...prev, [k]: v }));

  const inputStyle = {
    backgroundColor: homeTheme.background.primary,
    borderColor: `${homeTheme.accents.primary}33`,
    color: homeTheme.text.primary,
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-lg rounded-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: homeTheme.background.secondary }}>
        <h3 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>
          {initial ? 'Edit Event' : 'Add Event'}
        </h3>

        <div>
          <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>Title *</label>
          <input className="w-full px-3 py-2 rounded-lg border outline-none text-sm" style={inputStyle}
            value={form.title} onChange={e => set('title', e.target.value)} />
        </div>

        <div>
          <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>Type</label>
          <div className="flex gap-2 flex-wrap">
            {EVENT_TYPES.map(t => (
              <button key={t.value} onClick={() => set('event_type', t.value as any)}
                className="px-3 py-1 rounded-full text-sm transition-colors"
                style={form.event_type === t.value
                  ? { backgroundColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }
                  : { backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}>
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>Start Date *</label>
            <input type="datetime-local" className="w-full px-3 py-2 rounded-lg border outline-none text-sm" style={inputStyle}
              value={form.event_date} onChange={e => set('event_date', e.target.value)} />
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>End Date</label>
            <input type="datetime-local" className="w-full px-3 py-2 rounded-lg border outline-none text-sm" style={inputStyle}
              value={form.end_date || ''} onChange={e => set('end_date', e.target.value || null)} />
          </div>
        </div>

        <div>
          <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>Description</label>
          <textarea className="w-full px-3 py-2 rounded-lg border outline-none text-sm resize-none" style={inputStyle}
            rows={3} value={form.description || ''} onChange={e => set('description', e.target.value)} />
        </div>

        <div>
          <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>Location</label>
          <input className="w-full px-3 py-2 rounded-lg border outline-none text-sm" style={inputStyle}
            value={form.location || ''} onChange={e => set('location', e.target.value)} />
        </div>

        <div>
          <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>Game (optional)</label>
          <select className="w-full px-3 py-2 rounded-lg border outline-none text-sm" style={inputStyle}
            value={form.game_id || ''} onChange={e => set('game_id', e.target.value ? parseInt(e.target.value) : null)}>
            <option value="">None</option>
            {games.map((g: Game) => <option key={g.game_id} value={g.game_id}>{g.game_name}</option>)}
          </select>
        </div>

        <div>
          <label className="text-sm font-medium mb-1 block" style={{ color: homeTheme.text.secondary }}>Link URL (optional)</label>
          <input className="w-full px-3 py-2 rounded-lg border outline-none text-sm" style={inputStyle}
            placeholder="https://..." value={form.link_url || ''} onChange={e => set('link_url', e.target.value)} />
        </div>

        <label className="flex items-center gap-3 cursor-pointer">
          <input type="checkbox" checked={form.is_visible} onChange={e => set('is_visible', e.target.checked)} />
          <span className="text-sm" style={{ color: homeTheme.text.secondary }}>Visible on public page</span>
        </label>

        {discordSlot && discordSlot}

        <div className="flex gap-3 pt-2">
          <button onClick={onClose} className="flex-1 px-4 py-2 rounded-lg border text-sm"
            style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}>
            Cancel
          </button>
          <button onClick={() => onSave(form)} className="flex-1 px-4 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ backgroundColor: homeTheme.accents.primary }}>
            {initial ? 'Save Changes' : 'Add Event'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default EventModal;
