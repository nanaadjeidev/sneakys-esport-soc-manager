import { useState, useEffect } from 'react';
import MDEditor from '@uiw/react-md-editor';
import homeTheme from '../../config/homeTheme';
import * as committeeService from '../../services/committeeService';
import type { Meeting, MeetingInvitee } from '../../services/committeeService';

interface ActionItem {
  task_id: number;
  title: string;
  assigned_to_name: string | null;
  assigned_to_username: string | null;
  due_date: string | null;
  status: string;
}

interface Props {
  uniId: number;
  canManage: boolean;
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

const MeetingNotesEditor = ({ uniId, canManage, meeting, invitees, onSave, onClose }: Props) => {
  const [notes, setNotes] = useState(meeting.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Action items state
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [showAddAction, setShowAddAction] = useState(false);
  const [actionTitle, setActionTitle] = useState('');
  const [actionAssignee, setActionAssignee] = useState<number | ''>('');
  const [actionDue, setActionDue] = useState('');
  const [addingAction, setAddingAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [members, setMembers] = useState<{ user_id: number; display_name: string; username: string }[]>([]);

  useEffect(() => {
    committeeService.getTasks(uniId, { meeting_id: meeting.meeting_id })
      .then(d => setActionItems(d.tasks as ActionItem[]))
      .catch(() => {});

    if (canManage) {
      committeeService.getMembers(uniId).then((d: any) => {
        const seen = new Map<number, { user_id: number; display_name: string; username: string }>();
        for (const m of (d.members ?? [])) {
          if (!seen.has(m.user_id)) seen.set(m.user_id, m);
        }
        setMembers([...seen.values()]);
      }).catch(() => {});
    }
  }, [uniId, meeting.meeting_id, canManage]);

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

  const handleAddAction = async () => {
    if (!actionTitle.trim()) return;
    setAddingAction(true);
    setActionError(null);
    try {
      const result = await committeeService.createTask(uniId, {
        title: actionTitle.trim(),
        assigned_to: actionAssignee !== '' ? actionAssignee : null,
        due_date: actionDue || null,
        meeting_id: meeting.meeting_id,
      });
      const assignee = members.find(m => m.user_id === actionAssignee);
      setActionItems(prev => [...prev, {
        task_id: (result as any).task_id ?? Date.now(),
        title: actionTitle.trim(),
        assigned_to_name: assignee?.display_name ?? null,
        assigned_to_username: assignee?.username ?? null,
        due_date: actionDue || null,
        status: 'pending',
      }]);
      setActionTitle('');
      setActionAssignee('');
      setActionDue('');
      setShowAddAction(false);
    } catch {
      setActionError('Failed to create action item.');
    } finally {
      setAddingAction(false);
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
  const inputStyle = {
    backgroundColor: homeTheme.background.primary,
    borderColor: `${homeTheme.accents.primary}33`,
    color: homeTheme.text.primary,
    fontSize: '16px',
  };

  const ActionItemsList = (
    <div className="space-y-1.5">
      {actionItems.length === 0 && !showAddAction && (
        <p className="text-xs italic" style={{ color: homeTheme.text.muted }}>No action items yet.</p>
      )}
      {actionItems.map(item => (
        <div key={item.task_id} className="flex items-start gap-2">
          <span
            className="mt-0.5 shrink-0 w-3 h-3 rounded-full border"
            style={{
              borderColor: item.status === 'completed' ? '#4ade80' : `${homeTheme.accents.primary}66`,
              backgroundColor: item.status === 'completed' ? '#4ade8033' : 'transparent',
            }}
          />
          <div className="min-w-0">
            <p className="text-xs leading-tight" style={{ color: item.status === 'completed' ? homeTheme.text.muted : homeTheme.text.secondary, textDecoration: item.status === 'completed' ? 'line-through' : 'none' }}>
              {item.title}
            </p>
            {(item.assigned_to_name || item.assigned_to_username || item.due_date) && (
              <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                {(item.assigned_to_name || item.assigned_to_username) && (
                  <span>{item.assigned_to_name || item.assigned_to_username}</span>
                )}
                {item.due_date && (
                  <span>{item.assigned_to_name || item.assigned_to_username ? ' · ' : ''}{new Date(item.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                )}
              </p>
            )}
          </div>
        </div>
      ))}

      {showAddAction && (
        <div className="mt-2 space-y-1.5 p-2 rounded-lg border" style={{ borderColor, backgroundColor: homeTheme.background.primary }}>
          <input
            type="text"
            value={actionTitle}
            onChange={e => setActionTitle(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleAddAction()}
            placeholder="Action item title"
            maxLength={200}
            autoFocus
            className="w-full px-2 py-1.5 rounded border text-xs outline-none"
            style={inputStyle}
          />
          {members.length > 0 && (
            <select
              value={actionAssignee}
              onChange={e => setActionAssignee(e.target.value ? Number(e.target.value) : '')}
              className="w-full px-2 py-1.5 rounded border text-xs outline-none"
              style={inputStyle}
            >
              <option value="">Unassigned</option>
              {members.map(m => (
                <option key={m.user_id} value={m.user_id}>{m.display_name || m.username}</option>
              ))}
            </select>
          )}
          <input
            type="date"
            value={actionDue}
            onChange={e => setActionDue(e.target.value)}
            className="w-full px-2 py-1.5 rounded border text-xs outline-none"
            style={inputStyle}
          />
          {actionError && <p className="text-xs" style={{ color: '#f87171' }}>{actionError}</p>}
          <div className="flex gap-1.5">
            <button
              onClick={handleAddAction}
              disabled={addingAction || !actionTitle.trim()}
              className="flex-1 px-2 py-1.5 rounded text-xs font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: homeTheme.accents.primary }}
            >
              {addingAction ? '…' : 'Add'}
            </button>
            <button
              onClick={() => { setShowAddAction(false); setActionTitle(''); setActionAssignee(''); setActionDue(''); setActionError(null); }}
              className="px-2 py-1.5 rounded text-xs"
              style={{ color: homeTheme.text.muted }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {canManage && !showAddAction && (
        <button
          onClick={() => setShowAddAction(true)}
          className="flex items-center gap-1 text-xs mt-1"
          style={{ color: homeTheme.accents.primary }}
        >
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add action item
        </button>
      )}
    </div>
  );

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

      {/* Mobile: action items strip */}
      {actionItems.length > 0 && (
        <div
          className="md:hidden px-4 py-2 border-b shrink-0 overflow-x-auto"
          style={{ borderColor, backgroundColor: homeTheme.background.secondary }}
        >
          <p className="text-xs font-semibold mb-1" style={{ color: homeTheme.text.muted }}>Action Items ({actionItems.length})</p>
          <div className="flex gap-2 flex-wrap">
            {actionItems.map(item => (
              <span
                key={item.task_id}
                className="text-xs px-2 py-0.5 rounded-full"
                style={{ backgroundColor: `${homeTheme.accents.primary}15`, color: homeTheme.text.secondary, textDecoration: item.status === 'completed' ? 'line-through' : 'none' }}
              >
                {item.title}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Body: sidebar + editor */}
      <div className="flex flex-1 overflow-hidden">

        {/* Details sidebar — desktop only */}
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

          {/* Action items */}
          <div className="px-4 pt-3 pb-3 border-b" style={{ borderColor }}>
            <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: homeTheme.text.muted }}>
              Action Items
            </p>
            {ActionItemsList}
          </div>

          {/* Minutes guide */}
          <div className="px-4 pt-3 pb-4">
            <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: homeTheme.text.muted }}>
              Minutes Guide
            </p>
            <p className="text-xs mb-2" style={{ color: homeTheme.text.muted }}>
              Good minutes capture:
            </p>
            <ul className="space-y-1.5 mb-3">
              {[
                'Decisions made',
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
            <p className="text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>Already captured (do not repeat):</p>
            <ul className="space-y-1">
              {['Date, time & duration', 'Attendance & apologies', 'Action items (use panel above)'].map(item => (
                <li key={item} className="flex items-start gap-1.5">
                  <span className="shrink-0 mt-0.5" style={{ color: '#f87171' }}>
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </span>
                  <span className="text-xs" style={{ color: homeTheme.text.muted }}>{item}</span>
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
