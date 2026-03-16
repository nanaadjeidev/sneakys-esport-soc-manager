import { useState, useEffect, useCallback } from 'react';
import homeTheme from '../../config/homeTheme';
import { getServerStats, ServerStatsData } from '../../services/adminService';

// ─── SVG Icons ────────────────────────────────────────────────────────────────

const RefreshIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
  </svg>
);

const ProcessIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M9 3H5a2 2 0 00-2 2v4m6-6h10a2 2 0 012 2v4M9 3v18m0 0h10a2 2 0 002-2V9M9 21H5a2 2 0 01-2-2V9m0 0h18" />
  </svg>
);

const MemoryIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
  </svg>
);

const CpuIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M9 3H5a2 2 0 00-2 2v4m6-6h10a2 2 0 012 2v4M9 3v18m0 0h10a2 2 0 002-2V9M9 21H5a2 2 0 01-2-2V9m0 0h18" />
  </svg>
);

const DiskIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h14a2 2 0 002-2V5a2 2 0 00-2-2H5zm0 8a2 2 0 00-2 2v2a2 2 0 002 2h14a2 2 0 002-2v-2a2 2 0 00-2-2H5z" />
  </svg>
);

const BackupIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M4 7v10c0 1.1.9 2 2 2h12a2 2 0 002-2V7M4 7h16M4 7l2-3h8l2 3" />
  </svg>
);

const DockerIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
  </svg>
);

// ─── Helpers ──────────────────────────────────────────────────────────────────

const toMB = (bytes: number) => (bytes / 1_048_576).toFixed(1) + ' MB';
const toGB = (bytes: number) => (bytes / 1_073_741_824).toFixed(1) + ' GB';

// ─── Sub-components ───────────────────────────────────────────────────────────

interface StatCardProps {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}

const StatCard = ({ title, icon, children }: StatCardProps) => (
  <div
    className="rounded-xl p-5 border"
    style={{
      backgroundColor: homeTheme.background.secondary,
      borderColor: `${homeTheme.accents.primary}22`,
    }}
  >
    <div className="flex items-center gap-2 mb-4">
      <span style={{ color: homeTheme.accents.primary }}>{icon}</span>
      <h3 className="font-semibold text-sm uppercase tracking-wider" style={{ color: homeTheme.text.secondary }}>
        {title}
      </h3>
    </div>
    {children}
  </div>
);

interface StatRowProps {
  label: string;
  value: string | number;
}

const StatRow = ({ label, value }: StatRowProps) => (
  <div className="flex justify-between items-center py-1.5 border-b last:border-b-0"
    style={{ borderColor: `${homeTheme.accents.primary}11` }}
  >
    <span className="text-sm" style={{ color: homeTheme.text.muted }}>{label}</span>
    <span className="text-sm font-mono font-medium" style={{ color: homeTheme.text.primary }}>{value}</span>
  </div>
);

// ─── Main Component ───────────────────────────────────────────────────────────

