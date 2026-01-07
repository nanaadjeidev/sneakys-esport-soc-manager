import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';

interface AuditLog {
  log_id: number;
  admin_user_id: number;
  admin_username: string;
  action_type: string;
  target_user_id: number | null;
  target_username: string | null;
  target_uni_id: number | null;
  target_university_name: string | null;
  action_details: Record<string, any> | null;
  ip_address: string | null;
  created_at: string;
}

const AuditLogs = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [filteredLogs, setFilteredLogs] = useState<AuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter states
  const [filterAdmin, setFilterAdmin] = useState<string>('all');
  const [filterAction, setFilterAction] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const logsPerPage = 20;

  useEffect(() => {
    fetchAuditLogs();
  }, []);

  useEffect(() => {
    // Filter logs
    let filtered = logs;

    // Admin filter
    if (filterAdmin !== 'all') {
      filtered = filtered.filter((log) => log.admin_user_id === parseInt(filterAdmin));
    }

    // Action type filter
    if (filterAction !== 'all') {
      filtered = filtered.filter((log) => log.action_type === filterAction);
    }

    // Date range filter
    if (dateFrom) {
      const fromDate = new Date(dateFrom);
      filtered = filtered.filter((log) => new Date(log.created_at) >= fromDate);
    }
    if (dateTo) {
      const toDate = new Date(dateTo);
      toDate.setHours(23, 59, 59, 999);
      filtered = filtered.filter((log) => new Date(log.created_at) <= toDate);
    }

    setFilteredLogs(filtered);
    setCurrentPage(1); // Reset to first page when filters change
  }, [filterAdmin, filterAction, dateFrom, dateTo, logs]);

  const fetchAuditLogs = async () => {
    try {
      const response = await fetch('/api/admin/audit-logs', {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch audit logs');
      }

      const data = await response.json();
      setLogs(data.logs);
      setFilteredLogs(data.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit logs');
    } finally {
      setIsLoading(false);
    }
  };

  // Get unique admins and action types for filters
  const uniqueAdmins = Array.from(
    new Set(logs.map((log) => ({ id: log.admin_user_id, username: log.admin_username })))
  ).filter((v, i, a) => a.findIndex((t) => t.id === v.id) === i);

  const uniqueActionTypes = Array.from(new Set(logs.map((log) => log.action_type))).sort();

  // Pagination
  const indexOfLastLog = currentPage * logsPerPage;
  const indexOfFirstLog = indexOfLastLog - logsPerPage;
  const currentLogs = filteredLogs.slice(indexOfFirstLog, indexOfLastLog);
  const totalPages = Math.ceil(filteredLogs.length / logsPerPage);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
          Audit Logs
        </h1>
        <p style={{ color: homeTheme.text.secondary }}>
          Review admin actions and activity history
        </p>
      </div>

      {/* Filters */}
      <div className="mb-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Admin Filter */}
          <select
            value={filterAdmin}
            onChange={(e) => setFilterAdmin(e.target.value)}
            className="px-4 py-2 rounded-lg border outline-none transition-colors"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          >
            <option value="all">All Admins</option>
            {uniqueAdmins.map((admin) => (
              <option key={admin.id} value={admin.id}>
                {admin.username}
              </option>
            ))}
          </select>

          {/* Action Type Filter */}
          <select
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            className="px-4 py-2 rounded-lg border outline-none transition-colors"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          >
            <option value="all">All Actions</option>
            {uniqueActionTypes.map((action) => (
              <option key={action} value={action}>
                {formatActionType(action)}
              </option>
            ))}
          </select>

          {/* Date From */}
          <div>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-4 py-2 rounded-lg border outline-none transition-colors"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
            />
          </div>

          {/* Date To */}
          <div>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-4 py-2 rounded-lg border outline-none transition-colors"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
            />
          </div>
        </div>

        {/* Results Count */}
        <div className="flex items-center justify-between">
          <p className="text-sm" style={{ color: homeTheme.text.muted }}>
            Showing {indexOfFirstLog + 1}-{Math.min(indexOfLastLog, filteredLogs.length)} of{' '}
            {filteredLogs.length} log{filteredLogs.length !== 1 ? 's' : ''}
          </p>
          {(filterAdmin !== 'all' || filterAction !== 'all' || dateFrom || dateTo) && (
            <button
              onClick={() => {
                setFilterAdmin('all');
                setFilterAction('all');
                setDateFrom('');
                setDateTo('');
              }}
              className="text-sm px-3 py-1 rounded-lg transition-colors"
              style={{
                backgroundColor: `${homeTheme.accents.primary}22`,
                color: homeTheme.accents.primary,
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}33`;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
              }}
            >
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="text-center py-12">
          <div
            className="inline-block animate-spin rounded-full h-12 w-12 border-b-2"
            style={{ borderColor: homeTheme.accents.primary }}
          ></div>
        </div>
      ) : error ? (
        <div
          className="p-4 rounded-lg border"
          style={{
            backgroundColor: `${homeTheme.accents.primary}11`,
            borderColor: `${homeTheme.accents.primary}33`,
            color: homeTheme.text.secondary,
          }}
        >
          Error: {error}
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="text-center py-12">
          <svg
            className="w-16 h-16 mx-auto mb-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            style={{ color: homeTheme.text.muted }}
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <p style={{ color: homeTheme.text.secondary }}>
            No audit logs match your filters
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {currentLogs.map((log) => (
              <AuditLogRow key={log.log_id} log={log} />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-2">
              <button
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
                style={{
                  backgroundColor: `${homeTheme.accents.primary}22`,
                  color: homeTheme.accents.primary,
                }}
                onMouseEnter={(e) => {
                  if (currentPage !== 1) {
                    e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}33`;
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
                }}
              >
                Previous
              </button>

              {/* Page Numbers */}
              <div className="flex gap-1">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pageNum;
                  if (totalPages <= 5) {
                    pageNum = i + 1;
                  } else if (currentPage <= 3) {
                    pageNum = i + 1;
                  } else if (currentPage >= totalPages - 2) {
                    pageNum = totalPages - 4 + i;
                  } else {
                    pageNum = currentPage - 2 + i;
                  }

                  return (
                    <button
                      key={pageNum}
                      onClick={() => handlePageChange(pageNum)}
                      className="w-10 h-10 rounded-lg font-medium transition-colors"
                      style={{
                        backgroundColor:
                          currentPage === pageNum
                            ? homeTheme.accents.primary
                            : `${homeTheme.accents.primary}22`,
                        color: currentPage === pageNum ? '#ffffff' : homeTheme.accents.primary,
                      }}
                      onMouseEnter={(e) => {
                        if (currentPage !== pageNum) {
                          e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}33`;
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (currentPage !== pageNum) {
                          e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
                        }
                      }}
                    >
                      {pageNum}
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
                style={{
                  backgroundColor: `${homeTheme.accents.primary}22`,
                  color: homeTheme.accents.primary,
                }}
                onMouseEnter={(e) => {
                  if (currentPage !== totalPages) {
                    e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}33`;
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
                }}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

// Audit Log Row Component
interface AuditLogRowProps {
  log: AuditLog;
}

const AuditLogRow = ({ log }: AuditLogRowProps) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const getActionIcon = (actionType: string) => {
    if (actionType.includes('university')) {
      return (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      );
    } else if (actionType.includes('user') || actionType.includes('admin')) {
      return (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      );
    } else if (actionType.includes('committee')) {
      return (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      );
    }
    return (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    );
  };

  return (
    <div
      className="p-4 rounded-xl border transition-all duration-200"
      style={{
        backgroundColor: homeTheme.background.secondary,
        borderColor: `${homeTheme.accents.primary}22`,
      }}
    >
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-start gap-4 text-left"
      >
        {/* Icon */}
        <div
          className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{
            backgroundColor: `${homeTheme.accents.primary}22`,
            color: homeTheme.accents.primary,
          }}
        >
          {getActionIcon(log.action_type)}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-4 mb-1">
            <div className="flex-1">
              <h3 className="font-semibold mb-1" style={{ color: homeTheme.text.primary }}>
                {formatActionType(log.action_type)}
              </h3>
              <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                by <span className="font-medium">{log.admin_username}</span>
                {log.target_username && (
                  <>
                    {' '}
                    → <span className="font-medium">{log.target_username}</span>
                  </>
                )}
                {log.target_university_name && (
                  <>
                    {' '}
                    at <span className="font-medium">{log.target_university_name}</span>
                  </>
                )}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <p className="text-xs whitespace-nowrap" style={{ color: homeTheme.text.muted }}>
                {formatDate(log.created_at)}
              </p>
              <svg
                className={`w-5 h-5 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                style={{ color: homeTheme.text.muted }}
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
        </div>
      </button>

      {/* Expanded Details */}
      {isExpanded && (
        <div className="mt-4 pt-4 border-t space-y-2" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
          <DetailRow label="Log ID" value={log.log_id.toString()} />
          <DetailRow label="Admin User ID" value={log.admin_user_id.toString()} />
          {log.target_user_id && <DetailRow label="Target User ID" value={log.target_user_id.toString()} />}
          {log.target_uni_id && <DetailRow label="Target University ID" value={log.target_uni_id.toString()} />}
          {log.ip_address && <DetailRow label="IP Address" value={log.ip_address} />}
          <DetailRow label="Timestamp" value={new Date(log.created_at).toLocaleString()} />
          {log.action_details && (
            <div>
              <p className="text-xs mb-1" style={{ color: homeTheme.text.muted }}>
                Action Details
              </p>
              <pre
                className="text-xs p-2 rounded overflow-x-auto"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  color: homeTheme.text.secondary,
                }}
              >
                {JSON.stringify(log.action_details, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// Detail Row Component
interface DetailRowProps {
  label: string;
  value: string;
}

const DetailRow = ({ label, value }: DetailRowProps) => {
  return (
    <div className="flex items-center gap-2">
      <p className="text-xs" style={{ color: homeTheme.text.muted }}>
        {label}:
      </p>
      <p className="text-xs font-mono" style={{ color: homeTheme.text.secondary }}>
        {value}
      </p>
    </div>
  );
};

// Helper Functions
const formatActionType = (actionType: string): string => {
  return actionType
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

const formatDate = (dateString: string): string => {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString();
};

export default AuditLogs;
