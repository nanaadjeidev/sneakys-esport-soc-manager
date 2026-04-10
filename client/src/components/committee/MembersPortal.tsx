import React, { useState, useEffect, useCallback } from 'react';
import homeTheme from '../../config/homeTheme';
import { useAuth } from '../../contexts/AuthContext';
import {
  getPortalMembers,
  removePortalMember,
  markMemberAlumni,
  getAlumniApplications,
  reviewAlumniApplication,
  type PortalMember,
  type AlumniApplication,
} from '../../services/committeeService';

interface MembersPortalProps {
  uniId: number;
}

type PortalTab = 'members' | 'applications';
type MemberFilter = 'all' | 'student' | 'alumni';

// ─── Confirmation Modal ──────────────────────────────────────────────────────

interface ConfirmModalProps {
  title: string;
  body: string;
  confirmLabel: string;
  confirmStyle?: 'danger' | 'warning';
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({
  title, body, confirmLabel, confirmStyle = 'danger', onConfirm, onCancel, loading
}) => (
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
          style={{
            background: confirmStyle === 'danger'
              ? 'linear-gradient(135deg, #dc2626, #b91c1c)'
              : 'linear-gradient(135deg, #d97706, #b45309)',
          }}
        >
          {loading ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </div>
  </div>
);

// ─── Review Notes Modal ──────────────────────────────────────────────────────

interface ReviewModalProps {
  applicant: string;
  action: 'approved' | 'rejected';
  onConfirm: (notes: string) => void;
  onCancel: () => void;
  loading?: boolean;
}

const ReviewModal: React.FC<ReviewModalProps> = ({ applicant, action, onConfirm, onCancel, loading }) => {
  const [notes, setNotes] = useState('');

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-gray-900 rounded-xl p-6 max-w-sm w-full border border-white/10 shadow-2xl">
        <h3 className="text-lg font-bold text-white mb-1">
          {action === 'approved' ? 'Approve Application' : 'Reject Application'}
        </h3>
        <p className="text-gray-400 text-sm mb-4">
          {action === 'approved'
            ? `Approve ${applicant} as alumni?`
            : `Reject ${applicant}'s alumni application?`}
        </p>
        <div className="mb-5">
          <label className="block text-sm font-medium text-gray-300 mb-1">
            Notes <span className="text-gray-500">(optional)</span>
          </label>
          <textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Add a note for this decision..."
            className="w-full px-3 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm resize-none"
            style={{ fontSize: 16 }}
          />
        </div>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            disabled={loading}
            className="flex-1 py-2.5 rounded-lg font-medium text-white border border-white/20 hover:bg-white/10 transition-colors disabled:opacity-50 text-sm"
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm(notes)}
            disabled={loading}
            className="flex-1 py-2.5 rounded-lg font-medium text-white transition-colors disabled:opacity-50 text-sm"
            style={{
              background: action === 'approved'
                ? 'linear-gradient(135deg, #059669, #047857)'
                : 'linear-gradient(135deg, #dc2626, #b91c1c)',
            }}
          >
            {loading ? 'Processing...' : action === 'approved' ? 'Approve' : 'Reject'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Members Tab ─────────────────────────────────────────────────────────────

interface MembersTabProps {
  uniId: number;
}

const MembersTab: React.FC<MembersTabProps> = ({ uniId }) => {
  const [members, setMembers] = useState<PortalMember[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<MemberFilter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchInput, setSearchInput] = useState('');

  const [confirmRemove, setConfirmRemove] = useState<PortalMember | null>(null);
  const [confirmAlumni, setConfirmAlumni] = useState<PortalMember | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');

  const limit = 50;

  const fetchMembers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getPortalMembers(uniId, { page, limit, search, filter });
      setMembers(data.members);
      setTotal(data.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load members');
    } finally {
      setLoading(false);
    }
  }, [uniId, page, search, filter]);

  useEffect(() => { fetchMembers(); }, [fetchMembers]);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const handleRemove = async () => {
    if (!confirmRemove) return;
    setActionLoading(true);
    setActionError('');
    try {
      await removePortalMember(uniId, confirmRemove.user_id);
      setConfirmRemove(null);
      fetchMembers();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to remove member');
    } finally {
      setActionLoading(false);
    }
  };

  const handleMarkAlumni = async () => {
    if (!confirmAlumni) return;
    setActionLoading(true);
    setActionError('');
    try {
      await markMemberAlumni(uniId, confirmAlumni.user_id);
      setConfirmAlumni(null);
      fetchMembers();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to mark as alumni');
    } finally {
      setActionLoading(false);
    }
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div>
      {/* Search + Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none"
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            placeholder="Search by name or username..."
            className="w-full pl-9 pr-4 py-2.5 rounded-lg bg-white/10 border border-white/20 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm"
            style={{ fontSize: 16 }}
          />
        </div>
        <div className="flex gap-1 bg-white/5 rounded-lg p-1 flex-shrink-0">
          {(['all', 'student', 'alumni'] as MemberFilter[]).map(f => (
            <button
              key={f}
              onClick={() => { setFilter(f); setPage(1); }}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors capitalize ${
                filter === f ? 'text-white' : 'text-gray-400 hover:text-white'
              }`}
              style={filter === f ? { background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` } : {}}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {actionError && (
        <div className="bg-red-500/20 border border-red-500/40 rounded-lg p-3 mb-4 text-red-200 text-sm">
          {actionError}
        </div>
      )}

      {error && (
        <div className="bg-red-500/20 border border-red-500/40 rounded-lg p-4 text-red-200 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-16 rounded-lg bg-white/5 animate-pulse" />
          ))}
        </div>
      ) : members.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <svg className="w-10 h-10 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <p className="text-sm">No members found</p>
        </div>
      ) : (
        <div className="space-y-2">
          {members.map(member => (
            <div
              key={member.user_id}
              className="flex items-center gap-3 p-3 rounded-lg bg-white/5 border border-white/10 hover:bg-white/8 transition-colors"
            >
              {/* Avatar */}
              {member.avatar_url ? (
                <img
                  src={member.avatar_url}
                  alt=""
                  className="w-9 h-9 rounded-full flex-shrink-0 object-cover"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-white/10 flex-shrink-0 flex items-center justify-center">
                  <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                </div>
              )}

              {/* Name + badges */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-white font-medium text-sm truncate">{member.display_name}</span>
                  <span className="text-gray-500 text-xs">@{member.username}</span>
                  {member.is_alumni && (
                    <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      Alumni
                    </span>
                  )}
                  {member.needs_reverification && (
                    <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-orange-500/20 text-orange-300 border border-orange-500/30">
                      Needs reverification
                    </span>
                  )}
                  {!member.verified && (
                    <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-gray-500/20 text-gray-400 border border-gray-500/30">
                      Unverified
                    </span>
                  )}
                </div>
                {member.university_email && (
                  <p className="text-gray-500 text-xs mt-0.5 truncate">{member.university_email}</p>
                )}
              </div>

              {/* Actions */}
              <div className="flex gap-2 flex-shrink-0">
                {!member.is_alumni && (
                  <button
                    onClick={() => { setActionError(''); setConfirmAlumni(member); }}
                    title="Mark as alumni"
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-amber-300 border border-amber-500/30 hover:bg-amber-500/10 transition-colors"
                  >
                    Mark Alumni
                  </button>
                )}
                <button
                  onClick={() => { setActionError(''); setConfirmRemove(member); }}
                  title="Remove from university"
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-400 border border-red-500/30 hover:bg-red-500/10 transition-colors"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4 pt-4 border-t border-white/10">
          <p className="text-gray-400 text-sm">{total} member{total !== 1 ? 's' : ''}</p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1.5 rounded-lg text-sm font-medium text-gray-300 border border-white/20 hover:bg-white/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <span className="px-3 py-1.5 text-sm text-gray-400">
              {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="px-3 py-1.5 rounded-lg text-sm font-medium text-gray-300 border border-white/20 hover:bg-white/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {confirmRemove && (
        <ConfirmModal
          title="Remove Member"
          body={`Remove ${confirmRemove.display_name} (@${confirmRemove.username}) from this university? This will clear their university membership and any committee roles they hold here.`}
          confirmLabel="Remove"
          confirmStyle="danger"
          onConfirm={handleRemove}
          onCancel={() => setConfirmRemove(null)}
          loading={actionLoading}
        />
      )}

      {confirmAlumni && (
        <ConfirmModal
          title="Mark as Alumni"
          body={`Mark ${confirmAlumni.display_name} (@${confirmAlumni.username}) as alumni? Once marked, they will need to reverify using their student email to regain student status. This cannot be undone by the committee - only a platform admin can reverse it.`}
          confirmLabel="Mark as Alumni"
          confirmStyle="warning"
          onConfirm={handleMarkAlumni}
          onCancel={() => setConfirmAlumni(null)}
          loading={actionLoading}
        />
      )}
    </div>
  );
};

// ─── Applications Tab ─────────────────────────────────────────────────────────

interface ApplicationsTabProps {
  uniId: number;
}

const ApplicationsTab: React.FC<ApplicationsTabProps> = ({ uniId }) => {
  const [applications, setApplications] = useState<AlumniApplication[]>([]);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reviewing, setReviewing] = useState<{ app: AlumniApplication; action: 'approved' | 'rejected' } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');

