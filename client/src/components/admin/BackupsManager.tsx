import { useState, useEffect, useCallback } from 'react';
import homeTheme from '../../config/homeTheme';

interface BackupFile {
  id: number;
  filename: string;
  file_path: string;
  file_size_bytes: number | null;
  type: 'auto' | 'manual';
  status: 'in_progress' | 'completed' | 'failed';
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
  triggered_by_user_id: number | null;
  pg_dump_version: string | null;
  database_name: string | null;
}

interface DiskStatus {
  available_bytes: number;
  available_mb: number;
  low_space: boolean;
  threshold_mb: number;
}

const TYPE_STYLES = {
  auto: { bg: '#00aaff22', text: '#5bc0eb', label: 'AUTO' },
  manual: { bg: '#764ba222', text: '#a29bfe', label: 'MANUAL' },
};

const STATUS_STYLES = {
  in_progress: { bg: '#ff990022', text: '#ffb347', label: 'IN PROGRESS' },
  completed: { bg: '#6bcb7722', text: '#6bcb77', label: 'COMPLETED' },
  failed: { bg: '#ff000022', text: '#ff6b6b', label: 'FAILED' },
};

function formatBytes(bytes: number | null) {
  if (bytes === null) return '—';
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

const BackupsManager = () => {
  const [backups, setBackups] = useState<BackupFile[]>([]);
  const [diskStatus, setDiskStatus] = useState<DiskStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [triggering, setTriggering] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);

  const fetchBackups = useCallback(async (isPolling = false) => {
    if (!isPolling) setLoading(true);
    try {
      const [backupsRes, diskRes] = await Promise.all([
        fetch('/api/admin/backups', { credentials: 'include' }),
        fetch('/api/admin/backups/disk-status', { credentials: 'include' })
      ]);

      if (!backupsRes.ok) throw new Error('Failed to fetch backups');
      if (!diskRes.ok) throw new Error('Failed to fetch disk status');

      const backupsData = await backupsRes.json();
      const diskData = await diskRes.json();

      setBackups(backupsData.backups);
      setDiskStatus(diskData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      if (!isPolling) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBackups();
  }, [fetchBackups]);

  // Polling for in_progress backups
  useEffect(() => {
    const hasInProgress = backups.some(b => b.status === 'in_progress');
    if (!hasInProgress) return;

    const interval = setInterval(() => {
      fetchBackups(true);
    }, 4000);

    return () => clearInterval(interval);
  }, [backups, fetchBackups]);

  const handleTrigger = async () => {
    setTriggering(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/backups/trigger', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' }
      });

      if (res.status === 409) {
        throw new Error('A backup is already in progress');
      }
      if (!res.ok) throw new Error('Failed to trigger backup');

      await fetchBackups(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to trigger backup');
    } finally {
      setTriggering(false);
    }
  };

  const handleDownload = (backup: BackupFile) => {
    if (backup.status !== 'completed') return;
    const url = `/api/admin/backups/${backup.id}/download`;
    window.open(url, '_blank');
  };

  const handleDelete = async (id: number) => {
    if (deleteConfirm !== id) {
      setDeleteConfirm(id);
      return;
    }

    try {
      const res = await fetch(`/api/admin/backups/${id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Failed to delete backup');
      setDeleteConfirm(null);
      fetchBackups();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete backup');
    }
  };

  const isAnyInProgress = backups.some(b => b.status === 'in_progress');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: homeTheme.text.primary }}>
            Database Backups
          </h1>
          <p className="text-sm mt-1" style={{ color: homeTheme.text.muted }}>
            Manage automated and manual database snapshots
          </p>
        </div>

        <button
          onClick={handleTrigger}
          disabled={triggering || isAnyInProgress}
          className="min-h-[44px] flex items-center gap-2 px-6 py-2 rounded-lg font-medium text-white transition-opacity disabled:opacity-50"
          style={{ backgroundColor: homeTheme.accents.primary }}
        >
          {triggering || isAnyInProgress ? (
            <>
              <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Running...
            </>
          ) : (
            <>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Run Backup Now
            </>
          )}
        </button>
      </div>

      {diskStatus && (
        <div 
          className="flex items-center gap-3 p-4 rounded-xl border text-sm"
          style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.text.muted }}>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H4a2 2 0 00-2 2v7m18 0a2 2 0 012 2v4a2 2 0 01-2 2H4a2 2 0 01-2-2v-4a2 2 0 012-2m16 0h-16" />
          </svg>
          <span style={{ color: homeTheme.text.secondary }}>
            Storage: <strong>{diskStatus.available_mb.toLocaleString()} MB</strong> available on backup volume
          </span>
          {diskStatus.low_space && (
            <span 
              className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider"
              style={{ backgroundColor: '#ff990022', color: '#ffb347' }}
            >
              Low Space Warning
            </span>
          )}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-lg border text-sm" style={{ backgroundColor: '#ff000011', borderColor: '#ff000033', color: '#ff6b6b' }}>
          <div className="flex items-center gap-2">
            <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {error}
          </div>
        </div>
      )}

      <div 
        className="rounded-xl border overflow-hidden"
        style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}15` }}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr style={{ backgroundColor: `${homeTheme.background.primary}50` }}>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider" style={{ color: homeTheme.text.muted }}>Filename</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider" style={{ color: homeTheme.text.muted }}>Type</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider" style={{ color: homeTheme.text.muted }}>Status</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider" style={{ color: homeTheme.text.muted }}>Size</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider" style={{ color: homeTheme.text.muted }}>Created</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right" style={{ color: homeTheme.text.muted }}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ dividerColor: `${homeTheme.accents.primary}10` }}>
              {loading && backups.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center" style={{ color: homeTheme.text.muted }}>
                    Loading backups...
                  </td>
                </tr>
              ) : backups.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center" style={{ color: homeTheme.text.muted }}>
                    No backups found.
                  </td>
                </tr>
              ) : (
                backups.map(backup => {
                  const typeStyle = TYPE_STYLES[backup.type] || TYPE_STYLES.auto;
                  const statusStyle = STATUS_STYLES[backup.status] || STATUS_STYLES.completed;
                  const isFailed = backup.status === 'failed';

                  return (
                    <tr 
                      key={backup.id} 
                      className={`hover:bg-opacity-50 transition-colors ${isFailed ? 'bg-red-500 bg-opacity-5' : ''}`}
                      style={{ backgroundColor: isFailed ? '#ff000008' : undefined }}
                    >
                      <td className="px-4 py-4 text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                        <div className="flex flex-col">
                          <span>{backup.filename}</span>
                          {isFailed && backup.error_message && (
                            <span className="text-xs mt-1 opacity-80" style={{ color: '#ff6b6b' }}>
                              Error: {backup.error_message}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span 
                          className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider"
                          style={{ backgroundColor: typeStyle.bg, color: typeStyle.text }}
                        >
                          {typeStyle.label}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span 
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-bold tracking-wider"
                          style={{ backgroundColor: statusStyle.bg, color: statusStyle.text }}
                        >
                          {backup.status === 'in_progress' && (
                            <svg className="animate-spin h-3 w-3" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                          )}
                          {statusStyle.label}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-sm" style={{ color: homeTheme.text.secondary }}>
                        {formatBytes(backup.file_size_bytes)}
                      </td>
                      <td className="px-4 py-4 text-sm" style={{ color: homeTheme.text.muted }}>
                        {timeAgo(backup.created_at)}
                      </td>
                      <td className="px-4 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {backup.status === 'completed' && (
                            <button
                              onClick={() => handleDownload(backup)}
                              title="Download backup"
                              className="min-h-[44px] p-2 rounded-lg border transition-colors hover:bg-opacity-10"
                              style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                              </svg>
                            </button>
                          )}
                          
                          {deleteConfirm === backup.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => handleDelete(backup.id)}
                                className="min-h-[44px] px-3 py-1 rounded-lg text-xs font-bold text-white bg-red-500 hover:bg-red-600"
                              >
                                Confirm
                              </button>
                              <button
                                onClick={() => setDeleteConfirm(null)}
                                className="min-h-[44px] px-3 py-1 rounded-lg text-xs font-medium border"
                                style={{ borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.secondary }}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => handleDelete(backup.id)}
                              title="Delete backup"
                              className="min-h-[44px] p-2 rounded-lg border transition-colors hover:bg-red-500 hover:bg-opacity-10"
                              style={{ borderColor: '#ff000033', color: '#ff6b6b' }}
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default BackupsManager;
