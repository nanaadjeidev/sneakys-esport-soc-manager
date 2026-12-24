import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import MDEditor from '@uiw/react-md-editor';
import { useDialog } from '../../contexts/DialogContext';
import homeTheme from '../../config/homeTheme';
import * as committeeService from '../../services/committeeService';
import type {
  Meeting,
  MeetingInvitee,
  MeetingReminder,
  CreateMeetingPayload,
} from '../../services/committeeService';
import MeetingNotesEditor from './MeetingNotesEditor';
import { useMeetingSocket } from '../../hooks/useMeetingSocket';

interface Props {
  uniId: number;
  canManage: boolean;
}

// ─── Relative time ────────────────────────────────────────────────────────────

function formatRelativeTime(dateStr: string): { text: string; color: string } {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diffMs = then - now;
  const abs = Math.abs(diffMs);
  const future = diffMs > 0;

  const mins  = Math.round(abs / 60000);
  const hours = Math.round(abs / 3600000);
  const days  = Math.round(abs / 86400000);
  const weeks = Math.round(abs / (7 * 86400000));
  const months = Math.round(abs / (30.44 * 86400000));
  const years  = Math.round(abs / (365.25 * 86400000));

  let text: string;
  if (abs < 60000)          text = future ? 'starting now' : 'just ended';
  else if (abs < 3600000)   text = future ? `in ${mins}m` : `${mins}m ago`;
  else if (abs < 86400000)  text = future ? `in ${hours}h` : `${hours}h ago`;
  else if (days === 1)      text = future ? 'tomorrow' : 'yesterday';
  else if (days < 14)       text = future ? `in ${days} days` : `${days} days ago`;
  else if (weeks < 8)       text = future ? `in ${weeks} weeks` : `${weeks} weeks ago`;
  else if (months < 18)     text = future ? `in ${months} months` : `${months} months ago`;
  else                      text = future ? `in ${years} years` : `${years} years ago`;

  let color: string;
  if (future) {
    if (abs < 3600000)        color = '#f87171'; // < 1h — red/urgent
    else if (abs < 86400000)  color = '#fbbf24'; // < 1d — amber
    else if (abs < 7 * 86400000) color = '#4ade80'; // < 1w — green
    else                      color = '#60a5fa'; // further — blue
  } else {
    color = '#71717a'; // past — muted
  }

  return { text, color };
}

// ─── Status helpers ───────────────────────────────────────────────────────────

const STATUS_LABELS: Record<string, string> = {
  upcoming: 'Upcoming',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  upcoming:    { bg: '#3b82f611', text: '#60a5fa' },
  in_progress: { bg: '#22c55e22', text: '#4ade80' },
  completed:   { bg: '#71717a22', text: '#a1a1aa' },
  cancelled:   { bg: '#ef444422', text: '#f87171' },
};