const ServerStats = () => {
  const [stats, setStats] = useState<ServerStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getServerStats();
      setStats(data);
      setLastRefresh(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load server stats');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 30_000);
    return () => clearInterval(interval);
  }, [fetchStats]);

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
            Server Stats
          </h1>
          <p className="text-sm mt-1" style={{ color: homeTheme.text.muted }}>
            Runtime health metrics — auto-refreshes every 30 seconds
          </p>
        </div>
        <div className="flex items-center gap-3">
          {lastRefresh && (
            <span className="text-xs" style={{ color: homeTheme.text.muted }}>
              Last updated: {lastRefresh.toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={fetchStats}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 min-h-[44px]"
            style={{
              backgroundColor: `${homeTheme.accents.primary}22`,
              color: homeTheme.accents.primary,
              border: `1px solid ${homeTheme.accents.primary}44`,
              opacity: loading ? 0.6 : 1,
            }}
          >
            <RefreshIcon />
            Refresh
          </button>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div
          className="rounded-lg p-4 mb-6 flex items-center justify-between gap-4"
          style={{ backgroundColor: '#ff000022', border: '1px solid #ff000044' }}
        >
          <span className="text-sm" style={{ color: '#ff6b6b' }}>{error}</span>
          <button
            onClick={fetchStats}
            className="text-sm font-medium px-3 py-1.5 rounded min-h-[44px]"
            style={{ color: homeTheme.accents.primary, backgroundColor: `${homeTheme.accents.primary}22` }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading state */}
      {loading && !stats && (
        <div className="text-center py-12" style={{ color: homeTheme.text.muted }}>
          Loading server stats...
        </div>
      )}

      {/* Stats grid */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">

          {/* Process */}
          <StatCard title="Process" icon={<ProcessIcon />}>
            <StatRow label="Uptime" value={stats.process.uptime_human} />
            <StatRow label="Node.js" value={stats.process.node_version} />
            <StatRow label="Platform" value={stats.process.platform} />
            <StatRow label="Architecture" value={stats.process.arch} />
          </StatCard>

          {/* Memory */}
          <StatCard title="Memory" icon={<MemoryIcon />}>
            <StatRow label="Heap Used" value={toMB(stats.memory.heap_used_bytes)} />
            <StatRow label="Heap Total" value={toMB(stats.memory.heap_total_bytes)} />
            <StatRow label="RSS" value={toMB(stats.memory.rss_bytes)} />
          </StatCard>

          {/* CPU Load */}
          <StatCard title="CPU Load" icon={<CpuIcon />}>
            <StatRow label="1-min average" value={stats.cpu.load_1.toFixed(2)} />
            <StatRow label="5-min average" value={stats.cpu.load_5.toFixed(2)} />
            <StatRow label="15-min average" value={stats.cpu.load_15.toFixed(2)} />
          </StatCard>

          {/* Disk */}
          <StatCard title="Disk Storage" icon={<DiskIcon />}>
            <StatRow label="Total" value={toGB(stats.disk.total_bytes)} />
            <StatRow label="Used" value={toGB(stats.disk.used_bytes)} />
            <StatRow label="Free" value={toGB(stats.disk.free_bytes)} />
            <div className="mt-3">
              <div className="flex justify-between text-xs mb-1" style={{ color: homeTheme.text.muted }}>
                <span>Disk usage</span>
                <span>
                  {stats.disk.total_bytes > 0
                    ? Math.round((stats.disk.used_bytes / stats.disk.total_bytes) * 100)
                    : 0}%
                </span>
              </div>
              <div className="w-full rounded-full h-2" style={{ backgroundColor: `${homeTheme.accents.primary}22` }}>
                <div
                  className="h-2 rounded-full transition-all"
                  style={{
                    width: stats.disk.total_bytes > 0
                      ? `${Math.min(100, Math.round((stats.disk.used_bytes / stats.disk.total_bytes) * 100))}%`
                      : '0%',
                    backgroundColor: homeTheme.accents.primary,
                  }}
                />
              </div>
            </div>
          </StatCard>

          {/* Backups */}
          <StatCard title="Backups" icon={<BackupIcon />}>
            <StatRow label="Folder Size" value={toMB(stats.backups.folder_size_bytes)} />
            <StatRow label="File Count" value={stats.backups.file_count} />
          </StatCard>

          {/* Docker */}
          <StatCard title="Docker" icon={<DockerIcon />}>
            {stats.docker === null ? (
              <div className="py-2 text-sm" style={{ color: homeTheme.text.muted }}>
                Not running in Docker
              </div>
            ) : (
              <>
                <StatRow label="Status" value="Running in Docker" />
                <StatRow label="Detection" value={stats.docker.detection_method} />
              </>
            )}
          </StatCard>

        </div>
      )}
    </div>
  );
};

export default ServerStats;
