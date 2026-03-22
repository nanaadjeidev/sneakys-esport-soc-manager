import { useState } from 'react';
import MDEditor from '@uiw/react-md-editor';
import homeTheme from '../../config/homeTheme';
import type { Meeting } from '../../services/committeeService';

interface Props {
  meeting: Meeting;
  onSave: (notes: string) => Promise<void>;
  onClose: () => void;
}

const MeetingNotesEditor = ({ meeting, onSave, onClose }: Props) => {
  const [notes, setNotes] = useState(meeting.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(notes);
    } catch {
      setError('Failed to save notes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={{ backgroundColor: homeTheme.background.primary }}>
      {/* Header */}
      <div
        className="flex items-center gap-4 px-4 sm:px-6 py-4 border-b shrink-0"
        style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}
      >
        <button
          onClick={onClose}
          className="text-sm hover:underline shrink-0"
          style={{ color: homeTheme.text.muted }}
        >
          ← Back
        </button>
        <div className="flex-1 min-w-0">
          <h2 className="text-base sm:text-lg font-bold truncate" style={{ color: homeTheme.text.primary }}>
            {meeting.title}
          </h2>
          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
            {new Date(meeting.scheduled_at).toLocaleDateString('en-GB', { dateStyle: 'long' })} - Meeting Notes
          </p>
        </div>
        {error && (
          <p className="text-xs shrink-0" style={{ color: '#ef4444' }}>{error}</p>
        )}
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white shrink-0 disabled:opacity-50"
          style={{ backgroundColor: homeTheme.accents.primary }}
        >
          {saving ? 'Saving…' : 'Save Notes'}
        </button>
      </div>

      {/* Editor */}
      <div className="flex-1 overflow-hidden" data-color-mode="dark">
        <MDEditor
          value={notes}
          onChange={(val) => setNotes(val || '')}
          height="100%"
          style={{ height: '100%', borderRadius: 0 }}
          preview="edit"
        />
      </div>
    </div>
  );
};

export default MeetingNotesEditor;
