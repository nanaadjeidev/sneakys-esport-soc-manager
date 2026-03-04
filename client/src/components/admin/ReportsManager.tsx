import { useState, useEffect, useCallback } from 'react';
import homeTheme from '../../config/homeTheme';
import Modal from './shared/Modal';

interface Report {
  report_id: number;
  report_type: 'uni_page' | 'team' | 'user_profile' | 'template';
  target_id: number;
  reason: string;
  description: string | null;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  created_at: string;
  resolved_at: string | null;
  resolution_note: string | null;
  reporter_id: number;
  reporter_username: string;
  reporter_display_name: string;
  resolver_username: string | null;
}

const REASON_LABELS: Record<string, string> = {
  harassment: 'Harassment',
  spam: 'Spam',
  inappropriate_content: 'Inappropriate Content',
  impersonation: 'Impersonation',
  other: 'Other',
};

const STATUS_COLOURS: Record<string, { bg: string; text: string }> = {
  open:       { bg: 'rgba(239,68,68,0.12)',    text: '#f87171' },
  reviewing:  { bg: 'rgba(234,179,8,0.12)',     text: '#fbbf24' },
  resolved:   { bg: 'rgba(34,197,94,0.12)',     text: '#4ade80' },
  dismissed:  { bg: 'rgba(100,116,139,0.12)',   text: '#94a3b8' },
};

const TYPE_LABELS: Record<string, string> = {
  uni_page:     'University Page',
  team:         'Team',
  user_profile: 'User Profile',
  template:     'Template',
};

const FlagIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M3 21V4m0 0l9-1 9 1v12l-9-1-9 1" />
  </svg>
);

