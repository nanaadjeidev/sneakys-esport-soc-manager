import { useState, useEffect, useCallback } from 'react';
import homeTheme from '../../config/homeTheme';
import * as adminService from '../../services/adminService';

const LS_KEY = 'admin_server_logs_filters';

function loadPersistedFilters() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function persistFilters(filters: Record<string, string>) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(filters));
  } catch { /* ignore quota errors */ }
}

interface ServerLog {
  id: number;
  level: 'error' | 'warn' | 'info' | 'http' | 'debug';
  category: string | null;
  message: string;
  meta: Record<string, unknown> | null;
  created_at: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

const LEVEL_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  error: { bg: '#ff000022', text: '#ff6b6b', label: 'ERROR' },
  warn:  { bg: '#ff990022', text: '#ffb347', label: 'WARN' },
  info:  { bg: '#00aaff22', text: '#5bc0eb', label: 'INFO' },
  http:  { bg: '#88888822', text: '#aaaaaa', label: 'HTTP' },
  debug: { bg: '#88888811', text: '#888888', label: 'DEBUG' },
};

const CATEGORY_STYLES: Record<string, { bg: string; text: string }> = {
  discord:  { bg: '#5865f222', text: '#7289da' },
  http:     { bg: '#88888822', text: '#aaaaaa' },
  trial:    { bg: '#00cc6622', text: '#00cc66' },
  team:     { bg: '#00aaff22', text: '#5bc0eb' },
  auth:     { bg: '#ff990022', text: '#ffb347' },
  welfare:  { bg: '#ff69b422', text: '#ff69b4' },
  system:   { bg: '#88888833', text: '#cccccc' },
  scrim:    { bg: '#9b59b622', text: '#c39bd3' },
};

const VALID_CATEGORIES = ['discord', 'http', 'trial', 'team', 'auth', 'welfare', 'system', 'scrim'] as const;

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

