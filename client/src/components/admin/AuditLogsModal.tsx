import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';

interface AuditLogsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface AuditLog {
  log_id: number;
  admin_username: string;
  admin_display_name: string;
  action_type: string;
  target_username?: string;
  target_uni_name?: string;
  action_details: any;
  ip_address: string;
  created_at: string;
}

const AuditLogsModal = ({ isOpen, onClose }: AuditLogsModalProps) => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    if (isOpen) {
      fetchLogs();
    }
  }, [isOpen, page]);

  const fetchLogs = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20'
      });

      const response = await fetch(`/api/admin/audit-logs?${params}`, {
        credentials: 'include'
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch audit logs');
      }

      setLogs(data.logs);
      setTotalPages(data.pagination.pages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  const formatActionType = (actionType: string): string => {
    return actionType
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    return date.toLocaleString();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black bg-opacity-50" onClick={onClose}></div>

      {/* Modal */}
      <div
        className="relative w-full max-w-4xl max-h-[95vh] sm:max-h-[90vh] overflow-hidden p-4 sm:p-6 rounded-xl border shadow-2xl flex flex-col my-2 sm:my-4"
        style={{
          backgroundColor: homeTheme.background.primary,
          borderColor: `${homeTheme.accents.primary}33`
        }}
      >
        {/* Header */}
        <div className="mb-6">
          <h2 className="text-2xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
            Audit Logs
          </h2>
          <p style={{ color: homeTheme.text.secondary }}>
            Review recent admin actions and system events
          </p>
        </div>

        {/* Error */}
        {error && (
          <div
            className="mb-4 p-3 rounded-lg border"
            style={{
              backgroundColor: '#ff000011',
              borderColor: '#ff000033',
              color: '#ff6666'
            }}
          >
            {error}
          </div>
        )}

        {/* Logs List */}
        <div className="flex-1 overflow-y-auto mb-4">
          {isLoading ? (
            <div className="text-center py-12">
              <div
                className="inline-block animate-spin rounded-full h-8 w-8 border-b-2"
                style={{ borderColor: homeTheme.accents.primary }}
              ></div>
            </div>
          ) : logs.length === 0 ? (
            <div className="text-center py-12" style={{ color: homeTheme.text.secondary }}>
              No audit logs found
            </div>
          ) : (
            <div className="space-y-3">
              {logs.map((log) => (
                <div
                  key={log.log_id}
                  className="p-4 rounded-lg border"
                  style={{
                    backgroundColor: homeTheme.background.secondary,
                    borderColor: `${homeTheme.accents.primary}22`
                  }}
                >
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <span
                        className="text-sm font-medium px-2 py-1 rounded"
                        style={{
                          backgroundColor: `${homeTheme.accents.primary}22`,
                          color: homeTheme.accents.primary
                        }}
                      >
                        {formatActionType(log.action_type)}
                      </span>
                    </div>
                    <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                      {formatDate(log.created_at)}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <p className="text-sm" style={{ color: homeTheme.text.primary }}>
                      <span style={{ color: homeTheme.text.muted }}>Admin:</span>{' '}
                      {log.admin_display_name} (@{log.admin_username})
                    </p>

                    {log.target_username && (
                      <p className="text-sm" style={{ color: homeTheme.text.primary }}>
                        <span style={{ color: homeTheme.text.muted }}>Target User:</span>{' '}
                        @{log.target_username}
                      </p>
                    )}

                    {log.target_uni_name && (
                      <p className="text-sm" style={{ color: homeTheme.text.primary }}>
                        <span style={{ color: homeTheme.text.muted }}>University:</span>{' '}
                        {log.target_uni_name}
                      </p>
                    )}

                    {log.action_details && Object.keys(log.action_details).length > 0 && (
                      <details className="text-xs mt-2">
                        <summary
                          className="cursor-pointer"
                          style={{ color: homeTheme.text.muted }}
                        >
                          Details
                        </summary>
                        <pre
                          className="mt-2 p-2 rounded overflow-x-auto"
                          style={{
                            backgroundColor: homeTheme.background.primary,
                            color: homeTheme.text.secondary
                          }}
                        >
                          {JSON.stringify(log.action_details, null, 2)}
                        </pre>
                      </details>
                    )}

                    <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                      IP: {log.ip_address}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 mb-4">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1}
              className="px-3 py-1 rounded border disabled:opacity-50"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary
              }}
            >
              Previous
            </button>
            <span style={{ color: homeTheme.text.secondary }}>
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage(Math.min(totalPages, page + 1))}
              disabled={page === totalPages}
              className="px-3 py-1 rounded border disabled:opacity-50"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary
              }}
            >
              Next
            </button>
          </div>
        )}

        {/* Close Button */}
        <button
          onClick={onClose}
          className="w-full px-4 py-2 rounded-lg border transition-colors"
          style={{
            backgroundColor: homeTheme.background.secondary,
            borderColor: `${homeTheme.accents.primary}33`,
            color: homeTheme.text.primary
          }}
        >
          Close
        </button>
      </div>
    </div>
  );
};

export default AuditLogsModal;
