import { useState, useEffect, useCallback } from 'react';
import homeTheme from '../../config/homeTheme';

interface WelfareTicket {
  ticket_id: number;
  ticket_ref: string;
  subject: string;
  description: string;
  category: string;
  urgency: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  is_anonymous: boolean;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  discord_thread_id: string | null;
  subject_user_id: number | null;
  subject_username: string | null;
  subject_display_name: string | null;
  reporter_id: number | null;
  reporter_username: string | null;
  reporter_display_name: string | null;
  assigned_to: number | null;
  assigned_display_name: string | null;
}

interface CommitteeMember {
  user_id: number;
  username: string;
  display_name: string;
}

interface WelfareActivity {
  activity_id: number;
  type: 'note' | 'status_change' | 'assigned';
  content: string | null;
  created_at: string;
  user_display_name: string | null;
  user_username: string | null;
}

const CATEGORY_LABELS: Record<string, string> = {
  mental_health: 'Mental Health',
  conflict: 'Conflict',
  attendance: 'Attendance',
  academic: 'Academic',
  other: 'Other',
};

const URGENCY_STYLE: Record<string, { bg: string; text: string }> = {
  high:   { bg: 'rgba(239,68,68,0.12)',    text: '#f87171' },
  medium: { bg: 'rgba(234,179,8,0.12)',     text: '#fbbf24' },
  low:    { bg: 'rgba(34,197,94,0.12)',     text: '#4ade80' },
};

const STATUS_STYLE: Record<string, { bg: string; text: string }> = {
  open:        { bg: 'rgba(239,68,68,0.12)',    text: '#f87171' },
  in_progress: { bg: 'rgba(234,179,8,0.12)',     text: '#fbbf24' },
  resolved:    { bg: 'rgba(34,197,94,0.12)',     text: '#4ade80' },
  closed:      { bg: 'rgba(100,116,139,0.12)',   text: '#94a3b8' },
};

const HeartIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
  </svg>
);

const relativeTime = (dateStr: string) => {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(dateStr).toLocaleDateString();
};

const STATUS_ACTION_LABELS: Record<string, string> = {
  open: 'reopened the ticket',
  in_progress: 'marked as In Progress',
  resolved: 'resolved the ticket',
  closed: 'closed the ticket',
};

interface WelfareTrackingProps {
  uniId: number;
}