  const fetchApplications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getAlumniApplications(uniId, statusFilter);
      setApplications(data.applications);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load applications');
    } finally {
      setLoading(false);
    }
  }, [uniId, statusFilter]);

  useEffect(() => { fetchApplications(); }, [fetchApplications]);

  const handleReview = async (notes: string) => {
    if (!reviewing) return;
    setActionLoading(true);
    setActionError('');
    try {
      await reviewAlumniApplication(uniId, reviewing.app.application_id, reviewing.action, notes);
      setReviewing(null);
      fetchApplications();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to review application');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div>
      {/* Status filter tabs */}
      <div className="flex gap-1 bg-white/5 rounded-lg p-1 mb-4 w-fit">
        {(['pending', 'approved', 'rejected'] as const).map(s => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors capitalize ${
              statusFilter === s ? 'text-white' : 'text-gray-400 hover:text-white'
            }`}
            style={statusFilter === s ? { background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` } : {}}
          >
            {s}
          </button>
        ))}
      </div>

      {actionError && (
        <div className="bg-red-500/20 border border-red-500/40 rounded-lg p-3 mb-4 text-red-200 text-sm">
          {actionError}
        </div>
      )}

      {error && (
        <div className="bg-red-500/20 border border-red-500/40 rounded-lg p-4 text-red-200 text-sm">{error}</div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-24 rounded-lg bg-white/5 animate-pulse" />
          ))}
        </div>
      ) : applications.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <svg className="w-10 h-10 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="text-sm">No {statusFilter} applications</p>
        </div>
      ) : (
        <div className="space-y-3">
          {applications.map(app => (
            <div key={app.application_id} className="p-4 rounded-lg bg-white/5 border border-white/10">
              <div className="flex items-start gap-3">
                {/* Avatar */}
                {app.avatar_url ? (
                  <img src={app.avatar_url} alt="" className="w-10 h-10 rounded-full flex-shrink-0 object-cover" />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-white/10 flex-shrink-0 flex items-center justify-center">
                    <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-white font-medium text-sm">{app.display_name}</span>
                    <span className="text-gray-500 text-xs">@{app.username}</span>
                    {app.discord_id && (
                      <span className="text-gray-500 text-xs">Discord: {app.discord_id}</span>
                    )}
                  </div>
                  <p className="text-gray-400 text-xs mt-0.5">
                    Applied {new Date(app.applied_at).toLocaleDateString()}
                  </p>
                  {app.message && (
                    <p className="text-gray-300 text-sm mt-2 bg-white/5 rounded-lg p-2.5 italic">
                      "{app.message}"
                    </p>
                  )}
                  {app.review_notes && (
                    <p className="text-gray-400 text-xs mt-2">
                      <span className="text-gray-500">Notes by {app.reviewed_by_display_name}:</span>{' '}
                      {app.review_notes}
                    </p>
                  )}
                </div>

                {statusFilter === 'pending' && (
                  <div className="flex gap-2 flex-shrink-0">
                    <button
                      onClick={() => { setActionError(''); setReviewing({ app, action: 'approved' }); }}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-green-300 border border-green-500/30 hover:bg-green-500/10 transition-colors"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => { setActionError(''); setReviewing({ app, action: 'rejected' }); }}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-red-400 border border-red-500/30 hover:bg-red-500/10 transition-colors"
                    >
                      Reject
                    </button>
                  </div>
                )}

                {statusFilter !== 'pending' && (
                  <span
                    className={`flex-shrink-0 px-2 py-1 rounded text-xs font-medium ${
                      app.status === 'approved'
                        ? 'bg-green-500/20 text-green-300 border border-green-500/30'
                        : 'bg-red-500/20 text-red-300 border border-red-500/30'
                    }`}
                  >
                    {app.status}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {reviewing && (
        <ReviewModal
          applicant={reviewing.app.display_name}
          action={reviewing.action}
          onConfirm={handleReview}
          onCancel={() => setReviewing(null)}
          loading={actionLoading}
        />
      )}
    </div>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────

const MembersPortal: React.FC<MembersPortalProps> = ({ uniId }) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<PortalTab>('members');
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [copiedMemberLink, setCopiedMemberLink] = useState(false);

  // Poll pending application count for badge
  useEffect(() => {
    const load = async () => {
      try {
        const data = await getAlumniApplications(uniId, 'pending');
        setPendingCount(data.applications.length);
      } catch {
        // non-critical
      }
    };
    load();
  }, [uniId]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-bold text-white">Members Portal</h2>
          <p className="text-gray-400 text-sm mt-0.5">
            Manage university members and review alumni applications
          </p>
        </div>
        {user?.university?.url_slug && (
          <button
            onClick={() => {
              const url = `${window.location.origin}/login?uni=${user.university!.url_slug}`;
              navigator.clipboard.writeText(url).then(() => {
                setCopiedMemberLink(true);
                setTimeout(() => setCopiedMemberLink(false), 2000);
              });
            }}
            className="px-3 py-1.5 rounded-lg text-sm font-medium transition-all duration-200 flex-shrink-0"
            style={{ border: '1px solid rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.6)' }}
          >
            {copiedMemberLink ? 'Copied!' : 'Copy member join link'}
          </button>
        )}
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1 border-b border-white/10">
        <button
          onClick={() => setActiveTab('members')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'members'
              ? 'border-purple-500 text-white'
              : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          <span className="flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            All Members
          </span>
        </button>
        <button
          onClick={() => setActiveTab('applications')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'applications'
              ? 'border-purple-500 text-white'
              : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          <span className="flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Alumni Applications
            {pendingCount !== null && pendingCount > 0 && (
              <span
                className="inline-flex items-center justify-center min-w-[1.25rem] h-5 rounded-full text-xs font-bold text-white"
                style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
              >
                {pendingCount}
              </span>
            )}
          </span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'members' ? (
        <MembersTab uniId={uniId} />
      ) : (
        <ApplicationsTab uniId={uniId} />
      )}
    </div>
  );
};

export default MembersPortal;