const ServerLogs = () => {
  const [logs, setLogs] = useState<ServerLog[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  // Filters — initialised from localStorage so they survive navigation
  const saved = loadPersistedFilters();
  const [level, setLevel] = useState(saved.level ?? '');
  const [category, setCategory] = useState(saved.category ?? '');
  const [search, setSearch] = useState(saved.search ?? '');
  const [startDate, setStartDate] = useState(saved.startDate ?? '');
  const [endDate, setEndDate] = useState(saved.endDate ?? '');
  const [statusCode, setStatusCode] = useState(saved.statusCode ?? '');
  const [method, setMethod] = useState(saved.method ?? '');
  const [page, setPage] = useState(1);

  // Clear confirmation
  const [clearConfirm, setClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);

  // Persist filters to localStorage whenever they change
  useEffect(() => {
    persistFilters({ level, category, search, startDate, endDate, statusCode, method });
  }, [level, category, search, startDate, endDate, statusCode, method]);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '50' });
      if (level) params.set('level', level);
      if (category) params.set('category', category);
      if (search) params.set('search', search);
      if (startDate) params.set('start_date', startDate);
      if (endDate) params.set('end_date', endDate);
      if (statusCode) params.set('status_code', statusCode);
      if (method) params.set('method', method);

      const data = await adminService.getServerLogs(params);
      setLogs(data.logs as unknown as ServerLog[]);
      setPagination((data as unknown as { pagination: Pagination }).pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [page, level, category, search, startDate, endDate, statusCode, method]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchLogs();
  };

  const toggleExpand = (id: number) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const clearLogs = async () => {
    setClearing(true);
    try {
      await adminService.deleteOldServerLogs(0);
      setClearConfirm(false);
      setPage(1);
      fetchLogs();
    } catch {
      setError('Failed to clear logs');
    } finally {
      setClearing(false);
    }
  };

  const inputStyle = {
    backgroundColor: homeTheme.background.primary,
    borderColor: `${homeTheme.accents.primary}33`,
    color: homeTheme.text.primary,
  };

  const selectStyle = {
    ...inputStyle,
    appearance: 'none' as const,
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: homeTheme.text.primary }}>
            Server Logs
          </h1>
          <p className="text-sm mt-1" style={{ color: homeTheme.text.muted }}>
            Application events captured by Winston — filter by level, category, or date
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchLogs}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm border transition-colors"
            style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
          >
            <svg className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Refresh
          </button>

          {clearConfirm ? (
            <div className="flex items-center gap-2">
              <span className="text-sm" style={{ color: homeTheme.text.muted }}>Clear all?</span>
              <button
                onClick={clearLogs}
                disabled={clearing}
                className="px-3 py-2 rounded-lg text-sm font-medium"
                style={{ backgroundColor: '#ff000033', color: '#ff6b6b' }}
              >
                {clearing ? 'Clearing...' : 'Yes, clear'}
              </button>
              <button
                onClick={() => setClearConfirm(false)}
                className="px-3 py-2 rounded-lg text-sm border"
                style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setClearConfirm(true)}
              className="px-3 py-2 rounded-lg text-sm border transition-colors"
              style={{ borderColor: '#ff000033', color: '#ff6b6b' }}
            >
              Clear All
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <form
        onSubmit={handleFilterSubmit}
        className="mb-6 p-4 rounded-xl border flex flex-wrap gap-3 items-end"
        style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}
      >
        {/* Level */}
        <div className="flex flex-col gap-1 min-w-[100px]">
          <label className="text-xs font-medium" style={{ color: homeTheme.text.muted }}>Level</label>
          <select
            value={level}
            onChange={e => setLevel(e.target.value)}
            className="px-3 py-2 rounded-lg border text-sm outline-none"
            style={selectStyle}
          >
            <option value="">All</option>
            <option value="error">Error</option>
            <option value="warn">Warn</option>
            <option value="info">Info</option>
            <option value="http">HTTP</option>
          </select>
        </div>

        {/* Category */}
        <div className="flex flex-col gap-1 min-w-[120px]">
          <label className="text-xs font-medium" style={{ color: homeTheme.text.muted }}>Category</label>
          <select
            value={category}
            onChange={e => setCategory(e.target.value)}
            className="px-3 py-2 rounded-lg border text-sm outline-none"
            style={selectStyle}
          >
            <option value="">All</option>
            {VALID_CATEGORIES.map(c => (
              <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>
            ))}
          </select>
        </div>

        {/* Status code */}
        <div className="flex flex-col gap-1 min-w-[110px]">
          <label className="text-xs font-medium" style={{ color: homeTheme.text.muted }}>Status</label>
          <select
            value={statusCode}
            onChange={e => setStatusCode(e.target.value)}
            className="px-3 py-2 rounded-lg border text-sm outline-none"
            style={selectStyle}
          >
            <option value="">All</option>
            <option value="2xx">2xx</option>
            <option value="3xx">3xx</option>
            <option value="4xx">4xx</option>
            <option value="5xx">5xx</option>
            <option value="400">400</option>
            <option value="401">401</option>
            <option value="403">403</option>
            <option value="404">404</option>
            <option value="429">429</option>
            <option value="500">500</option>
            <option value="502">502</option>
            <option value="503">503</option>
          </select>
        </div>

        {/* Method */}
        <div className="flex flex-col gap-1 min-w-[100px]">
          <label className="text-xs font-medium" style={{ color: homeTheme.text.muted }}>Method</label>
          <select
            value={method}
            onChange={e => setMethod(e.target.value)}
            className="px-3 py-2 rounded-lg border text-sm outline-none"
            style={selectStyle}
          >
            <option value="">All</option>
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="PATCH">PATCH</option>
            <option value="DELETE">DELETE</option>
          </select>
        </div>

        {/* Search */}
        <div className="flex flex-col gap-1 flex-1 min-w-[160px]">
          <label className="text-xs font-medium" style={{ color: homeTheme.text.muted }}>Search message or content</label>
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="e.g. 192.168.1.1 or Failed to fetch"
            className="px-3 py-2 rounded-lg border text-sm outline-none"
            style={inputStyle}
          />
        </div>

        {/* Date range */}
        <div className="flex flex-col gap-1 min-w-[140px]">
          <label className="text-xs font-medium" style={{ color: homeTheme.text.muted }}>From</label>
          <input
            type="datetime-local"
            value={startDate}
            onChange={e => setStartDate(e.target.value)}
            className="px-3 py-2 rounded-lg border text-sm outline-none"
            style={inputStyle}
          />
        </div>
        <div className="flex flex-col gap-1 min-w-[140px]">
          <label className="text-xs font-medium" style={{ color: homeTheme.text.muted }}>To</label>
          <input
            type="datetime-local"
            value={endDate}
            onChange={e => setEndDate(e.target.value)}
            className="px-3 py-2 rounded-lg border text-sm outline-none"
            style={inputStyle}
          />
        </div>

        <div className="flex gap-2">
          <button
            type="submit"
            className="px-4 py-2 rounded-lg text-sm font-medium text-white"
            style={{ backgroundColor: homeTheme.accents.primary }}
          >
            Filter
          </button>
          <button
            type="button"
            onClick={() => { setLevel(''); setCategory(''); setSearch(''); setStartDate(''); setEndDate(''); setStatusCode(''); setMethod(''); setPage(1); }}
            className="px-4 py-2 rounded-lg text-sm border"
            style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
          >
            Clear
          </button>
        </div>
      </form>

      {/* Error state */}
      {error && (
        <div className="mb-4 p-3 rounded-lg border text-sm" style={{ backgroundColor: '#ff000011', borderColor: '#ff000033', color: '#ff6b6b' }}>
          {error}
        </div>
      )}

      {/* Stats bar */}
      {pagination && (
        <div className="mb-3 flex items-center justify-between text-sm" style={{ color: homeTheme.text.muted }}>
          <span>{pagination.total.toLocaleString()} total log entries</span>
          <span>Page {pagination.page} of {pagination.pages || 1}</span>
        </div>
      )}

      {/* Log list */}
      <div className="space-y-1.5">
        {loading && (
          <div className="text-center py-12" style={{ color: homeTheme.text.muted }}>Loading logs...</div>
        )}

        {!loading && logs.length === 0 && (
          <div className="text-center py-12" style={{ color: homeTheme.text.muted }}>No logs found.</div>
        )}

        {!loading && logs.map(log => {
          const style = LEVEL_STYLES[log.level] || LEVEL_STYLES.info;
          const isOpen = expanded.has(log.id);
          const hasMeta = log.meta && Object.keys(log.meta).length > 0;

          return (
            <div
              key={log.id}
              className="rounded-lg border overflow-hidden"
              style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}15` }}
            >
              <div
                className="flex items-start gap-3 px-4 py-3 cursor-pointer"
                onClick={() => (hasMeta || log.message.length > 120) && toggleExpand(log.id)}
              >
                {/* Level badge */}
                <span
                  className="flex-shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wider mt-0.5"
                  style={{ backgroundColor: style.bg, color: style.text }}
                >
                  {style.label}
                </span>

                {/* Category badge */}
                {log.category && (() => {
                  const catStyle = CATEGORY_STYLES[log.category] || { bg: '#88888822', text: '#aaaaaa' };
                  return (
                    <span
                      className="flex-shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide mt-0.5 uppercase"
                      style={{ backgroundColor: catStyle.bg, color: catStyle.text }}
                    >
                      {log.category}
                    </span>
                  );
                })()}

                {/* Message */}
                <span
                  className="flex-1 text-sm font-mono break-all"
                  style={{ color: homeTheme.text.primary }}
                >
                  {isOpen ? log.message : log.message.slice(0, 120)}{!isOpen && log.message.length > 120 ? '…' : ''}
                </span>

                {/* Time */}
                <span className="flex-shrink-0 text-xs whitespace-nowrap" style={{ color: homeTheme.text.muted }}>
                  {timeAgo(log.created_at)}
                </span>

                {/* Expand chevron */}
                {(hasMeta || log.message.length > 120) && (
                  <svg
                    className={`flex-shrink-0 w-4 h-4 mt-0.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    fill="none" stroke="currentColor" viewBox="0 0 24 24"
                    style={{ color: homeTheme.text.muted }}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                )}
              </div>

              {/* Expanded detail */}
              {isOpen && (
                <div
                  className="px-4 pb-3 pt-0 border-t"
                  style={{ borderColor: `${homeTheme.accents.primary}15` }}
                >
                  <p className="text-xs font-mono mb-2" style={{ color: homeTheme.text.muted }}>
                    {new Date(log.created_at).toLocaleString()} &middot; ID #{log.id}
                  </p>
                  {log.message.length > 120 && (
                    <pre
                      className="text-xs font-mono whitespace-pre-wrap break-all mb-2 p-2 rounded"
                      style={{ backgroundColor: homeTheme.background.primary, color: homeTheme.text.primary }}
                    >
                      {log.message}
                    </pre>
                  )}
                  {hasMeta && (
                    <pre
                      className="text-xs font-mono whitespace-pre-wrap break-all p-2 rounded"
                      style={{ backgroundColor: homeTheme.background.primary, color: homeTheme.text.secondary }}
                    >
                      {JSON.stringify(log.meta, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Pagination */}
      {pagination && pagination.pages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-2">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-3 py-2 rounded-lg text-sm border disabled:opacity-40"
            style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
          >
            Previous
          </button>
          <span className="text-sm px-2" style={{ color: homeTheme.text.muted }}>
            {page} / {pagination.pages}
          </span>
          <button
            onClick={() => setPage(p => Math.min(pagination.pages, p + 1))}
            disabled={page >= pagination.pages}
            className="px-3 py-2 rounded-lg text-sm border disabled:opacity-40"
            style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
};

export default ServerLogs;