const WelfareTracking = ({ uniId }: WelfareTrackingProps) => {
  const [tickets, setTickets] = useState<WelfareTicket[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [uniIsPremium, setUniIsPremium] = useState(false);
  const [welfareForumChannelId, setWelfareForumChannelId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('open');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(1);
  const LIMIT = 25;

  // Discord import
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ imported: number; skipped: number; totalFound?: number; debug?: string } | null>(null);
  const [importError, setImportError] = useState('');

  // New ticket form
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    subject: '',
    description: '',
    category: 'other',
    urgency: 'medium',
    subject_username: '',
  });
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Detail panel
  const [selected, setSelected] = useState<WelfareTicket | null>(null);
  const [assignTo, setAssignTo] = useState('');
  const [committeeMembers, setCommitteeMembers] = useState<CommitteeMember[]>([]);
  const [detailSaving, setDetailSaving] = useState(false);
  const [detailError, setDetailError] = useState('');

  // Activity / notes
  const [activity, setActivity] = useState<WelfareActivity[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState('');

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
    if (statusFilter) params.set('status', statusFilter);
    if (categoryFilter) params.set('category', categoryFilter);
    try {
      const res = await fetch(`/api/committee/${uniId}/welfare-tickets?${params}`, { credentials: 'include' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setFetchError(res.status === 403 ? 'You do not have permission to view welfare tickets.' : (err.error || 'Failed to load tickets.'));
        setTickets([]);
        setTotal(0);
        return;
      }
      setFetchError('');
      const data = await res.json();
      setTickets(data.tickets || []);
      setTotal(data.total || 0);
      setUniIsPremium(data.uni_is_premium || false);
      setWelfareForumChannelId(data.welfare_forum_channel_id || null);
    } catch {
      setFetchError('Failed to load tickets.');
      setTickets([]);
    } finally {
      setLoading(false);
    }
  }, [uniId, statusFilter, categoryFilter, page]);

  useEffect(() => { fetchTickets(); }, [fetchTickets]);

  useEffect(() => {
    fetch(`/api/committee/${uniId}/members`, { credentials: 'include' })
      .then(r => r.json())
      .then(d => setCommitteeMembers(d.members || []))
      .catch(() => {});
  }, [uniId]);

  const fetchActivity = useCallback(async (ticketId: number) => {
    setActivityLoading(true);
    try {
      const res = await fetch(`/api/committee/${uniId}/welfare-tickets/${ticketId}/activity`, { credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      setActivity(data.activity || []);
    } catch {
      // silently fail — activity is supplementary
    } finally {
      setActivityLoading(false);
    }
  }, [uniId]);

  const openTicket = (t: WelfareTicket) => {
    setSelected(t);
    setAssignTo(String(t.assigned_to || ''));
    setDetailError('');
    setNoteText('');
    setNoteError('');
    setActivity([]);
    fetchActivity(t.ticket_id);
  };

  const submitNewTicket = async () => {
    if (!form.subject.trim() || !form.description.trim()) return;
    setFormSaving(true);
    setFormError('');
    try {
      const res = await fetch(`/api/committee/${uniId}/welfare-tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create ticket');
      setShowForm(false);
      setForm({ subject: '', description: '', category: 'other', urgency: 'medium', subject_username: '' });
      fetchTickets();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'An error occurred');
    } finally {
      setFormSaving(false);
    }
  };

  const updateTicket = async (ticketId: number, patch: Record<string, unknown>) => {
    setDetailSaving(true);
    setDetailError('');
    try {
      const res = await fetch(`/api/committee/${uniId}/welfare-tickets/${ticketId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update ticket');
      // Keep panel open — optimistically reflect changes and refresh activity
      if (patch.status) {
        setSelected(prev => prev ? { ...prev, status: patch.status as WelfareTicket['status'] } : prev);
      }
      if (patch.urgency) {
        setSelected(prev => prev ? { ...prev, urgency: patch.urgency as WelfareTicket['urgency'] } : prev);
      }
      if (patch.assigned_to !== undefined) {
        const member = committeeMembers.find(m => String(m.user_id) === String(patch.assigned_to));
        setSelected(prev => prev ? {
          ...prev,
          assigned_to: patch.assigned_to ? Number(patch.assigned_to) : null,
          assigned_display_name: member?.display_name ?? null,
        } : prev);
      }
      fetchTickets();
      fetchActivity(ticketId);
    } catch (e) {
      setDetailError(e instanceof Error ? e.message : 'An error occurred');
    } finally {
      setDetailSaving(false);
    }
  };

  const addNote = async () => {
    if (!selected || !noteText.trim()) return;
    setNoteSaving(true);
    setNoteError('');
    try {
      const res = await fetch(`/api/committee/${uniId}/welfare-tickets/${selected.ticket_id}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ content: noteText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add note');
      setNoteText('');
      setActivity(prev => [...prev, data.activity]);
    } catch (e) {
      setNoteError(e instanceof Error ? e.message : 'Failed to add note');
    } finally {
      setNoteSaving(false);
    }
  };

  const handleDiscordImport = async () => {
    setImporting(true);
    setImportError('');
    setImportResult(null);
    try {
      const res = await fetch(`/api/committee/${uniId}/welfare-tickets/import-discord`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import failed');
      setImportResult({ imported: data.imported, skipped: data.skipped, totalFound: data.total_found, debug: data.debug });
      if (data.imported > 0) fetchTickets();
    } catch (e) {
      setImportError(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const totalPages = Math.ceil(total / LIMIT);

  const inputStyle = {
    backgroundColor: homeTheme.background.primary,
    borderColor: `${homeTheme.accents.primary}33`,
    color: homeTheme.text.primary,
  };

  return (
    <div>
      {/* Header */}
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <div className="flex items-center gap-2" style={{ color: homeTheme.accents.primary }}>
          <HeartIcon />
          <h2 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>Welfare Tracking</h2>
        </div>
        <span className="text-sm px-2.5 py-0.5 rounded-full"
          style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}>
          {total} ticket{total !== 1 ? 's' : ''}
        </span>
        <div className="flex-1" />
        {/* Discord import — premium only */}
        {uniIsPremium && welfareForumChannelId ? (
          <button
            onClick={handleDiscordImport}
            disabled={importing}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium disabled:opacity-50"
            style={{ backgroundColor: 'rgba(88,101,242,0.15)', color: '#7289da' }}
          >
            <svg viewBox="0 0 24 24" width={15} height={15} fill="currentColor">
              <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z"/>
            </svg>
            {importing ? 'Importing...' : 'Import from Discord'}
          </button>
        ) : uniIsPremium && !welfareForumChannelId ? (
          <span className="text-xs px-2 py-1 rounded" style={{ color: homeTheme.text.muted }}>
            No forum channel set in Discord Settings
          </span>
        ) : null}
        <button
          onClick={() => setShowForm(v => !v)}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
          style={{ backgroundColor: homeTheme.accents.primary }}
        >
          {showForm ? 'Cancel' : '+ New Ticket'}
        </button>
      </div>

      {/* Discord import feedback */}
      {importResult && (
        <div className="mb-4 px-4 py-2 rounded-lg text-sm space-y-0.5"
          style={{ backgroundColor: importResult.imported > 0 ? 'rgba(34,197,94,0.1)' : 'rgba(234,179,8,0.1)', color: importResult.imported > 0 ? '#4ade80' : '#facc15' }}>
          <div>
            {importResult.totalFound !== undefined && importResult.totalFound > 0
              ? `Found ${importResult.totalFound} post${importResult.totalFound !== 1 ? 's' : ''} — imported ${importResult.imported}, ${importResult.skipped} already existed.`
              : `Imported ${importResult.imported} ticket${importResult.imported !== 1 ? 's' : ''}, ${importResult.skipped} already existed.`
            }
          </div>
          {importResult.debug && (
            <div className="text-xs opacity-80">{importResult.debug}</div>
          )}
        </div>
      )}
      {importError && (
        <div className="mb-4 px-4 py-2 rounded-lg text-sm"
          style={{ backgroundColor: 'rgba(239,68,68,0.1)', color: '#f87171' }}>
          {importError}
        </div>
      )}

      {/* New Ticket Form */}
      {showForm && (
        <div className="rounded-xl p-5 mb-6 border space-y-4"
          style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}>
          <h3 className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>New Welfare Ticket</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium block mb-1" style={{ color: homeTheme.text.muted }}>Subject *</label>
              <input
                className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
                style={inputStyle}
                value={form.subject}
                onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                maxLength={200}
                placeholder="Brief description of the concern"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1" style={{ color: homeTheme.text.muted }}>Member (username, optional)</label>
              <input
                className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
                style={inputStyle}
                value={form.subject_username}
                onChange={e => setForm(f => ({ ...f, subject_username: e.target.value }))}
                placeholder="username"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1" style={{ color: homeTheme.text.muted }}>Category</label>
              <select
                className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
                style={inputStyle}
                value={form.category}
                onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
              >
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1" style={{ color: homeTheme.text.muted }}>Urgency</label>
              <select
                className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
                style={inputStyle}
                value={form.urgency}
                onChange={e => setForm(f => ({ ...f, urgency: e.target.value }))}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: homeTheme.text.muted }}>Description *</label>
            <textarea
              rows={4}
              className="w-full px-3 py-2 rounded-lg border outline-none text-sm resize-none"
              style={inputStyle}
              value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              placeholder="Full details of the welfare concern..."
            />
          </div>

          {formError && <p className="text-sm" style={{ color: '#f87171' }}>{formError}</p>}

          <button
            onClick={submitNewTicket}
            disabled={formSaving || !form.subject.trim() || !form.description.trim()}
            className="px-5 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
            style={{ backgroundColor: homeTheme.accents.primary }}
          >
            {formSaving ? 'Creating...' : 'Create Ticket'}
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        <div className="overflow-x-auto">
        <div className="flex rounded-lg overflow-hidden border min-w-max" style={{ borderColor: `${homeTheme.accents.primary}33` }}>
          {['open', 'in_progress', 'resolved', 'closed', ''].map(s => (
            <button
              key={s || 'all'}
              onClick={() => { setStatusFilter(s); setPage(1); }}
              className="px-3 py-1.5 text-sm font-medium capitalize transition-colors"
              style={statusFilter === s
                ? { backgroundColor: homeTheme.accents.primary, color: '#fff' }
                : { backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.muted }}
            >
              {s === 'in_progress' ? 'In Progress' : s ? s.charAt(0).toUpperCase() + s.slice(1) : 'All'}
            </button>
          ))}
        </div>
        </div>

        <select
          value={categoryFilter}
          onChange={e => { setCategoryFilter(e.target.value); setPage(1); }}
          className="px-3 py-1.5 rounded-lg border text-sm outline-none"
          style={inputStyle}
        >
          <option value="">All Categories</option>
          {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>

      {/* Ticket List */}
      {loading ? (
        <div className="text-center py-12" style={{ color: homeTheme.text.muted }}>Loading...</div>
      ) : fetchError ? (
        <div className="text-center py-12" style={{ color: '#f87171' }}>{fetchError}</div>
      ) : tickets.length === 0 ? (
        <div className="text-center py-12" style={{ color: homeTheme.text.muted }}>No welfare tickets found.</div>
      ) : (
        <div className="space-y-3">
          {tickets.map(t => {
            const urgSt = URGENCY_STYLE[t.urgency];
            const statSt = STATUS_STYLE[t.status];
            return (
              <div
                key={t.ticket_id}
                className="rounded-xl p-4 border cursor-pointer transition-colors hover:opacity-90"
                style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}
                onClick={() => openTicket(t)}
              >
                <div className="flex items-start gap-3 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="text-xs font-mono font-semibold"
                        style={{ color: homeTheme.accents.primary }}>{t.ticket_ref}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full font-medium capitalize"
                        style={{ backgroundColor: urgSt.bg, color: urgSt.text }}>
                        {t.urgency}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full font-medium"
                        style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}>
                        {CATEGORY_LABELS[t.category]}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full font-medium capitalize"
                        style={{ backgroundColor: statSt.bg, color: statSt.text }}>
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-sm font-medium truncate" style={{ color: homeTheme.text.primary }}>{t.subject}</p>
                    <div className="flex items-center gap-3 mt-1 flex-wrap">
                      {t.subject_display_name && (
                        <span className="text-xs" style={{ color: homeTheme.text.secondary }}>
                          Member: {t.subject_display_name}
                        </span>
                      )}
                      {t.is_anonymous ? (
                        <span className="text-xs" style={{ color: homeTheme.text.muted }}>Anonymous Report</span>
                      ) : t.reporter_display_name ? (
                        <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                          by {t.reporter_display_name}
                        </span>
                      ) : null}
                      {t.assigned_display_name && (
                        <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                          Assigned: {t.assigned_display_name}
                        </span>
                      )}
                      <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                        {new Date(t.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center gap-2 mt-4 justify-end">
          <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
            className="px-3 py-1.5 rounded-lg text-sm disabled:opacity-40"
            style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}>
            Previous
          </button>
          <span className="text-sm" style={{ color: homeTheme.text.muted }}>
            Page {page} of {totalPages}
          </span>
          <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}
            className="px-3 py-1.5 rounded-lg text-sm disabled:opacity-40"
            style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}>
            Next
          </button>
        </div>
      )}

      {/* Detail Panel */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(0,0,0,0.7)' }}>
          <div className="w-full max-w-xl rounded-2xl overflow-y-auto max-h-[92vh] flex flex-col"
            style={{ backgroundColor: homeTheme.background.secondary, border: `1px solid ${homeTheme.accents.primary}33` }}>

            {/* Panel header */}
            <div className="flex items-start justify-between gap-3 p-6 pb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="text-xs font-mono font-semibold" style={{ color: homeTheme.accents.primary }}>
                    {selected.ticket_ref}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full font-medium capitalize"
                    style={{ backgroundColor: URGENCY_STYLE[selected.urgency].bg, color: URGENCY_STYLE[selected.urgency].text }}>
                    {selected.urgency}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full font-medium capitalize"
                    style={{ backgroundColor: STATUS_STYLE[selected.status].bg, color: STATUS_STYLE[selected.status].text }}>
                    {selected.status.replace('_', ' ')}
                  </span>
                </div>
                <h3 className="text-base font-semibold" style={{ color: homeTheme.text.primary }}>{selected.subject}</h3>
              </div>
              <button onClick={() => setSelected(null)} style={{ color: homeTheme.text.muted }} className="shrink-0 mt-0.5">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="px-6 pb-6 space-y-5">
              {/* Meta */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs font-medium mb-0.5" style={{ color: homeTheme.text.muted }}>Category</p>
                  <p style={{ color: homeTheme.text.secondary }}>{CATEGORY_LABELS[selected.category]}</p>
                </div>
                <div>
                  <p className="text-xs font-medium mb-0.5" style={{ color: homeTheme.text.muted }}>Opened</p>
                  <p style={{ color: homeTheme.text.secondary }}>{new Date(selected.created_at).toLocaleDateString()}</p>
                </div>
                <div>
                  <p className="text-xs font-medium mb-0.5" style={{ color: homeTheme.text.muted }}>Member Concerned</p>
                  <p style={{ color: homeTheme.text.secondary }}>{selected.subject_display_name || 'Not specified'}</p>
                </div>
                <div>
                  <p className="text-xs font-medium mb-0.5" style={{ color: homeTheme.text.muted }}>Reported By</p>
                  <p style={{ color: homeTheme.text.secondary }}>
                    {selected.is_anonymous ? 'Anonymous' : (selected.reporter_display_name || 'Committee')}
                  </p>
                </div>
              </div>

              {/* Discord thread link */}
              {selected.discord_thread_id && (
                <div className="flex items-center gap-2 text-sm"
                  style={{ color: '#7289da' }}>
                  <svg viewBox="0 0 24 24" width={14} height={14} fill="currentColor">
                    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z"/>
                  </svg>
                  <span className="text-xs">Discord thread linked</span>
                  <span className="text-xs font-mono opacity-60">#{selected.discord_thread_id}</span>
                </div>
              )}

              {/* Description */}
              <div>
                <p className="text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>Description</p>
                <p className="text-sm whitespace-pre-wrap rounded-lg px-3 py-2"
                  style={{ backgroundColor: homeTheme.background.primary, color: homeTheme.text.secondary,
                           border: `1px solid ${homeTheme.accents.primary}22` }}>
                  {selected.description}
                </p>
              </div>

              {/* Activity timeline */}
              <div>
                <p className="text-xs font-medium mb-3" style={{ color: homeTheme.text.muted }}>Activity</p>

                {activityLoading ? (
                  <p className="text-xs" style={{ color: homeTheme.text.muted }}>Loading activity...</p>
                ) : activity.length === 0 ? (
                  <p className="text-xs" style={{ color: homeTheme.text.muted }}>No activity yet.</p>
                ) : (
                  <div className="space-y-3">
                    {activity.map(a => {
                      const actor = a.user_display_name || 'Staff';
                      if (a.type === 'note') {
                        return (
                          <div key={a.activity_id} className="flex gap-2.5">
                            {/* dot */}
                            <div className="flex flex-col items-center mt-1">
                              <div className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: homeTheme.accents.primary }} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-baseline gap-2 mb-1">
                                <span className="text-xs font-semibold" style={{ color: homeTheme.text.primary }}>{actor}</span>
                                <span className="text-xs" style={{ color: homeTheme.text.muted }}>added a note · {relativeTime(a.created_at)}</span>
                              </div>
                              <p className="text-sm whitespace-pre-wrap rounded-lg px-3 py-2"
                                style={{ backgroundColor: homeTheme.background.primary, color: homeTheme.text.secondary,
                                         border: `1px solid ${homeTheme.accents.primary}22` }}>
                                {a.content}
                              </p>
                            </div>
                          </div>
                        );
                      }
                      // status_change or assigned — single line event
                      let label = '';
                      if (a.type === 'status_change') {
                        label = STATUS_ACTION_LABELS[a.content || ''] || `changed status to ${a.content}`;
                      } else if (a.type === 'assigned') {
                        label = `assigned to ${a.content}`;
                      }
                      return (
                        <div key={a.activity_id} className="flex items-center gap-2.5">
                          <div className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: `${homeTheme.accents.primary}55` }} />
                          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                            <span style={{ color: homeTheme.text.secondary }}>{actor}</span>
                            {' '}{label}
                            {' '}· {relativeTime(a.created_at)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Add note */}
                <div className="mt-4 space-y-2">
                  <textarea
                    rows={3}
                    className="w-full px-3 py-2 rounded-lg border outline-none text-sm resize-none"
                    style={inputStyle}
                    placeholder="Add a note..."
                    value={noteText}
                    onChange={e => setNoteText(e.target.value)}
                    maxLength={2000}
                  />
                  {noteError && <p className="text-xs" style={{ color: '#f87171' }}>{noteError}</p>}
                  <button
                    onClick={addNote}
                    disabled={noteSaving || !noteText.trim()}
                    className="px-4 py-1.5 rounded-lg text-sm font-medium text-white disabled:opacity-50"
                    style={{ backgroundColor: homeTheme.accents.primary }}
                  >
                    {noteSaving ? 'Saving...' : 'Add Note'}
                  </button>
                </div>
              </div>

              {/* Divider */}
              <div style={{ borderTop: `1px solid ${homeTheme.accents.primary}18` }} />

              {/* Urgency + Assign row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium block mb-1" style={{ color: homeTheme.text.muted }}>Urgency</label>
                  <select
                    className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
                    style={inputStyle}
                    value={selected.urgency}
                    onChange={e => updateTicket(selected.ticket_id, { urgency: e.target.value })}
                    disabled={detailSaving}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1" style={{ color: homeTheme.text.muted }}>Assign To</label>
                  <select
                    className="w-full px-3 py-2 rounded-lg border outline-none text-sm"
                    style={inputStyle}
                    value={assignTo}
                    onChange={e => setAssignTo(e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {committeeMembers.map(m => (
                      <option key={m.user_id} value={m.user_id}>{m.display_name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {detailError && <p className="text-sm" style={{ color: '#f87171' }}>{detailError}</p>}

              {/* Actions */}
              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={() => updateTicket(selected.ticket_id, { assigned_to: assignTo || null })}
                  disabled={detailSaving}
                  className="px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50"
                  style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                >
                  {detailSaving ? 'Saving...' : 'Save Assignment'}
                </button>
                {selected.status !== 'in_progress' && (
                  <button
                    onClick={() => updateTicket(selected.ticket_id, { status: 'in_progress' })}
                    disabled={detailSaving}
                    className="px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50"
                    style={{ backgroundColor: 'rgba(234,179,8,0.15)', color: '#fbbf24', border: '1px solid rgba(234,179,8,0.3)' }}
                  >
                    Mark In Progress
                  </button>
                )}
                {selected.status !== 'resolved' && (
                  <button
                    onClick={() => updateTicket(selected.ticket_id, { status: 'resolved' })}
                    disabled={detailSaving}
                    className="px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50"
                    style={{ backgroundColor: 'rgba(34,197,94,0.12)', color: '#4ade80', border: '1px solid rgba(34,197,94,0.25)' }}
                  >
                    Mark Resolved
                  </button>
                )}
                {selected.status !== 'closed' && (
                  <button
                    onClick={() => updateTicket(selected.ticket_id, { status: 'closed' })}
                    disabled={detailSaving}
                    className="px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50"
                    style={{ backgroundColor: 'rgba(100,116,139,0.12)', color: '#94a3b8', border: '1px solid rgba(100,116,139,0.25)' }}
                  >
                    Close
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WelfareTracking;