function StatusBadge({ status }: { status: string }) {
  const colors = STATUS_COLORS[status] ?? STATUS_COLORS.upcoming;
  return (
    <span
      className="text-xs px-2 py-0.5 rounded-full font-medium"
      style={{ backgroundColor: colors.bg, color: colors.text }}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

// ─── Attendance helpers ───────────────────────────────────────────────────────

const ATTENDANCE_LABELS = { pending: '?', present: 'Present', apology: 'Apology', absent: 'Absent' };
const ATTENDANCE_COLORS: Record<string, string> = {
  pending:  '#6b7280',
  present:  '#4ade80',
  apology:  '#fbbf24',
  absent:   '#f87171',
};

// ─── Google Calendar URL builder ─────────────────────────────────────────────

function googleCalUrl(meeting: Meeting): string {
  const start = new Date(meeting.scheduled_at);
  const end = meeting.ended_at
    ? new Date(meeting.ended_at)
    : new Date(start.getTime() + 60 * 60 * 1000);
  const fmt = (d: Date) =>
    d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: meeting.title,
    dates: `${fmt(start)}/${fmt(end)}`,
    details: meeting.notes ? meeting.notes.substring(0, 500) : '',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

// ─── Create meeting modal ─────────────────────────────────────────────────────

interface DiscordChannel { id: string; name: string; parentId?: string | null }
interface DiscordChannelGroup { label: string; channels: DiscordChannel[] }
interface CommitteeMember { user_id: number; username: string; display_name: string }

// Themed checkbox - replaces native <input type="checkbox"> throughout the modal
function ThemedCheckbox({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onChange(); }}
      className="shrink-0 relative flex items-center justify-center rounded"
      style={{
        width: 18,
        height: 18,
        backgroundColor: checked ? homeTheme.accents.primary : 'transparent',
        border: `2px solid ${checked ? homeTheme.accents.primary : `${homeTheme.accents.primary}55`}`,
        transition: 'background-color 0.15s, border-color 0.15s',
      }}
      aria-checked={checked}
      role="checkbox"
    >
      {checked && (
        <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
          <path d="M1 4l2.5 2.5L9 1" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  );
}

interface CreateModalProps {
  uniId: number;
  onClose: () => void;
  onCreated: () => void;
}

const REMINDER_PRESETS = [
  { hours_before: 24, label: '24 hours before' },
  { hours_before: 1,  label: '1 hour before'   },
  { hours_before: 0.5, label: '30 min before'  },
];

function CreateMeetingModal({ uniId, onClose, onCreated }: CreateModalProps) {
  const [title, setTitle] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [recurrence, setRecurrence] = useState<CreateMeetingPayload['recurrence']>('once');
  const [voiceChannelId, setVoiceChannelId] = useState('');
  const [notifyChannelId, setNotifyChannelId] = useState('');
  const [selectedInvitees, setSelectedInvitees] = useState<number[]>([]);
  const [manualAttendees, setManualAttendees] = useState<string[]>([]);
  const [manualInput, setManualInput] = useState('');
  const [selectedReminders, setSelectedReminders] = useState<boolean[]>([false, true, false]);

  const [members, setMembers] = useState<CommitteeMember[]>([]);
  const [voiceGroups, setVoiceGroups] = useState<DiscordChannelGroup[]>([]);
  const [textGroups, setTextGroups] = useState<DiscordChannelGroup[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const membersData = await committeeService.getMembers(uniId);
        // Deduplicate by user_id (members with multiple roles appear once per role)
        const seen = new Map<number, CommitteeMember>();
        for (const m of (membersData.members ?? []) as CommitteeMember[]) {
          if (!seen.has(m.user_id)) seen.set(m.user_id, m);
        }
        setMembers([...seen.values()]);
      } catch { /* non-fatal */ }

      setLoadingChannels(true);
      try {
        const [mainData, committeeData] = await Promise.allSettled([
          committeeService.getDiscordChannels(uniId),
          committeeService.getDiscordCommitteeChannels(uniId),
        ]);
        const main = mainData.status === 'fulfilled' ? mainData.value as any : null;
        const comm = committeeData.status === 'fulfilled' ? committeeData.value as any : null;
        const hasBoth = !!(main?.voiceChannels?.length && comm?.voiceChannels?.length);
        const vGroups: DiscordChannelGroup[] = [];
        const tGroups: DiscordChannelGroup[] = [];
        if (main?.voiceChannels?.length) vGroups.push({ label: hasBoth ? 'Main Server' : 'Voice Channels', channels: main.voiceChannels });
        if (comm?.voiceChannels?.length) vGroups.push({ label: 'Committee Server', channels: comm.voiceChannels });
        if (main?.textChannels?.length) tGroups.push({ label: hasBoth ? 'Main Server' : 'Text Channels', channels: main.textChannels });
        if (comm?.textChannels?.length) tGroups.push({ label: 'Committee Server', channels: comm.textChannels });
        setVoiceGroups(vGroups);
        setTextGroups(tGroups);
      } catch { /* non-fatal */ } finally {
        setLoadingChannels(false);
      }
    })();
  }, [uniId]);

  const toggleInvitee = (userId: number) => {
    setSelectedInvitees(prev =>
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  };

  const handleSubmit = async () => {
    if (!title.trim()) return setError('Title is required.');
    if (!scheduledAt) return setError('Date and time are required.');
    setSaving(true);
    setError(null);
    try {
      const reminders = REMINDER_PRESETS.filter((_, i) => selectedReminders[i]);
      await committeeService.createMeeting(uniId, {
        title: title.trim(),
        scheduled_at: new Date(scheduledAt).toISOString(),
        recurrence,
        voice_channel_id: voiceChannelId || null,
        notify_channel_id: notifyChannelId || null,
        invitee_user_ids: selectedInvitees,
        manual_attendees: manualAttendees,
        reminders,
      });
      onCreated();
    } catch (e: any) {
      setError(e?.message ?? 'Failed to create meeting.');
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = {
    backgroundColor: homeTheme.background.primary,
    borderColor: `${homeTheme.accents.primary}33`,
    color: homeTheme.text.primary,
    fontSize: '16px',
  };

  const recurrenceInstanceCount: Record<string, string> = {
    once: '1 meeting',
    weekly: '52 meetings (1 year)',
    biweekly: '26 meetings (1 year)',
    triweekly: '18 meetings (~1 year)',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.6)' }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl overflow-y-auto"
        style={{ backgroundColor: homeTheme.background.secondary, maxHeight: '92vh' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b sticky top-0"
          style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
          <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>Create Meeting</h3>
          <button onClick={onClose} style={{ color: homeTheme.text.muted }}>
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Title */}
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
              Title <span style={{ color: homeTheme.accents.primary }}>*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Weekly Committee Meeting"
              maxLength={200}
              className="w-full px-3 py-2 rounded-lg border outline-none"
              style={inputStyle}
            />
          </div>

          {/* Date & Time */}
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
              Date & Time <span style={{ color: homeTheme.accents.primary }}>*</span>
            </label>
            <input
              type="datetime-local"
              value={scheduledAt}
              onChange={e => setScheduledAt(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border outline-none"
              style={inputStyle}
            />
          </div>

          {/* Recurrence */}
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>Recurrence</label>
            <select
              value={recurrence}
              onChange={e => setRecurrence(e.target.value as CreateMeetingPayload['recurrence'])}
              className="w-full px-3 py-2 rounded-lg border outline-none"
              style={inputStyle}
            >
              <option value="once">Once</option>
              <option value="weekly">Weekly</option>
              <option value="biweekly">Biweekly (every 2 weeks)</option>
              <option value="triweekly">Triweekly (every 3 weeks)</option>
            </select>
            <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
              Will generate: {recurrenceInstanceCount[recurrence]}
            </p>
          </div>

          {/* Voice channel */}
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
              Voice Channel <span className="text-xs font-normal" style={{ color: homeTheme.text.muted }}>(for auto-attendance)</span>
            </label>
            {loadingChannels ? (
              <p className="text-sm" style={{ color: homeTheme.text.muted }}>Loading channels…</p>
            ) : (
              <select
                value={voiceChannelId}
                onChange={e => setVoiceChannelId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border outline-none"
                style={inputStyle}
              >
                <option value="">- None -</option>
                {voiceGroups.map(g => (
                  <optgroup key={g.label} label={g.label}>
                    {g.channels.map(ch => <option key={ch.id} value={ch.id}>{ch.name}</option>)}
                  </optgroup>
                ))}
              </select>
            )}
          </div>

          {/* Notify channel */}
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
              Notes Channel <span className="text-xs font-normal" style={{ color: homeTheme.text.muted }}>(for posting notes to Discord)</span>
            </label>
            {loadingChannels ? (
              <p className="text-sm" style={{ color: homeTheme.text.muted }}>Loading channels…</p>
            ) : (
              <select
                value={notifyChannelId}
                onChange={e => setNotifyChannelId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border outline-none"
                style={inputStyle}
              >
                <option value="">- None -</option>
                {textGroups.map(g => (
                  <optgroup key={g.label} label={g.label}>
                    {g.channels.map(ch => <option key={ch.id} value={ch.id}>{ch.name}</option>)}
                  </optgroup>
                ))}
              </select>
            )}
          </div>

          {/* Invite members */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium" style={{ color: homeTheme.text.secondary }}>
                Invite Members <span className="text-xs font-normal" style={{ color: homeTheme.text.muted }}>({selectedInvitees.length} selected)</span>
              </label>
              {members.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedInvitees(
                    selectedInvitees.length === members.length ? [] : members.map(m => m.user_id)
                  )}
                  className="text-xs font-medium"
                  style={{ color: homeTheme.accents.primary }}
                >
                  {selectedInvitees.length === members.length ? 'Deselect All' : 'Select All'}
                </button>
              )}
            </div>
            <div className="max-h-48 overflow-y-auto rounded-lg border p-2 space-y-0.5"
              style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.primary }}>
              {members.length === 0 ? (
                <p className="text-sm px-2 py-1" style={{ color: homeTheme.text.muted }}>No committee members found</p>
              ) : members.map(m => {
                const checked = selectedInvitees.includes(m.user_id);
                return (
                  <button
                    key={m.user_id}
                    type="button"
                    onClick={() => toggleInvitee(m.user_id)}
                    className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded text-left transition-colors"
                    style={{ backgroundColor: checked ? `${homeTheme.accents.primary}11` : 'transparent' }}
                  >
                    <ThemedCheckbox checked={checked} onChange={() => toggleInvitee(m.user_id)} />
                    {(m as any).avatar_url ? (
                      <img
                        src={(m as any).avatar_url}
                        alt=""
                        className="w-6 h-6 rounded-full shrink-0 object-cover"
                      />
                    ) : (
                      <div
                        className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-xs font-bold"
                        style={{ backgroundColor: `${homeTheme.accents.primary}33`, color: homeTheme.accents.primary }}
                      >
                        {(m.display_name || m.username).charAt(0).toUpperCase()}
                      </div>
                    )}
                    <span className="text-sm truncate" style={{ color: homeTheme.text.primary }}>
                      {m.display_name || m.username}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Manual attendees */}
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.secondary }}>
              Manual Attendees <span className="text-xs font-normal" style={{ color: homeTheme.text.muted }}>(guests - not tracked)</span>
            </label>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={manualInput}
                onChange={e => setManualInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && manualInput.trim()) {
                    e.preventDefault();
                    if (!manualAttendees.includes(manualInput.trim())) {
                      setManualAttendees(prev => [...prev, manualInput.trim()]);
                    }
                    setManualInput('');
                  }
                }}
                placeholder="Type a name and press Enter"
                maxLength={100}
                className="flex-1 px-3 py-2 rounded-lg border outline-none"
                style={{ ...inputStyle, fontSize: '16px' }}
              />
              <button
                type="button"
                onClick={() => {
                  if (manualInput.trim() && !manualAttendees.includes(manualInput.trim())) {
                    setManualAttendees(prev => [...prev, manualInput.trim()]);
                  }
                  setManualInput('');
                }}
                className="px-3 py-2 rounded-lg text-sm font-medium"
                style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
              >
                Add
              </button>
            </div>
            {manualAttendees.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {manualAttendees.map((name, i) => (
                  <span key={i} className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs"
                    style={{ backgroundColor: `${homeTheme.accents.primary}15`, color: homeTheme.text.secondary }}>
                    {name}
                    <button type="button" onClick={() => setManualAttendees(prev => prev.filter((_, j) => j !== i))}
                      style={{ color: homeTheme.text.muted }} className="hover:text-white">&times;</button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Reminders */}
          <div>
            <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.secondary }}>Reminders</label>
            <div className="space-y-1">
              {REMINDER_PRESETS.map((preset, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedReminders(prev => prev.map((v, j) => j === i ? !v : v))}
                  className="flex items-center gap-2 cursor-pointer w-full text-left"
                >
                  <ThemedCheckbox
                    checked={selectedReminders[i]}
                    onChange={() => setSelectedReminders(prev => prev.map((v, j) => j === i ? !v : v))}
                  />
                  <span className="text-sm" style={{ color: homeTheme.text.secondary }}>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="text-sm px-3 py-2 rounded-lg" style={{ backgroundColor: '#ef444422', color: '#f87171' }}>{error}</p>
          )}

          <div className="flex gap-3 pt-2">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium border"
              style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={saving}
              className="flex-1 px-4 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: homeTheme.accents.primary }}
            >
              {saving ? 'Creating…' : 'Create Meeting'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

const MeetingsManagement = ({ uniId, canManage }: Props) => {
  const dialog = useDialog();
  const [, setSearchParams] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState<'upcoming' | 'past' | 'all'>('upcoming');
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [totalMeetings, setTotalMeetings] = useState(0);
  const [isLoadingList, setIsLoadingList] = useState(true);

  const [selectedMeetingId, setSelectedMeetingId] = useState<number | null>(null);
  const [detailMeeting, setDetailMeeting] = useState<Meeting | null>(null);
  const [invitees, setInvitees] = useState<MeetingInvitee[]>([]);
  const [reminders, setReminders] = useState<MeetingReminder[]>([]);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [meetingTasks, setMeetingTasks] = useState<any[]>([]);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showNotesEditor, setShowNotesEditor] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [showEditTimes, setShowEditTimes] = useState(false);
  const [editStartedAt, setEditStartedAt] = useState('');
  const [editEndedAt, setEditEndedAt] = useState('');

  // Channel id→name lookup for display in the detail panel
  const [channelNameMap, setChannelNameMap] = useState<Record<string, string>>({});

  // ─── Data fetching ──────────────────────────────────────────────────────────

  const fetchMeetings = useCallback(async () => {
    setIsLoadingList(true);
    try {
      const data = await committeeService.getMeetings(uniId, statusFilter);
      setMeetings(data.meetings);
      setTotalMeetings(data.total);
    } catch {
      setMeetings([]);
    } finally {
      setIsLoadingList(false);
    }
  }, [uniId, statusFilter]);

  useEffect(() => { fetchMeetings(); }, [fetchMeetings]);

  // Load Discord channel names once so the detail panel can display names not IDs
  useEffect(() => {
    (async () => {
      try {
        const [mainData, commData] = await Promise.allSettled([
          committeeService.getDiscordChannels(uniId),
          committeeService.getDiscordCommitteeChannels(uniId),
        ]);
        const map: Record<string, string> = {};
        const addChannels = (data: any) => {
          for (const ch of [...(data?.voiceChannels ?? []), ...(data?.textChannels ?? [])]) {
            if (ch.id && ch.name) map[ch.id] = ch.name;
          }
        };
        if (mainData.status === 'fulfilled') addChannels(mainData.value);
        if (commData.status === 'fulfilled') addChannels(commData.value);
        setChannelNameMap(map);
      } catch { /* non-fatal */ }
    })();
  }, [uniId]);

  const fetchDetail = useCallback(async (meetingId: number) => {
    setIsLoadingDetail(true);
    setActionError(null);
    try {
      const [detailData, tasksData] = await Promise.all([
        committeeService.getMeeting(uniId, meetingId),
        committeeService.getTasks(uniId, { meeting_id: meetingId }),
      ]);
      setDetailMeeting(detailData.meeting);
      setInvitees(detailData.invitees);
      setReminders(detailData.reminders);
      setMeetingTasks(tasksData.tasks);
    } catch {
      setDetailMeeting(null);
    } finally {
      setIsLoadingDetail(false);
    }
  }, [uniId]);

  useEffect(() => {
    if (selectedMeetingId !== null) fetchDetail(selectedMeetingId);
  }, [selectedMeetingId, fetchDetail]);

  // ─── Actions ────────────────────────────────────────────────────────────────

  const handleStart = async () => {
    if (!detailMeeting) return;
    setActionLoading('start');
    setActionError(null);
    try {
      await committeeService.startMeeting(uniId, detailMeeting.meeting_id);
      await Promise.all([fetchMeetings(), fetchDetail(detailMeeting.meeting_id)]);
    } catch (e: any) {
      setActionError(e?.message ?? 'Failed to start meeting');
    } finally {
      setActionLoading(null);
    }
  };

  const handleEnd = async () => {
    if (!detailMeeting) return;
    setActionLoading('end');
    setActionError(null);
    try {
      await committeeService.endMeeting(uniId, detailMeeting.meeting_id);
      await Promise.all([fetchMeetings(), fetchDetail(detailMeeting.meeting_id)]);
    } catch (e: any) {
      setActionError(e?.message ?? 'Failed to end meeting');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async () => {
    if (!detailMeeting) return;
    if (!await dialog.confirm({ message: `Delete "${detailMeeting.title}"? This cannot be undone.`, variant: 'danger' })) return;
    setActionLoading('delete');
    setActionError(null);
    try {
      await committeeService.deleteMeeting(uniId, detailMeeting.meeting_id);
      setSelectedMeetingId(null);
      setDetailMeeting(null);
      await fetchMeetings();
    } catch (e: any) {
      setActionError(e?.message ?? 'Failed to delete meeting');
    } finally {
      setActionLoading(null);
    }
  };

  const handlePostNotes = async () => {
    if (!detailMeeting) return;
    setActionLoading('post');
    setActionError(null);
    try {
      await committeeService.postMeetingNotes(uniId, detailMeeting.meeting_id);
      await fetchDetail(detailMeeting.meeting_id);
    } catch (e: any) {
      setActionError(e?.message ?? 'Failed to post notes to Discord');
    } finally {
      setActionLoading(null);
    }
  };

  const openEditTimes = () => {
    if (!detailMeeting) return;
    // Initialise inputs with current values, formatted for datetime-local
    const toLocal = (iso: string | null | undefined) => {
      if (!iso) return '';
      const d = new Date(iso);
      return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    };
    setEditStartedAt(toLocal(detailMeeting.started_at));
    setEditEndedAt(toLocal(detailMeeting.ended_at));
    setShowEditTimes(true);
  };

  const handleSaveTimes = async () => {
    if (!detailMeeting) return;
    setActionLoading('times');
    setActionError(null);
    try {
      await committeeService.updateMeeting(uniId, detailMeeting.meeting_id, {
        started_at: editStartedAt ? new Date(editStartedAt).toISOString() : null,
        ended_at: editEndedAt ? new Date(editEndedAt).toISOString() : null,
      });
      setShowEditTimes(false);
      await fetchDetail(detailMeeting.meeting_id);
    } catch (e: any) {
      setActionError(e?.message ?? 'Failed to update times');
    } finally {
      setActionLoading(null);
    }
  };

  const handleAttendanceChange = async (userId: number, attendance: MeetingInvitee['attendance']) => {
    if (!detailMeeting) return;
    try {
      await committeeService.updateAttendance(uniId, detailMeeting.meeting_id, userId, attendance);
      setInvitees(prev => prev.map(inv =>
        inv.user_id === userId ? { ...inv, attendance } : inv
      ));
    } catch (e: any) {
      setActionError(e?.message ?? 'Failed to update attendance');
    }
  };

  // Real-time attendance updates from other committee members or Discord voice joins
  useMeetingSocket(selectedMeetingId, uniId, (userId, attendance) => {
    setInvitees(prev => prev.map(inv =>
      inv.user_id === userId ? { ...inv, attendance } : inv
    ));
  });

  const handleSaveNotes = async (notes: string) => {
    if (!detailMeeting) return;
    await committeeService.updateMeeting(uniId, detailMeeting.meeting_id, { notes });
    setDetailMeeting(prev => prev ? { ...prev, notes } : prev);
    setShowNotesEditor(false);
  };

  const handleDownloadIcs = () => {
    if (!detailMeeting) return;
    window.location.href = committeeService.getMeetingCalendarUrl(uniId, detailMeeting.meeting_id);
  };

  const handleDownloadMinutes = () => {
    if (!detailMeeting) return;
    window.location.href = committeeService.getMeetingMinutesUrl(uniId, detailMeeting.meeting_id);
  };

  // ─── Render ─────────────────────────────────────────────────────────────────

  const inputStyle = {
    backgroundColor: homeTheme.background.primary,
    borderColor: `${homeTheme.accents.primary}33`,
    color: homeTheme.text.primary,
  };

  return (
    <>
      {showNotesEditor && detailMeeting && (
        <MeetingNotesEditor
          uniId={uniId}
          canManage={canManage}
          meeting={detailMeeting}
          invitees={invitees}
          onSave={handleSaveNotes}
          onClose={() => {
            setShowNotesEditor(false);
            if (detailMeeting) committeeService.getTasks(uniId, { meeting_id: detailMeeting.meeting_id }).then(d => setMeetingTasks(d.tasks)).catch(() => {});
          }}
        />
      )}

      {showCreateModal && (
        <CreateMeetingModal
          uniId={uniId}
          onClose={() => setShowCreateModal(false)}
          onCreated={() => { setShowCreateModal(false); fetchMeetings(); }}
        />
      )}

      {showEditTimes && detailMeeting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.6)' }}>
          <div className="rounded-2xl border p-6 w-full max-w-sm space-y-4"
            style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}33` }}>
            <h3 className="text-base font-semibold" style={{ color: homeTheme.text.primary }}>Edit Meeting Times</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>Started at</label>
                <input
                  type="datetime-local"
                  value={editStartedAt}
                  onChange={e => setEditStartedAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
                  style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>Ended at</label>
                <input
                  type="datetime-local"
                  value={editEndedAt}
                  onChange={e => setEditEndedAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
                  style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary, fontSize: '16px' }}
                />
              </div>
            </div>
            {actionError && (
              <p className="text-sm px-3 py-2 rounded-lg" style={{ backgroundColor: '#ef444422', color: '#f87171' }}>{actionError}</p>
            )}
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => { setShowEditTimes(false); setActionError(null); }}
                className="px-4 py-2 rounded-lg text-sm border"
                style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
              >
                Cancel
              </button>
              <button
                onClick={handleSaveTimes}
                disabled={actionLoading === 'times'}
                className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
                style={{ backgroundColor: homeTheme.accents.primary }}
              >
                {actionLoading === 'times' ? '…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row gap-6 md:h-[640px]">
        {/* ── Left panel: meeting list ───────────────────────────────────── */}
        <div
          className={`w-full md:w-80 shrink-0 flex flex-col rounded-xl border overflow-hidden max-h-[420px] md:max-h-none md:h-full ${selectedMeetingId !== null ? 'hidden md:flex' : 'flex'}`}
          style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}
        >
          {/* List header */}
          <div className="p-4 border-b space-y-3" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
            {/* Status tabs */}
            <div className="flex rounded-lg overflow-hidden border" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
              {(['upcoming', 'past', 'all'] as const).map(s => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className="flex-1 py-1.5 text-xs font-medium capitalize transition-colors"
                  style={{
                    backgroundColor: statusFilter === s ? `${homeTheme.accents.primary}22` : 'transparent',
                    color: statusFilter === s ? homeTheme.accents.primary : homeTheme.text.muted,
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
            {canManage && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="w-full py-2 rounded-lg text-sm font-semibold text-white"
                style={{ backgroundColor: homeTheme.accents.primary }}
              >
                + New Meeting
              </button>
            )}
          </div>

          {/* Meeting list */}
          <div className="flex-1 overflow-y-auto">
            {isLoadingList ? (
              <div className="flex items-center justify-center p-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
              </div>
            ) : meetings.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                  No {statusFilter !== 'all' ? statusFilter : ''} meetings found.
                </p>
                {canManage && statusFilter === 'upcoming' && (
                  <button
                    onClick={() => setShowCreateModal(true)}
                    className="mt-3 text-sm underline"
                    style={{ color: homeTheme.accents.primary }}
                  >
                    Create the first one
                  </button>
                )}
              </div>
            ) : meetings.map(meeting => {
              const isSelected = meeting.meeting_id === selectedMeetingId;
              return (
                <button
                  key={meeting.meeting_id}
                  onClick={() => setSelectedMeetingId(meeting.meeting_id)}
                  className="w-full text-left px-4 py-3 border-b transition-colors"
                  style={{
                    borderColor: `${homeTheme.accents.primary}11`,
                    backgroundColor: isSelected ? `${homeTheme.accents.primary}11` : 'transparent',
                  }}
                  onMouseEnter={e => { if (!isSelected) e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}08`; }}
                  onMouseLeave={e => { if (!isSelected) e.currentTarget.style.backgroundColor = 'transparent'; }}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <p className="text-sm font-medium truncate" style={{ color: homeTheme.text.primary }}>
                      {meeting.title}
                    </p>
                    <StatusBadge status={meeting.status} />
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                      {new Date(meeting.scheduled_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      {' '}at{' '}
                      {new Date(meeting.scheduled_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                    {(() => { const rel = formatRelativeTime(meeting.scheduled_at); return (
                      <span className="text-xs font-medium" style={{ color: rel.color }}>{rel.text}</span>
                    ); })()}
                  </div>
                  {(meeting.invitee_count ?? 0) > 0 && (
                    <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                      {meeting.invitee_count} invited · {meeting.present_count} present · {meeting.pending_count} pending
                    </p>
                  )}
                  {meeting.recurrence && meeting.recurrence !== 'once' && (
                    <p className="text-xs mt-0.5" style={{ color: homeTheme.accents.primary }}>
                      {meeting.recurrence}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {totalMeetings > meetings.length && (
            <div className="p-3 border-t text-center" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
              <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                Showing {meetings.length} of {totalMeetings}
              </p>
            </div>
          )}
        </div>

        {/* ── Right panel: detail ────────────────────────────────────────── */}
        <div className={`flex-1 ${selectedMeetingId === null ? 'hidden md:flex md:items-center md:justify-center' : 'flex flex-col'}`}>
          {selectedMeetingId === null ? (
            <div className="text-center" style={{ color: homeTheme.text.muted }}>
              <svg className="w-12 h-12 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <p className="text-sm">Select a meeting to view details</p>
            </div>
          ) : isLoadingDetail ? (
            <div className="flex items-center justify-center p-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: homeTheme.accents.primary }} />
            </div>
          ) : detailMeeting ? (
            <div
              className="rounded-xl border overflow-hidden"
              style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}
            >
              {/* Detail header */}
              <div className="px-5 py-4 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                {/* Back button (mobile only) */}
                <button
                  className="md:hidden flex items-center gap-1 text-sm mb-3"
                  style={{ color: homeTheme.text.muted }}
                  onClick={() => setSelectedMeetingId(null)}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                  </svg>
                  Back
                </button>

                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
                        {detailMeeting.title}
                      </h3>
                      <StatusBadge status={detailMeeting.status} />
                    </div>
                    <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                      {new Date(detailMeeting.scheduled_at).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })}
                    </p>
                    {detailMeeting.recurrence && detailMeeting.recurrence !== 'once' && (
                      <p className="text-xs mt-0.5 capitalize" style={{ color: homeTheme.accents.primary }}>
                        {detailMeeting.recurrence} series
                      </p>
                    )}
                  </div>

                  {/* Action buttons */}
                  {canManage && (
                    <div className="flex flex-wrap gap-2">
                      {detailMeeting.status === 'upcoming' && (
                        <button
                          onClick={handleStart}
                          disabled={actionLoading === 'start'}
                          className="px-3 py-1.5 rounded-lg text-sm font-medium text-white disabled:opacity-50"
                          style={{ backgroundColor: '#22c55e' }}
                        >
                          {actionLoading === 'start' ? '…' : 'Start Meeting'}
                        </button>
                      )}
                      {detailMeeting.status === 'in_progress' && (
                        <button
                          onClick={handleEnd}
                          disabled={actionLoading === 'end'}
                          className="px-3 py-1.5 rounded-lg text-sm font-medium text-white disabled:opacity-50"
                          style={{ backgroundColor: '#ef4444' }}
                        >
                          {actionLoading === 'end' ? '…' : 'End Meeting'}
                        </button>
                      )}
                      {(detailMeeting.status === 'in_progress' || detailMeeting.status === 'completed') && (
                        <button
                          onClick={() => setShowNotesEditor(true)}
                          className="px-3 py-1.5 rounded-lg text-sm font-medium border"
                          style={{ borderColor: `${homeTheme.accents.primary}44`, color: homeTheme.accents.primary }}
                        >
                          {detailMeeting.notes ? 'Edit Minutes' : 'Write Minutes'}
                        </button>
                      )}
                      {detailMeeting.status === 'completed' && detailMeeting.notes && !detailMeeting.notes_posted && (
                        <button
                          onClick={handlePostNotes}
                          disabled={actionLoading === 'post'}
                          className="px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50"
                          style={{ backgroundColor: '#5865F222', color: '#7289da' }}
                        >
                          {actionLoading === 'post' ? '…' : 'Post Minutes to Discord'}
                        </button>
                      )}
                      {(detailMeeting.status === 'in_progress' || detailMeeting.status === 'completed') && (
                        <button
                          onClick={openEditTimes}
                          className="px-3 py-1.5 rounded-lg text-sm font-medium border"
                          style={{ borderColor: `${homeTheme.accents.primary}44`, color: homeTheme.text.secondary }}
                        >
                          Edit Times
                        </button>
                      )}
                      {detailMeeting.status !== 'in_progress' && (
                        <button
                          onClick={handleDelete}
                          disabled={actionLoading === 'delete'}
                          className="px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50"
                          style={{ backgroundColor: '#ef444411', color: '#f87171' }}
                        >
                          {actionLoading === 'delete' ? '…' : 'Delete'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {detailMeeting.notes_posted && (
                  <p className="text-xs mt-2" style={{ color: '#4ade80' }}>
                    Minutes posted to Discord
                  </p>
                )}

                {actionError && (
                  <p className="text-sm mt-2 px-3 py-2 rounded-lg"
                    style={{ backgroundColor: '#ef444422', color: '#f87171' }}>
                    {actionError}
                  </p>
                )}
              </div>

              <div className="p-5 space-y-6 overflow-y-auto" style={{ maxHeight: 'calc(100vh - 280px)' }}>
                {/* Meta info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {detailMeeting.voice_channel_id && (
                    <div>
                      <p className="text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>Voice Channel</p>
                      <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                        {channelNameMap[detailMeeting.voice_channel_id] ?? detailMeeting.voice_channel_id}
                      </p>
                    </div>
                  )}
                  {detailMeeting.notify_channel_id && (
                    <div>
                      <p className="text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>Minutes Channel</p>
                      <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                        {channelNameMap[detailMeeting.notify_channel_id] ?? detailMeeting.notify_channel_id}
                      </p>
                    </div>
                  )}
                </div>

                {/* Calendar export */}
                {(detailMeeting.status === 'upcoming' || detailMeeting.status === 'in_progress') && (
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={googleCalUrl(detailMeeting)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm border"
                      style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
                    >
                      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      Add to Google Calendar
                    </a>
                    <button
                      onClick={handleDownloadIcs}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm border"
                      style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
                    >
                      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                      Download .ics
                    </button>
                  </div>
                )}

                {/* Download minutes */}
                {detailMeeting.status === 'completed' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={handleDownloadMinutes}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm border"
                      style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
                    >
                      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      Download Minutes (.docx)
                    </button>
                  </div>
                )}

                {/* Notes preview */}
                {detailMeeting.notes ? (
                  <div>
                    <p className="text-xs font-medium mb-2" style={{ color: homeTheme.text.muted }}>Minutes</p>
                    <div
                      className="px-4 py-3 rounded-lg"
                      style={{ backgroundColor: homeTheme.background.primary }}
                      data-color-mode="dark"
                    >
                      <MDEditor.Markdown
                        source={detailMeeting.notes}
                        style={{
                          backgroundColor: 'transparent',
                          color: homeTheme.text.secondary,
                          fontSize: '13px',
                          fontFamily: 'inherit',
                        }}
                      />
                      {canManage && (detailMeeting.status === 'in_progress' || detailMeeting.status === 'completed') && (
                        <p className="text-xs mt-2" style={{ color: homeTheme.text.muted }}>
                          Click "Edit Minutes" to edit.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="px-4 py-3 rounded-lg" style={{ backgroundColor: homeTheme.background.primary }}>
                    <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                      No minutes yet.
                      {canManage && (detailMeeting.status === 'in_progress' || detailMeeting.status === 'completed') && (
                        <> <button onClick={() => setShowNotesEditor(true)} className="underline" style={{ color: homeTheme.accents.primary }}>Write minutes</button>.</>
                      )}
                    </p>
                  </div>
                )}

                {/* Action items */}
                {meetingTasks.length > 0 && (
                  <div>
                    <p className="text-xs font-medium mb-2" style={{ color: homeTheme.text.muted }}>
                      Action Items ({meetingTasks.length})
                    </p>
                    <div className="rounded-lg border overflow-hidden" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                      {meetingTasks.map((task, idx) => {
                        const STATUS_COLOR: Record<string, string> = {
                          pending: '#60a5fa',
                          in_progress: '#fbbf24',
                          completed: '#4ade80',
                          cancelled: '#71717a',
                        };
                        const STATUS_LABEL: Record<string, string> = {
                          pending: 'Pending',
                          in_progress: 'In progress',
                          completed: 'Done',
                          cancelled: 'Cancelled',
                        };
                        const PRIORITY_COLOR: Record<string, string> = {
                          low: '#71717a', medium: '#60a5fa', high: '#fbbf24', urgent: '#f87171',
                        };
                        return (
                          <button
                            key={task.task_id}
                            type="button"
                            onClick={() => setSearchParams({ tab: 'tasks', task: String(task.task_id) })}
                            className="w-full flex items-start gap-3 px-4 py-3 border-b last:border-b-0 text-left transition-colors hover:opacity-80"
                            style={{ borderColor: `${homeTheme.accents.primary}11`, backgroundColor: idx % 2 === 0 ? 'transparent' : `${homeTheme.accents.primary}04` }}
                          >
                            <span
                              className="mt-1 shrink-0 w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: STATUS_COLOR[task.status] ?? '#71717a' }}
                              title={STATUS_LABEL[task.status]}
                            />
                            <div className="flex-1 min-w-0">
                              <p
                                className="text-sm font-medium"
                                style={{ color: homeTheme.text.primary, textDecoration: task.status === 'cancelled' ? 'line-through' : 'none', opacity: task.status === 'completed' ? 0.6 : 1 }}
                              >
                                {task.title}
                              </p>
                              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                {task.assigned_to_name || task.assigned_to_username ? (
                                  <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                                    {task.assigned_to_name || task.assigned_to_username}
                                  </span>
                                ) : null}
                                {task.due_date && (
                                  <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                                    Due {new Date(task.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                                  </span>
                                )}
                                <span
                                  className="text-xs px-1.5 py-0.5 rounded font-medium"
                                  style={{ backgroundColor: `${PRIORITY_COLOR[task.priority]}18`, color: PRIORITY_COLOR[task.priority] }}
                                >
                                  {task.priority}
                                </span>
                              </div>
                            </div>
                            <span className="text-xs shrink-0 mt-0.5" style={{ color: STATUS_COLOR[task.status] }}>
                              {STATUS_LABEL[task.status]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Invitees table */}
                <div>
                  <p className="text-xs font-medium mb-2" style={{ color: homeTheme.text.muted }}>
                    Attendance ({invitees.length} invited)
                  </p>
                  {invitees.length === 0 ? (
                    <p className="text-sm" style={{ color: homeTheme.text.muted }}>No invitees.</p>
                  ) : (
                    <div className="rounded-lg border overflow-hidden" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                      <table className="w-full text-sm">
                        <thead>
                          <tr style={{ backgroundColor: homeTheme.background.primary }}>
                            <th className="text-left px-4 py-2 text-xs font-medium" style={{ color: homeTheme.text.muted }}>Member</th>
                            <th className="text-left px-4 py-2 text-xs font-medium" style={{ color: homeTheme.text.muted }}>Attendance</th>
                          </tr>
                        </thead>
                        <tbody>
                          {invitees.map(inv => (
                            <tr key={inv.invitee_id} className="border-t" style={{ borderColor: `${homeTheme.accents.primary}11` }}>
                              <td className="px-4 py-2.5">
                                <span style={{ color: homeTheme.text.primary }}>
                                  {inv.display_name || inv.username}
                                </span>
                              </td>
                              <td className="px-4 py-2.5">
                                {canManage ? (
                                  <select
                                    value={inv.attendance}
                                    onChange={e => handleAttendanceChange(inv.user_id, e.target.value as MeetingInvitee['attendance'])}
                                    className="px-2 py-1 rounded border text-xs outline-none"
                                    style={{
                                      ...inputStyle,
                                      color: ATTENDANCE_COLORS[inv.attendance],
                                      fontSize: '12px',
                                    }}
                                  >
                                    <option value="pending">? Pending</option>
                                    <option value="present">Present</option>
                                    <option value="apology">Apology</option>
                                    <option value="absent">Absent</option>
                                  </select>
                                ) : (
                                  <span
                                    className="text-xs px-2 py-0.5 rounded-full font-medium"
                                    style={{ color: ATTENDANCE_COLORS[inv.attendance] }}
                                  >
                                    {ATTENDANCE_LABELS[inv.attendance]}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Manual attendees */}
                {(detailMeeting.manual_attendees ?? []).length > 0 && (
                  <div>
                    <p className="text-xs font-medium mb-2" style={{ color: homeTheme.text.muted }}>
                      Manual Attendees <span style={{ color: homeTheme.text.muted }}>(guests - not tracked)</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {detailMeeting.manual_attendees.map((name, i) => (
                        <span key={i} className="px-2 py-0.5 rounded-full text-xs"
                          style={{ backgroundColor: `${homeTheme.accents.primary}15`, color: homeTheme.text.secondary }}>
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Reminders */}
                {reminders.length > 0 && (
                  <div>
                    <p className="text-xs font-medium mb-2" style={{ color: homeTheme.text.muted }}>Reminders</p>
                    <div className="space-y-1">
                      {reminders.map(r => (
                        <div key={r.reminder_id} className="flex items-center gap-2 text-xs" style={{ color: homeTheme.text.secondary }}>
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: r.sent ? '#4ade80' : homeTheme.text.muted }}
                          />
                          <span>{r.offset_label ?? 'Reminder'}</span>
                          <span style={{ color: homeTheme.text.muted }}>
                            - {new Date(r.remind_at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}
                          </span>
                          {r.sent && <span style={{ color: '#4ade80' }}>sent</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="text-center p-8" style={{ color: homeTheme.text.muted }}>
              <p className="text-sm">Meeting not found.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default MeetingsManagement;
