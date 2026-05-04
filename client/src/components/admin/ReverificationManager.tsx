import React, { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import * as adminService from '../../services/adminService';

interface University {
  uni_id: number;
  uni_name: string;
  email_domain: string;
  is_disabled: boolean;
}

interface ReverificationStats {
  pending_count: string;
  verified_count: string;
  alumni_count: string;
  total_count: string;
}

const ReverificationManager: React.FC = () => {
  const [universities, setUniversities] = useState<University[]>([]);
  const [selectedUniId, setSelectedUniId] = useState<number | 'all' | null>(null);
  const [stats, setStats] = useState<ReverificationStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [uniLoading, setUniLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Confirm modals
  const [showStartConfirm, setShowStartConfirm] = useState(false);
  const [showConvertConfirm, setShowConvertConfirm] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  useEffect(() => {
    fetch('/api/admin/universities', { credentials: 'include' })
      .then(r => r.ok ? r.json() : Promise.reject('Failed'))
      .then(data => {
        const unis: University[] = (data.universities || []).filter((u: University) => !u.is_disabled);
        setUniversities(unis);
      })
      .catch(() => setError('Failed to load universities'))
      .finally(() => setUniLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedUniId) { setStats(null); return; }
    setStatsLoading(true);
    const fetch = selectedUniId === 'all'
      ? adminService.getAllReverificationStats()
      : adminService.getReverificationStats(selectedUniId);
    fetch
      .then(data => setStats(data.stats))
      .catch(() => setStats(null))
      .finally(() => setStatsLoading(false));
  }, [selectedUniId]);

  const refreshStats = async () => {
    if (!selectedUniId) return;
    setStatsLoading(true);
    try {
      const data = selectedUniId === 'all'
        ? await adminService.getAllReverificationStats()
        : await adminService.getReverificationStats(selectedUniId);
      setStats(data.stats);
    } catch {
      // non-critical
    } finally {
      setStatsLoading(false);
    }
  };

  const doAction = async (action: () => Promise<{ success: boolean; [k: string]: unknown }>, successMsg: string) => {
    setActionLoading(true);
    setActionError('');
    setActionMsg('');
    try {
      await action();
      setActionMsg(successMsg);
      await refreshStats();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  const selectedUni = selectedUniId === 'all' ? null : universities.find(u => u.uni_id === selectedUniId);
  const scopeLabel = selectedUniId === 'all' ? 'All Universities' : (selectedUni?.uni_name ?? '');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
          Student Reverification
        </h1>
        <p style={{ color: homeTheme.text.secondary }} className="mt-1 text-sm">
          Force all students at a university to re-verify their student email. Those who cannot will be converted to alumni.
        </p>
      </div>

      {/* University Selector */}
      <div
        className="rounded-xl p-6 border"
        style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}
      >
        <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
          Select University
        </label>
        {uniLoading ? (
          <div className="h-10 rounded-lg bg-white/5 animate-pulse" />
        ) : (
          <select
            value={selectedUniId ?? ''}
            onChange={e => {
              const v = e.target.value;
              setSelectedUniId(v === '' ? null : v === 'all' ? 'all' : Number(v));
              setActionMsg('');
              setActionError('');
            }}
            className="w-full px-4 py-2.5 rounded-lg border text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
            style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33`, fontSize: 16 }}
          >
            <option value="" style={{ background: '#1a1a2e' }}>Choose a scope...</option>
            <option value="all" style={{ background: '#1a1a2e' }}>All Universities (Platform-wide)</option>
            {universities.map(u => (
              <option key={u.uni_id} value={u.uni_id} style={{ background: '#1a1a2e' }}>
                {u.uni_name}
              </option>
            ))}
          </select>
        )}
        {error && <p className="text-red-400 text-sm mt-2">{error}</p>}
      </div>

      {/* Stats Card */}
      {selectedUniId && (
        <div
          className="rounded-xl border"
          style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}
        >
          <div className="px-6 py-4 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
            <h2 className="font-semibold" style={{ color: homeTheme.text.primary }}>
              {scopeLabel} - Member Stats
            </h2>
          </div>

          {statsLoading ? (
            <div className="p-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-20 rounded-lg bg-white/5 animate-pulse" />
              ))}
            </div>
          ) : stats ? (
            <div className="p-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: 'Total Members', value: stats.total_count, color: 'text-white' },
                { label: 'Verified Students', value: stats.verified_count, color: 'text-green-400' },
                { label: 'Needs Reverification', value: stats.pending_count, color: 'text-orange-400' },
                { label: 'Alumni', value: stats.alumni_count, color: 'text-amber-400' },
              ].map(s => (
                <div
                  key={s.label}
                  className="rounded-lg p-4 text-center"
                  style={{ backgroundColor: homeTheme.background.primary }}
                >
                  <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                  <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>{s.label}</p>
                </div>
              ))}
            </div>
          ) : null}

          {actionMsg && (
            <div className="mx-6 mb-4 bg-green-500/20 border border-green-500/40 rounded-lg p-3 text-green-200 text-sm">
              {actionMsg}
            </div>
          )}
          {actionError && (
            <div className="mx-6 mb-4 bg-red-500/20 border border-red-500/40 rounded-lg p-3 text-red-200 text-sm">
              {actionError}
            </div>
          )}
        </div>
      )}

      {/* Action Cards */}
      {selectedUniId && (
        <div className="grid gap-4 md:grid-cols-3">
          {/* Step 1 - Start Campaign */}
          <div
            className="rounded-xl border p-5 flex flex-col gap-4"
            style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center flex-shrink-0">
                <span className="text-blue-400 font-bold text-sm">1</span>
              </div>
              <h3 className="font-semibold text-white text-sm">Start Campaign</h3>
            </div>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>
              Flag all non-alumni students as needing reverification. They will see a banner prompting them to re-verify their student email.
            </p>
            <button
              onClick={() => setShowStartConfirm(true)}
              disabled={actionLoading || !selectedUniId}
              className="w-full py-2.5 rounded-lg text-sm font-semibold text-white transition-all disabled:opacity-50 mt-auto"
              style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
            >
              Start Reverification
            </button>
          </div>

          {/* Step 2 - Convert Non-Verified */}
          <div
            className="rounded-xl border p-5 flex flex-col gap-4"
            style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-amber-500/20 flex items-center justify-center flex-shrink-0">
                <span className="text-amber-400 font-bold text-sm">2</span>
              </div>
              <h3 className="font-semibold text-white text-sm">Convert to Alumni</h3>
            </div>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>
              After allowing time for students to reverify, convert all remaining unverified users to alumni status.
            </p>
            <button
              onClick={() => setShowConvertConfirm(true)}
              disabled={actionLoading || !selectedUniId || Number(stats?.pending_count ?? 0) === 0}
              className="w-full py-2.5 rounded-lg text-sm font-semibold text-white transition-all disabled:opacity-50 mt-auto"
              style={{ background: 'linear-gradient(135deg, #d97706, #b45309)' }}
            >
              Convert Unverified to Alumni
            </button>
          </div>

          {/* Cancel - Clear Flags */}
          <div
            className="rounded-xl border p-5 flex flex-col gap-4"
            style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}22` }}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-gray-500/20 flex items-center justify-center flex-shrink-0">
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
              <h3 className="font-semibold text-white text-sm">Cancel Campaign</h3>
            </div>
            <p className="text-sm" style={{ color: homeTheme.text.muted }}>
              Clear all pending reverification flags without converting anyone to alumni. This cancels an ongoing campaign.
            </p>
            <button
              onClick={() => setShowClearConfirm(true)}
              disabled={actionLoading || !selectedUniId || Number(stats?.pending_count ?? 0) === 0}
              className="w-full py-2.5 rounded-lg text-sm font-semibold text-gray-300 transition-all disabled:opacity-50 mt-auto border border-white/20 hover:bg-white/10"
            >
              Cancel Campaign
            </button>
          </div>
        </div>
      )}

      {/* Confirm Modals */}
      {showStartConfirm && (
        <ConfirmModal
          title="Start Reverification Campaign"
          body={selectedUniId === 'all'
            ? `This will flag ALL non-alumni students across every university on the platform as needing reverification. They will see a banner prompting them to re-verify their student email. This is a platform-wide action.`
            : `This will flag all non-alumni students at ${scopeLabel} as needing reverification. They will see a banner prompting them to re-verify their student email.`}
          confirmLabel="Start Campaign"
          confirmStyle="primary"
          loading={actionLoading}
          onCancel={() => setShowStartConfirm(false)}
          onConfirm={async () => {
            setShowStartConfirm(false);
            await doAction(
              () => selectedUniId === 'all'
                ? adminService.startAllReverificationCampaign()
                : adminService.startReverificationCampaign(selectedUniId as number),
              `Reverification campaign started. Students have been flagged.`
            );
          }}
        />
      )}

      {showConvertConfirm && (
        <ConfirmModal
          title="Convert Unverified Users to Alumni"
          body={selectedUniId === 'all'
            ? `This will permanently mark all ${stats?.pending_count ?? 0} user(s) across every university who have not reverified as alumni. This is irreversible by committee members.`
            : `This will permanently mark ${stats?.pending_count ?? 0} user(s) who have not reverified as alumni at ${scopeLabel}. This action cannot be undone by the committee.`}
          confirmLabel="Convert to Alumni"
          confirmStyle="warning"
          loading={actionLoading}
          onCancel={() => setShowConvertConfirm(false)}
          onConfirm={async () => {
            setShowConvertConfirm(false);
            await doAction(
              () => selectedUniId === 'all'
                ? adminService.convertAllUnverifiedToAlumni()
                : adminService.convertUnverifiedToAlumni(selectedUniId as number),
              `Users converted to alumni successfully.`
            );
          }}
        />
      )}

      {showClearConfirm && (
        <ConfirmModal
          title="Cancel Campaign"
          body={selectedUniId === 'all'
            ? `This will clear all pending reverification flags across every university without converting anyone. The platform-wide campaign will be cancelled.`
            : `This will clear all pending reverification flags at ${scopeLabel} without converting anyone. The campaign will be cancelled.`}
          confirmLabel="Cancel Campaign"
          confirmStyle="neutral"
          loading={actionLoading}
          onCancel={() => setShowClearConfirm(false)}
          onConfirm={async () => {
            setShowClearConfirm(false);
            await doAction(
              () => selectedUniId === 'all'
                ? adminService.clearAllReverificationCampaign()
                : adminService.clearReverificationCampaign(selectedUniId as number),
              `Campaign cancelled. All flags cleared.`
            );
          }}
        />
      )}
    </div>
  );
};

// ─── Shared Confirm Modal ─────────────────────────────────────────────────────

interface ConfirmModalProps {
  title: string;
  body: string;
  confirmLabel: string;
  confirmStyle: 'primary' | 'warning' | 'neutral' | 'danger';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({ title, body, confirmLabel, confirmStyle, loading, onConfirm, onCancel }) => {
  const bgMap: Record<string, string> = {
    primary: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
    warning: 'linear-gradient(135deg, #d97706, #b45309)',
    danger: 'linear-gradient(135deg, #dc2626, #b91c1c)',
    neutral: 'rgba(255,255,255,0.15)',
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-gray-900 rounded-xl p-6 max-w-sm w-full border border-white/10 shadow-2xl">
        <h3 className="text-lg font-bold text-white mb-2">{title}</h3>
        <p className="text-gray-300 text-sm mb-6">{body}</p>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            disabled={loading}
            className="flex-1 py-2.5 rounded-lg font-medium text-white border border-white/20 hover:bg-white/10 transition-colors disabled:opacity-50 text-sm"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className="flex-1 py-2.5 rounded-lg font-medium text-white transition-colors disabled:opacity-50 text-sm"
            style={{ background: bgMap[confirmStyle] }}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ReverificationManager;
