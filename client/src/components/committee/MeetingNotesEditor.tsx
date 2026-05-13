import { useState } from 'react';
import MDEditor from '@uiw/react-md-editor';
import homeTheme from '../../config/homeTheme';
import type { Meeting, MeetingInvitee } from '../../services/committeeService';

interface Props {
  meeting: Meeting;
  invitees: MeetingInvitee[];
  onSave: (notes: string) => Promise<void>;
  onClose: () => void;
}

const ATTENDANCE_COLOR: Record<string, string> = {
  present: '#4ade80',
  apology: '#fbbf24',
  absent:  '#f87171',
  pending: '#71717a',
};

const MeetingNotesEditor = ({ meeting, invitees, onSave, onClose }: Props) => {
  const [notes, setNotes] = useState(meeting.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(notes);
    } catch {
      setError('Failed to save minutes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const present   = invitees.filter(i => i.attendance === 'present');
  const apologies = invitees.filter(i => i.attendance === 'apology');
  const absent    = invitees.filter(i => i.attendance === 'absent');
  const manual    = meeting.manual_attendees || [];

  const formattedDate = new Date(meeting.scheduled_at).toLocaleDateString('en-GB', { dateStyle: 'long' });
  const formattedTime = new Date(meeting.scheduled_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const RECURRENCE_LABELS: Record<string, string> = {
    once: 'One-off', weekly: 'Weekly', biweekly: 'Fortnightly', triweekly: 'Every 3 weeks',
  };

  const borderColor = `${homeTheme.accents.primary}22`;

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={{ backgroundColor: homeTheme.background.primary }}>

      {/* Header */}
      <div
        className="flex items-center gap-3 px-4 sm:px-5 py-3 border-b shrink-0"
        style={{ backgroundColor: homeTheme.background.secondary, borderColor }}
      >
        <button
          onClick={onClose}
          className="text-sm hover:underline shrink-0"
          style={{ color: homeTheme.text.muted }}
        >
          ← Back
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-sm sm:text-base font-bold truncate" style={{ color: homeTheme.text.primary }}>
              {meeting.title}
            </h2>
            <span
              className="shrink-0 text-xs px-2 py-0.5 rounded-full font-medium border"
              style={{ color: homeTheme.accents.primary, borderColor: `${homeTheme.accents.primary}44` }}
            >
              Minutes
            </span>
          </div>
          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
            {formattedDate} at {formattedTime}
          </p>
        </div>

        {error && (
          <p className="text-xs shrink-0 px-2 py-1 rounded" style={{ color: '#ef4444', backgroundColor: '#ef444415' }}>
            {error}
          </p>
        )}

        <button
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white shrink-0 disabled:opacity-50"
          style={{ backgroundColor: homeTheme.accents.primary }}
        >
          {saving ? 'Saving…' : 'Save Minutes'}
        </button>
      </div>

      {/* Body: sidebar + editor */}
      <div className="flex flex-1 overflow-hidden">

        {/* Details sidebar — hidden on mobile */}
        <div
          className="hidden md:flex flex-col w-64 shrink-0 border-r overflow-y-auto"
          style={{ backgroundColor: homeTheme.background.secondary, borderColor }}
        >
          {/* Meeting info */}
          <div className="px-4 pt-4 pb-3 border-b" style={{ borderColor }}>
            <p className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: homeTheme.text.muted }}>
              Meeting Details
            </p>
            <div className="space-y-2">
              <div>
                <p className="text-xs" style={{ color: homeTheme.text.muted }}>Date</p>
                <p className="text-xs font-medium" style={{ color: homeTheme.text.secondary }}>{formattedDate}</p>
              </div>
              <div>
                <p className="text-xs" style={{ color: homeTheme.text.muted }}>Time</p>
                <p className="text-xs font-medium" style={{ color: homeTheme.text.secondary }}>{formattedTime}</p>
              </div>
              {meeting.recurrence && (
                <div>
                  <p className="text-xs" style={{ color: homeTheme.text.muted }}>Recurrence</p>
                  <p className="text-xs font-medium" style={{ color: homeTheme.text.secondary }}>
                    {RECURRENCE_LABELS[meeting.recurrence] ?? meeting.recurrence}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Attendance summary */}
          <div className="px-4 pt-3 pb-3 border-b" style={{ borderColor }}>
            <p className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: homeTheme.text.muted }}>
              Attendance
            </p>

            {present.length > 0 && (
              <div className="mb-2">
                <p className="text-xs font-medium mb-1" style={{ color: '#4ade80' }}>
                  Present ({present.length + manual.length})
                </p>
                <ul className="space-y-0.5">
                  {present.map(i => (
                    <li key={i.invitee_id} className="text-xs truncate" style={{ color: homeTheme.text.secondary }}>
                      {i.display_name || i.username}
                    </li>
                  ))}
                  {manual.map((name, idx) => (
                    <li key={`m-${idx}`} className="text-xs truncate italic" style={{ color: homeTheme.text.muted }}>
                      {name}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {apologies.length > 0 && (
              <div className="mb-2">
                <p className="text-xs font-medium mb-1" style={{ color: '#fbbf24' }}>
                  Apologies ({apologies.length})
                </p>
                <ul className="space-y-0.5">
                  {apologies.map(i => (
                    <li key={i.invitee_id} className="text-xs truncate" style={{ color: homeTheme.text.secondary }}>
                      {i.display_name || i.username}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {absent.length > 0 && (
              <div className="mb-2">
                <p className="text-xs font-medium mb-1" style={{ color: '#f87171' }}>
                  Absent ({absent.length})
                </p>
                <ul className="space-y-0.5">
                  {absent.map(i => (
                    <li key={i.invitee_id} className="text-xs truncate" style={{ color: homeTheme.text.secondary }}>
                      {i.display_name || i.username}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {invitees.length === 0 && manual.length === 0 && (
              <p className="text-xs italic" style={{ color: homeTheme.text.muted }}>No attendees recorded.</p>
            )}
          </div>

          {/* Minutes guide */}
          <div className="px-4 pt-3 pb-4">
            <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: homeTheme.text.muted }}>
              Minutes Guide
            </p>
            <p className="text-xs mb-2" style={{ color: homeTheme.text.muted }}>
              Good minutes should capture:
            </p>
            <ul className="space-y-1.5">
              {[
                'Decisions made',
                'Action items & owners',
                'Key discussion points',
                'Motions proposed & results',
                'Any other business (AOB)',
                'Date of next meeting',
              ].map(item => (
                <li key={item} className="flex items-start gap-1.5">
                  <span className="shrink-0 mt-0.5" style={{ color: homeTheme.accents.primary }}>
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                    </svg>
                  </span>
                  <span className="text-xs" style={{ color: homeTheme.text.secondary }}>{item}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs mt-3" style={{ color: homeTheme.text.muted }}>
              Supports <strong style={{ color: homeTheme.text.secondary }}>**bold**</strong>,{' '}
              <em style={{ color: homeTheme.text.secondary }}>*italic*</em>, and{' '}
              <span style={{ color: homeTheme.text.secondary }}>## headings</span>.
            </p>
          </div>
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
    </div>
  );
};

export default MeetingNotesEditor;