const ReportsManager = () => {
  const [reports, setReports] = useState<Report[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('open');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const LIMIT = 25;

  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [actionSaving, setActionSaving] = useState(false);
  const [actionError, setActionError] = useState('');

  const fetchReports = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
    if (statusFilter) params.set('status', statusFilter);
    if (typeFilter) params.set('type', typeFilter);
    try {
      const res = await fetch(`/api/admin/reports?${params}`, { credentials: 'include' });
      const data = await res.json();
      setReports(data.reports || []);
      setTotal(data.total || 0);
    } catch {
      setReports([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, page]);

  useEffect(() => { fetchReports(); }, [fetchReports]);

  const handleStatusChange = (filter: string) => {
    setStatusFilter(filter);
    setPage(1);
  };

  const updateReport = async (reportId: number, status: string) => {
    setActionSaving(true);
    setActionError('');
    try {
      const res = await fetch(`/api/admin/reports/${reportId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status, resolution_note: resolutionNote }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Failed to update report');
      }
      setSelectedReport(null);
      setResolutionNote('');
      fetchReports();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'An error occurred');
    } finally {
      setActionSaving(false);
    }
  };

  const targetLink = (r: Report) => {
    if (r.report_type === 'uni_page')     return `/university/${r.target_id}`;
    if (r.report_type === 'team')         return `/team/${r.target_id}`;
    if (r.report_type === 'user_profile') return `/user/${r.target_id}`;
    return null;
  };

  const totalPages = Math.ceil(total / LIMIT);

  const inputStyle = {
    backgroundColor: homeTheme.background.primary,
    borderColor: `${homeTheme.accents.primary}33`,
    color: homeTheme.text.primary,
  };

  return (
    <div>
      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <div className="flex items-center gap-2" style={{ color: homeTheme.accents.primary }}>
          <FlagIcon />
          <h1 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>Reports</h1>
        </div>
        <span className="text-sm px-2.5 py-0.5 rounded-full"
          style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}>
          {total} total
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        {/* Status tabs */}
        <div className="overflow-x-auto">
        <div className="flex rounded-lg overflow-hidden border min-w-max" style={{ borderColor: `${homeTheme.accents.primary}33` }}>
          {['open', 'reviewing', 'resolved', 'dismissed', ''].map(s => (
            <button
              key={s || 'all'}
              onClick={() => handleStatusChange(s)}
              className="px-3 py-1.5 text-sm font-medium capitalize transition-colors"
              style={statusFilter === s
                ? { backgroundColor: homeTheme.accents.primary, color: '#fff' }
                : { backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.muted }}
            >
              {s || 'All'}
            </button>
          ))}
        </div>
        </div>

        {/* Type filter */}
        <select
          value={typeFilter}
          onChange={e => { setTypeFilter(e.target.value); setPage(1); }}
          className="px-3 py-1.5 rounded-lg border text-sm outline-none"
          style={inputStyle}
        >
          <option value="">All Types</option>
          {Object.entries(TYPE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="text-center py-12" style={{ color: homeTheme.text.muted }}>Loading...</div>
      ) : reports.length === 0 ? (
        <div className="text-center py-12" style={{ color: homeTheme.text.muted }}>No reports found.</div>
      ) : (
        <div className="rounded-xl overflow-x-auto border" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
          <table className="w-full text-sm min-w-[580px]">
            <thead>
              <tr style={{ backgroundColor: homeTheme.background.secondary }}>
                {['Type', 'Target', 'Reason', 'Reporter', 'Date', 'Status', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 font-semibold text-xs uppercase tracking-wider"
                    style={{ color: homeTheme.text.muted }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {reports.map(r => {
                const link = targetLink(r);
                const sc = STATUS_COLOURS[r.status] || STATUS_COLOURS.open;
                return (
                  <tr key={r.report_id} className="border-t"
                    style={{ borderColor: `${homeTheme.accents.primary}11` }}>
                    <td className="px-4 py-3">
                      <span className="text-xs px-2 py-0.5 rounded-full font-medium"
                        style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}>
                        {TYPE_LABELS[r.report_type] || r.report_type}
                      </span>
                    </td>
                    <td className="px-4 py-3" style={{ color: homeTheme.text.secondary }}>
                      {link ? (
                        <a href={link} target="_blank" rel="noopener noreferrer"
                          className="hover:underline underline-offset-2" style={{ color: homeTheme.accents.primary }}>
                          #{r.target_id}
                        </a>
                      ) : (
                        <span>#{r.target_id}</span>
                      )}
                    </td>
                    <td className="px-4 py-3" style={{ color: homeTheme.text.secondary }}>
                      {REASON_LABELS[r.reason] || r.reason}
                    </td>
                    <td className="px-4 py-3" style={{ color: homeTheme.text.muted }}>
                      @{r.reporter_username}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap" style={{ color: homeTheme.text.muted }}>
                      {new Date(r.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs px-2 py-0.5 rounded-full font-medium capitalize"
                        style={{ backgroundColor: sc.bg, color: sc.text }}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => { setSelectedReport(r); setResolutionNote(r.resolution_note || ''); setActionError(''); }}
                        className="text-xs px-2.5 py-1 rounded-lg font-medium"
                        style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center gap-2 mt-4 justify-end">
          <button
            disabled={page <= 1}
            onClick={() => setPage(p => p - 1)}
            className="px-3 py-1.5 rounded-lg text-sm disabled:opacity-40"
            style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
          >
            Previous
          </button>
          <span className="text-sm" style={{ color: homeTheme.text.muted }}>
            Page {page} of {totalPages}
          </span>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage(p => p + 1)}
            className="px-3 py-1.5 rounded-lg text-sm disabled:opacity-40"
            style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
          >
            Next
          </button>
        </div>
      )}

      {/* Review Modal */}
      {selectedReport && (
        <Modal
          isOpen={true}
          onClose={() => { setSelectedReport(null); setResolutionNote(''); setActionError(''); }}
          title={`Report #${selectedReport.report_id}`}
          maxWidth="max-w-lg"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs font-medium mb-0.5" style={{ color: homeTheme.text.muted }}>Type</p>
                <p style={{ color: homeTheme.text.secondary }}>{TYPE_LABELS[selectedReport.report_type]}</p>
              </div>
              <div>
                <p className="text-xs font-medium mb-0.5" style={{ color: homeTheme.text.muted }}>Target ID</p>
                <p style={{ color: homeTheme.text.secondary }}>#{selectedReport.target_id}</p>
              </div>
              <div>
                <p className="text-xs font-medium mb-0.5" style={{ color: homeTheme.text.muted }}>Reason</p>
                <p style={{ color: homeTheme.text.secondary }}>{REASON_LABELS[selectedReport.reason]}</p>
              </div>
              <div>
                <p className="text-xs font-medium mb-0.5" style={{ color: homeTheme.text.muted }}>Reported by</p>
                <p style={{ color: homeTheme.text.secondary }}>@{selectedReport.reporter_username}</p>
              </div>
            </div>

            {selectedReport.description && (
              <div>
                <p className="text-xs font-medium mb-1" style={{ color: homeTheme.text.muted }}>Description</p>
                <p className="text-sm rounded-lg px-3 py-2"
                  style={{ backgroundColor: homeTheme.background.primary, color: homeTheme.text.secondary,
                           border: `1px solid ${homeTheme.accents.primary}22` }}>
                  {selectedReport.description}
                </p>
              </div>
            )}

            <div>
              <label className="text-xs font-medium block mb-1" style={{ color: homeTheme.text.muted }}>
                Resolution Note (optional)
              </label>
              <textarea
                rows={3}
                value={resolutionNote}
                onChange={e => setResolutionNote(e.target.value)}
                placeholder="Add a note about your decision..."
                className="w-full px-3 py-2 rounded-lg border outline-none text-sm resize-none"
                style={inputStyle}
              />
            </div>

            {actionError && (
              <p className="text-sm" style={{ color: '#f87171' }}>{actionError}</p>
            )}

            <div className="flex gap-2 flex-wrap">
              {selectedReport.status !== 'reviewing' && (
                <button
                  onClick={() => updateReport(selectedReport.report_id, 'reviewing')}
                  disabled={actionSaving}
                  className="px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50"
                  style={{ backgroundColor: 'rgba(234,179,8,0.15)', color: '#fbbf24', border: '1px solid rgba(234,179,8,0.3)' }}
                >
                  Mark Reviewing
                </button>
              )}
              {selectedReport.status !== 'resolved' && (
                <button
                  onClick={() => updateReport(selectedReport.report_id, 'resolved')}
                  disabled={actionSaving}
                  className="px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50"
                  style={{ backgroundColor: 'rgba(34,197,94,0.12)', color: '#4ade80', border: '1px solid rgba(34,197,94,0.25)' }}
                >
                  {actionSaving ? 'Saving...' : 'Mark Resolved'}
                </button>
              )}
              {selectedReport.status !== 'dismissed' && (
                <button
                  onClick={() => updateReport(selectedReport.report_id, 'dismissed')}
                  disabled={actionSaving}
                  className="px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50"
                  style={{ backgroundColor: 'rgba(100,116,139,0.12)', color: '#94a3b8', border: '1px solid rgba(100,116,139,0.25)' }}
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default ReportsManager;
