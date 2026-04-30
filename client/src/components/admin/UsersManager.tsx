import { useState, useEffect, useCallback } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import Modal from './shared/Modal';
import ConfirmDialog from './shared/ConfirmDialog';
import PremiumBadge from '../shared/PremiumBadge';
import * as adminService from '../../services/adminService';

interface User {
  user_id: number;
  username: string;
  display_name: string;
  discord_id: string;
  avatar_url: string | null;
  university_email: string | null;
  personal_email: string | null;
  uni_id: number | null;
  university_name?: string;
  secondary_uni_id?: number | null;
  secondary_university_name?: string | null;
  verified: boolean;
  is_alumni: boolean;
  is_platform_admin: boolean;
  is_premium?: boolean;
  created_at: string;
  team_count?: number;
  committee_count?: number;
}

interface UserDetails extends User {
  secondary_university_name?: string | null;
  teams: Array<{
    team_id: number;
    team_name: string;
    game_name: string;
  }>;
  committees: Array<{
    role_id: number;
    committee_role: string;
    committee_name: string;
    start_date: string;
  }>;
}

const UsersManager = () => {
  const dialog = useDialog();
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search and filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterVerified, setFilterVerified] = useState<string>('all');
  const [filterAdmin, setFilterAdmin] = useState<string>('all');
  const [filterUniversity, setFilterUniversity] = useState<string>('all');

  // Pagination
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Modal states
  const [showUserModal, setShowUserModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserDetails | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(false);

  // University list for switching
  const [universities, setUniversities] = useState<{ uni_id: number; uni_name: string }[]>([]);

  // Action states
  const [showPromoteDialog, setShowPromoteDialog] = useState(false);
  const [showDemoteDialog, setShowDemoteDialog] = useState(false);
  const [showAlumniDialog, setShowAlumniDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showSwitchUniDialog, setShowSwitchUniDialog] = useState(false);
  const [switchUniTarget, setSwitchUniTarget] = useState<number | ''>('');
  const [secondaryUniTarget, setSecondaryUniTarget] = useState<number | ''>('');
  const [savingSecondaryUni, setSavingSecondaryUni] = useState(false);
  const [isActionSubmitting, setIsActionSubmitting] = useState(false);

  // Debounce search input; also reset to page 1 when search changes
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Reset to page 1 when filters change
  const handleFilterVerified = (v: string) => { setFilterVerified(v); setPage(1); };
  const handleFilterAdmin = (v: string) => { setFilterAdmin(v); setPage(1); };
  const handleFilterUniversity = (v: string) => { setFilterUniversity(v); setPage(1); };

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const params = new URLSearchParams({ page: String(page), limit: '50' });
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (filterVerified !== 'all') params.set('verified', String(filterVerified === 'verified'));
    if (filterAdmin !== 'all') params.set('is_admin', String(filterAdmin === 'admin'));
    if (filterUniversity === 'none') params.set('no_uni', 'true');
    else if (filterUniversity !== 'all') params.set('uni_id', filterUniversity);
    try {
      const data = await adminService.getAdminUsers(params);
      setUsers(data.users as unknown as User[]);
      setTotalCount(data.pagination.total);
      setTotalPages(data.pagination.pages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setIsLoading(false);
    }
  }, [page, debouncedSearch, filterVerified, filterAdmin, filterUniversity]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const fetchUniversities = async () => {
    try {
      const data = await adminService.getAdminUniversities();
      setUniversities(data.universities || []);
    } catch { /* non-critical */ }
  };

  useEffect(() => { fetchUniversities(); }, []);

  const fetchUserDetails = async (userId: number) => {
    setIsLoadingUser(true);
    try {
      const data = await adminService.getAdminUser(userId);
      if (data) {
        setSelectedUser(data.user as unknown as UserDetails);
        setShowUserModal(true);
      }
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to load user details', variant: 'danger' });
    } finally {
      setIsLoadingUser(false);
    }
  };

  const handlePromoteAdmin = async () => {
    if (!selectedUser) return;

    setIsActionSubmitting(true);
    try {
      await adminService.promoteUserAdmin(selectedUser.user_id);
      await fetchUsers();
      await fetchUserDetails(selectedUser.user_id);
      setShowPromoteDialog(false);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to promote user', variant: 'danger' });
    } finally {
      setIsActionSubmitting(false);
    }
  };

  const handleDemoteAdmin = async () => {
    if (!selectedUser) return;

    setIsActionSubmitting(true);
    try {
      await adminService.demoteUserAdmin(selectedUser.user_id);
      await fetchUsers();
      await fetchUserDetails(selectedUser.user_id);
      setShowDemoteDialog(false);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to demote user', variant: 'danger' });
    } finally {
      setIsActionSubmitting(false);
    }
  };

  const handleToggleAlumni = async () => {
    if (!selectedUser) return;

    setIsActionSubmitting(true);
    try {
      await adminService.toggleUserAlumni(selectedUser.user_id);
      await fetchUsers();
      await fetchUserDetails(selectedUser.user_id);
      setShowAlumniDialog(false);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update alumni status', variant: 'danger' });
    } finally {
      setIsActionSubmitting(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!selectedUser) return;
    setIsActionSubmitting(true);
    try {
      await adminService.deleteUser(selectedUser.user_id);
      setShowUserModal(false);
      setSelectedUser(null);
      await fetchUsers();
      setShowDeleteDialog(false);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to delete user', variant: 'danger' });
    } finally {
      setIsActionSubmitting(false);
    }
  };

  const handleSwitchUniversity = async () => {
    if (!selectedUser) return;
    setIsActionSubmitting(true);
    try {
      await adminService.updateUserUniversity(
        selectedUser.user_id,
        switchUniTarget === '' ? null : Number(switchUniTarget),
      );
      await fetchUsers();
      await fetchUserDetails(selectedUser.user_id);
      setShowSwitchUniDialog(false);
      setSwitchUniTarget('');
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to switch university', variant: 'danger' });
    } finally {
      setIsActionSubmitting(false);
    }
  };

  const handleSetSecondaryUniversity = async () => {
    if (!selectedUser) return;
    setSavingSecondaryUni(true);
    try {
      await adminService.updateUserSecondaryUniversity(
        selectedUser.user_id,
        secondaryUniTarget === '' ? null : Number(secondaryUniTarget),
      );
      await fetchUsers();
      await fetchUserDetails(selectedUser.user_id);
      setSecondaryUniTarget('');
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to set secondary university', variant: 'danger' });
    } finally {
      setSavingSecondaryUni(false);
    }
  };

  const handleChangeEmail = async (email: string) => {
    if (!selectedUser) return;
    await adminService.updateUserEmail(selectedUser.user_id, email);
    await fetchUsers();
    await fetchUserDetails(selectedUser.user_id);
  };

  const handleToggleUserPremium = async () => {
    if (!selectedUser) return;
    const grant = !selectedUser.is_premium;
    try {
      await adminService.setUserPremium(selectedUser.user_id, grant);
      setUsers(prev => prev.map(u =>
        u.user_id === selectedUser.user_id ? { ...u, is_premium: grant } : u
      ));
      setSelectedUser(prev => prev ? { ...prev, is_premium: grant } : prev);
    } catch {
      // silent - premium toggle failure is non-critical
    }
  };

  const handleManualVerify = async (email: string, uniId: number) => {
    if (!selectedUser) return;
    await adminService.verifyUserStudent(selectedUser.user_id, email, uniId);
    await fetchUsers();
    await fetchUserDetails(selectedUser.user_id);
  };

  const handleUnverify = async () => {
    if (!selectedUser) return;
    try {
      await adminService.unverifyUser(selectedUser.user_id);
      await fetchUsers();
      await fetchUserDetails(selectedUser.user_id);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to revoke verification', variant: 'danger' });
    }
  };


  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
          Users
        </h1>
        <p style={{ color: homeTheme.text.secondary }}>
          View and manage platform users
        </p>
      </div>

      {/* Search and Filters */}
      <div className="mb-6 space-y-4">
        {/* Search Bar */}
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by username, email, or Discord ID..."
            className="w-full px-4 py-3 pl-12 rounded-lg border outline-none transition-colors"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = homeTheme.accents.primary;
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = `${homeTheme.accents.primary}33`;
            }}
          />
          <svg
            className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            style={{ color: homeTheme.text.muted }}
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>

        {/* Filter Buttons */}
        <div className="flex flex-wrap gap-3">
          <select
            value={filterVerified}
            onChange={(e) => handleFilterVerified(e.target.value)}
            className="px-4 py-2 rounded-lg border outline-none transition-colors"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          >
            <option value="all">All Verification Status</option>
            <option value="verified">Verified Only</option>
            <option value="unverified">Unverified Only</option>
          </select>

          <select
            value={filterAdmin}
            onChange={(e) => handleFilterAdmin(e.target.value)}
            className="px-4 py-2 rounded-lg border outline-none transition-colors"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          >
            <option value="all">All Admin Status</option>
            <option value="admin">Admins Only</option>
            <option value="non-admin">Non-Admins Only</option>
          </select>

          <select
            value={filterUniversity}
            onChange={(e) => handleFilterUniversity(e.target.value)}
            className="px-4 py-2 rounded-lg border outline-none transition-colors"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
          >
            <option value="all">All Universities</option>
            <option value="none">No University</option>
            {universities.map((uni) => (
              <option key={uni.uni_id} value={uni.uni_id}>
                {uni.uni_name}
              </option>
            ))}
          </select>
        </div>

        {/* Results Count */}
        <p className="text-sm" style={{ color: homeTheme.text.muted }}>
          {isLoading ? 'Loading...' : `Showing ${users.length} of ${totalCount} users (page ${page} of ${totalPages})`}
        </p>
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
      ) : users.length === 0 ? (
        <div className="text-center py-12">
          <p style={{ color: homeTheme.text.secondary }}>
            No users match your search criteria
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {users.map((user) => (
              <UserRow key={user.user_id} user={user} onClick={() => fetchUserDetails(user.user_id)} />
            ))}
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-40"
                style={{ backgroundColor: homeTheme.background.secondary, color: homeTheme.text.primary, border: `1px solid ${homeTheme.accents.primary}33` }}
              >
                Previous
              </button>
              <span className="text-sm" style={{ color: homeTheme.text.muted }}>
                {page} / {totalPages}
              </span>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-40"
                style={{ backgroundColor: homeTheme.background.secondary, color: homeTheme.text.primary, border: `1px solid ${homeTheme.accents.primary}33` }}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}

      {/* User Detail Modal */}
      {selectedUser && (
        <Modal
          isOpen={showUserModal}
          onClose={() => {
            setShowUserModal(false);
            setSelectedUser(null);
          }}
          title="User Details"
          maxWidth="max-w-3xl"
        >
          <UserDetailView
            user={selectedUser}
            universities={universities}
            switchUniTarget={switchUniTarget}
            onSwitchUniTargetChange={setSwitchUniTarget}
            secondaryUniTarget={secondaryUniTarget}
            onSecondaryUniTargetChange={setSecondaryUniTarget}
            onSetSecondaryUniversity={handleSetSecondaryUniversity}
            savingSecondaryUni={savingSecondaryUni}
            onPromoteAdmin={() => setShowPromoteDialog(true)}
            onDemoteAdmin={() => setShowDemoteDialog(true)}
            onToggleAlumni={() => setShowAlumniDialog(true)}
            onDeleteUser={() => setShowDeleteDialog(true)}
            onSwitchUniversity={() => setShowSwitchUniDialog(true)}
            onTogglePremium={handleToggleUserPremium}
            onChangeEmail={handleChangeEmail}
            onManualVerify={handleManualVerify}
            onUnverify={handleUnverify}
          />
        </Modal>
      )}

      {/* Promote Confirmation */}
      <ConfirmDialog
        isOpen={showPromoteDialog}
        onClose={() => setShowPromoteDialog(false)}
        onConfirm={handlePromoteAdmin}
        title="Promote to Platform Admin"
        message={`Are you sure you want to promote ${selectedUser?.display_name} to platform admin? They will have full access to all admin features.`}
        confirmText="Promote"
        cancelText="Cancel"
      />

      {/* Demote Confirmation */}
      <ConfirmDialog
        isOpen={showDemoteDialog}
        onClose={() => setShowDemoteDialog(false)}
        onConfirm={handleDemoteAdmin}
        title="Demote Admin"
        message={`Are you sure you want to remove admin access from ${selectedUser?.display_name}?`}
        confirmText="Demote"
        cancelText="Cancel"
        isDangerous={true}
      />

      {/* Toggle Alumni Confirmation */}
      <ConfirmDialog
        isOpen={showAlumniDialog}
        onClose={() => setShowAlumniDialog(false)}
        onConfirm={handleToggleAlumni}
        title={selectedUser?.is_alumni ? 'Mark as Student' : 'Mark as Alumni'}
        message={`Are you sure you want to mark ${selectedUser?.display_name} as ${selectedUser?.is_alumni ? 'a student' : 'an alumni'}? ${!selectedUser?.is_alumni ? 'This will automatically change any teams they are in to Alumni teams.' : ''}`}
        confirmText={selectedUser?.is_alumni ? 'Mark as Student' : 'Mark as Alumni'}
        cancelText="Cancel"
        isDangerous={false}
      />

      {/* Delete User Confirmation */}
      <ConfirmDialog
        isOpen={showDeleteDialog}
        onClose={() => setShowDeleteDialog(false)}
        onConfirm={handleDeleteUser}
        title="Delete User"
        message={`Are you sure you want to permanently delete ${selectedUser?.display_name} (@${selectedUser?.username})? This action cannot be undone and will remove all their data including team memberships, committee roles, and profile information.`}
        confirmText="Delete Permanently"
        cancelText="Cancel"
        isDangerous={true}
      />

      {/* Switch University Confirmation */}
      <ConfirmDialog
        isOpen={showSwitchUniDialog}
        onClose={() => { setShowSwitchUniDialog(false); setSwitchUniTarget(''); }}
        onConfirm={handleSwitchUniversity}
        title="Switch University"
        message={`Switch ${selectedUser?.display_name}'s university? They will be marked as inactive on any active teams from their current university and their email verification will be reset.`}
        confirmText="Switch University"
        cancelText="Cancel"
        isDangerous={false}
      />
    </div>
  );
};

// User Row Component
interface UserRowProps {
  user: User;
  onClick: () => void;
}

const UserRow = ({ user, onClick }: UserRowProps) => {
  return (
    <button
      onClick={onClick}
      className="w-full p-4 rounded-xl border text-left transition-all duration-200 hover:shadow-lg"
      style={{
        backgroundColor: homeTheme.background.secondary,
        borderColor: `${homeTheme.accents.primary}22`,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = `${homeTheme.accents.primary}66`;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = `${homeTheme.accents.primary}22`;
      }}
    >
      <div className="flex items-center gap-4">
        {/* Avatar */}
        {user.avatar_url ? (
          <img
            src={user.avatar_url}
            alt={user.display_name}
            className="w-12 h-12 rounded-full"
          />
        ) : (
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold"
            style={{
              background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
            }}
          >
            {user.display_name.charAt(0).toUpperCase()}
          </div>
        )}

        {/* User Info */}
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <h3 className="font-bold" style={{ color: homeTheme.text.primary }}>
              {user.display_name}
            </h3>
            {user.is_premium && <PremiumBadge variant="user" size={11} />}
            {user.is_platform_admin && (
              <span
                className="text-xs px-2 py-1 rounded"
                style={{
                  backgroundColor: `${homeTheme.accents.secondary}22`,
                  color: homeTheme.accents.secondary,
                }}
              >
                Admin
              </span>
            )}
            {user.verified ? (
              <span
                className="text-xs px-2 py-0.5 rounded flex items-center gap-1"
                style={{ backgroundColor: 'rgba(16,185,129,0.15)', color: '#10b981' }}
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Verified
              </span>
            ) : (
              <span
                className="text-xs px-2 py-0.5 rounded"
                style={{ backgroundColor: 'rgba(239,68,68,0.12)', color: '#ef4444' }}
              >
                Unverified
              </span>
            )}
          </div>
          <p className="text-sm mb-1" style={{ color: homeTheme.text.secondary }}>
            @{user.username} • {user.university_name || 'No university'}
          </p>
          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
            {user.university_email || user.personal_email || 'No email'}
          </p>
        </div>

        {/* Stats */}
        <div className="flex gap-6">
          <div className="text-center">
            <p className="text-lg font-bold" style={{ color: homeTheme.accents.primary }}>
              {user.team_count || 0}
            </p>
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Teams
            </p>
          </div>
          <div className="text-center">
            <p className="text-lg font-bold" style={{ color: homeTheme.accents.primary }}>
              {user.committee_count || 0}
            </p>
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              Roles
            </p>
          </div>
        </div>

        {/* Arrow */}
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.text.muted }}>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
      </div>
    </button>
  );
};

// User Detail View Component
interface UserDetailViewProps {
  user: UserDetails;
  universities: { uni_id: number; uni_name: string }[];
  switchUniTarget: number | '';
  onSwitchUniTargetChange: (v: number | '') => void;
  secondaryUniTarget: number | '';
  onSecondaryUniTargetChange: (v: number | '') => void;
  onSetSecondaryUniversity: () => void;
  savingSecondaryUni: boolean;
  onPromoteAdmin: () => void;
  onDemoteAdmin: () => void;
  onToggleAlumni: () => void;
  onDeleteUser: () => void;
  onSwitchUniversity: () => void;
  onTogglePremium: () => void;
  onChangeEmail: (email: string) => Promise<void>;
  onManualVerify: (email: string, uniId: number) => Promise<void>;
  onUnverify: () => Promise<void>;
}

const UserDetailView = ({ user, universities, switchUniTarget, onSwitchUniTargetChange, secondaryUniTarget, onSecondaryUniTargetChange, onSetSecondaryUniversity, savingSecondaryUni, onPromoteAdmin, onDemoteAdmin, onToggleAlumni, onDeleteUser, onSwitchUniversity, onTogglePremium, onChangeEmail, onManualVerify, onUnverify }: UserDetailViewProps) => {
  const [emailInput, setEmailInput] = useState(user.university_email || '');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [savingEmail, setSavingEmail] = useState(false);

  const [verifyEmail, setVerifyEmail] = useState(user.university_email || '');
  const [verifyUniId, setVerifyUniId] = useState<number | ''>(user.uni_id ?? '');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [savingVerify, setSavingVerify] = useState(false);

  const handleVerifySubmit = async () => {
    const trimmed = verifyEmail.trim().toLowerCase();
    if (!trimmed) { setVerifyError('Email is required'); return; }
    if (!verifyUniId) { setVerifyError('University is required'); return; }
    setSavingVerify(true);
    setVerifyError(null);
    try {
      await onManualVerify(trimmed, Number(verifyUniId));
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Failed to verify user');
    } finally {
      setSavingVerify(false);
    }
  };

  const handleEmailSubmit = async () => {
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed) { setEmailError('Email cannot be empty'); return; }
    setSavingEmail(true);
    setEmailError(null);
    try {
      await onChangeEmail(trimmed);
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Failed to update email');
    } finally {
      setSavingEmail(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* User Header */}
      <div className="flex items-start gap-4 pb-6 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
        {user.avatar_url ? (
          <img
            src={user.avatar_url}
            alt={user.display_name}
            className="w-20 h-20 rounded-full"
          />
        ) : (
          <div
            className="w-20 h-20 rounded-full flex items-center justify-center text-white text-2xl font-bold"
            style={{
              background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
            }}
          >
            {user.display_name.charAt(0).toUpperCase()}
          </div>
        )}
        <div className="flex-1">
          <h3 className="text-2xl font-bold mb-1" style={{ color: homeTheme.text.primary }}>
            {user.display_name}
          </h3>
          <p className="text-sm mb-2" style={{ color: homeTheme.text.secondary }}>
            @{user.username}
          </p>
          <div className="flex flex-wrap gap-2">
            {user.is_premium && <PremiumBadge variant="user" size={12} />}
            {user.verified && (
              <span
                className="text-xs px-2 py-1 rounded flex items-center gap-1"
                style={{
                  backgroundColor: `${homeTheme.accents.primary}22`,
                  color: homeTheme.accents.primary,
                }}
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Verified
              </span>
            )}
            {user.is_platform_admin && (
              <span
                className="text-xs px-2 py-1 rounded"
                style={{
                  backgroundColor: `${homeTheme.accents.secondary}22`,
                  color: homeTheme.accents.secondary,
                }}
              >
                Platform Admin
              </span>
            )}
            {user.is_alumni && (
              <span
                className="text-xs px-2 py-1 rounded"
                style={{
                  backgroundColor: `${homeTheme.text.muted}22`,
                  color: homeTheme.text.muted,
                }}
              >
                Alumni
              </span>
            )}
          </div>
        </div>
      </div>

      {/* User Information */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <InfoField label="Discord ID" value={user.discord_id} mono />
        <InfoField label="University" value={user.university_name || 'None'} />
        <InfoField label="Secondary University" value={user.secondary_university_name || 'None'} />
        <InfoField label="University Email" value={user.university_email || 'None'} />
        <InfoField label="Personal Email" value={user.personal_email || 'None'} />
        <InfoField label="User ID" value={user.user_id.toString()} mono />
        <InfoField label="Joined" value={new Date(user.created_at).toLocaleDateString()} />
      </div>

      {/* Teams */}
      <div>
        <h4 className="text-lg font-bold mb-3" style={{ color: homeTheme.text.primary }}>
          Teams ({user.teams.length})
        </h4>
        {user.teams.length === 0 ? (
          <p className="text-sm" style={{ color: homeTheme.text.muted }}>
            Not in any teams
          </p>
        ) : (
          <div className="space-y-2">
            {user.teams.map((team) => (
              <div
                key={team.team_id}
                className="p-3 rounded-lg border"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}22`,
                }}
              >
                <p className="font-semibold" style={{ color: homeTheme.text.primary }}>
                  {team.team_name}
                </p>
                <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                  {team.game_name}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Committee Roles */}
      <div>
        <h4 className="text-lg font-bold mb-3" style={{ color: homeTheme.text.primary }}>
          Committee Roles ({user.committees.length})
        </h4>
        {user.committees.length === 0 ? (
          <p className="text-sm" style={{ color: homeTheme.text.muted }}>
            No committee roles
          </p>
        ) : (
          <div className="space-y-2">
            {user.committees.map((role) => (
              <div
                key={role.role_id}
                className="p-3 rounded-lg border"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}22`,
                }}
              >
                <p className="font-semibold" style={{ color: homeTheme.text.primary }}>
                  {role.committee_role}
                </p>
                <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                  {role.committee_name} • Since {new Date(role.start_date).toLocaleDateString()}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Admin Actions */}
      <div className="pt-4 border-t space-y-4" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
        <h4 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
          Admin Actions
        </h4>

        {/* Premium toggle */}
        <div className="flex flex-wrap gap-3">
          <button
            onClick={onTogglePremium}
            className="px-4 py-2 rounded-lg font-medium transition-colors"
            style={{
              backgroundColor: user.is_premium ? 'rgba(139,92,246,0.15)' : 'rgba(139,92,246,0.08)',
              color: '#8b5cf6',
              border: `1px solid ${user.is_premium ? 'rgba(139,92,246,0.4)' : 'rgba(139,92,246,0.2)'}`,
            }}
          >
            {user.is_premium ? 'Revoke Premium' : 'Grant Premium'}
          </button>
        </div>

        {/* Verification */}
        <div
          className="rounded-lg p-4 space-y-3"
          style={{
            backgroundColor: user.verified ? 'rgba(16,185,129,0.05)' : 'rgba(239,68,68,0.05)',
            border: `1px solid ${user.verified ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.25)'}`,
          }}
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>Email Verification</p>
            <span
              className="text-xs px-2 py-1 rounded font-medium"
              style={{
                backgroundColor: user.verified ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
                color: user.verified ? '#10b981' : '#ef4444',
              }}
            >
              {user.verified ? 'Verified' : 'Unverified'}
            </span>
          </div>

          {user.verified ? (
            <>
              <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                Revoking verification will require the user to re-verify their email before accessing verified-only features.
              </p>
              <button
                onClick={onUnverify}
                className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                style={{ backgroundColor: 'rgba(239,68,68,0.15)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.3)' }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(239,68,68,0.25)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'rgba(239,68,68,0.15)'; }}
              >
                Revoke Verification
              </button>
            </>
          ) : (
            <>
              <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                Manually verify this user by setting their university email and confirming their university. The email must match the university's domain.
              </p>
              <div className="space-y-2">
                <select
                  value={verifyUniId}
                  onChange={(e) => { setVerifyUniId(e.target.value === '' ? '' : Number(e.target.value)); setVerifyError(null); }}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                  style={{ backgroundColor: homeTheme.background.secondary, borderColor: verifyError ? 'rgba(239,68,68,0.5)' : `${homeTheme.accents.primary}33`, color: homeTheme.text.primary }}
                >
                  <option value="">Select university...</option>
                  {universities.map(u => (
                    <option key={u.uni_id} value={u.uni_id}>{u.uni_name}</option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={verifyEmail}
                    onChange={(e) => { setVerifyEmail(e.target.value); setVerifyError(null); }}
                    placeholder="student@university.ac.uk"
                    className="flex-1 px-3 py-2 rounded-lg text-sm border outline-none"
                    style={{
                      backgroundColor: homeTheme.background.secondary,
                      borderColor: verifyError ? 'rgba(239,68,68,0.5)' : `${homeTheme.accents.primary}33`,
                      color: homeTheme.text.primary,
                      fontSize: '16px',
                    }}
                  />
                  <button
                    onClick={handleVerifySubmit}
                    disabled={savingVerify || !verifyEmail.trim() || !verifyUniId}
                    className="px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-40 transition-opacity"
                    style={{ backgroundColor: 'rgba(16,185,129,0.15)', color: '#10b981', border: '1px solid rgba(16,185,129,0.3)' }}
                  >
                    {savingVerify ? 'Saving...' : 'Verify'}
                  </button>
                </div>
              </div>
              {verifyError && <p className="text-xs" style={{ color: '#ef4444' }}>{verifyError}</p>}
            </>
          )}
        </div>

        {/* Existing actions row */}
        <div className="flex flex-wrap gap-3">
          {!user.is_platform_admin ? (
            <button
              onClick={onPromoteAdmin}
              className="px-4 py-2 rounded-lg font-medium transition-colors"
              style={{
                backgroundColor: `${homeTheme.accents.primary}22`,
                color: homeTheme.accents.primary,
              }}
              onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}33`; }}
              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; }}
            >
              Promote to Admin
            </button>
          ) : (
            <button
              onClick={onDemoteAdmin}
              className="px-4 py-2 rounded-lg font-medium transition-colors"
              style={{ backgroundColor: 'rgba(239, 68, 68, 0.2)', color: '#ef4444' }}
              onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.3)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.2)'; }}
            >
              Demote Admin
            </button>
          )}
          <button
            onClick={onToggleAlumni}
            className="px-4 py-2 rounded-lg font-medium transition-colors"
            style={{
              backgroundColor: user.is_alumni ? 'rgba(16, 185, 129, 0.2)' : 'rgba(59, 130, 246, 0.2)',
              color: user.is_alumni ? '#10b981' : '#3b82f6',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = user.is_alumni ? 'rgba(16, 185, 129, 0.3)' : 'rgba(59, 130, 246, 0.3)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = user.is_alumni ? 'rgba(16, 185, 129, 0.2)' : 'rgba(59, 130, 246, 0.2)'; }}
          >
            {user.is_alumni ? 'Mark as Student' : 'Mark as Alumni'}
          </button>
        </div>

        {/* Switch University */}
        <div className="rounded-lg p-4 space-y-3" style={{ backgroundColor: `${homeTheme.accents.primary}0a`, border: `1px solid ${homeTheme.accents.primary}22` }}>
          <p className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>Switch University</p>
          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
            Current: {user.university_name || 'None'}. Switching will mark the user inactive on their current university's teams and reset email verification.
          </p>
          <div className="flex gap-2">
            <select
              value={switchUniTarget}
              onChange={(e) => onSwitchUniTargetChange(e.target.value === '' ? '' : Number(e.target.value))}
              className="flex-1 px-3 py-2 rounded-lg text-sm border outline-none"
              style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary }}
            >
              <option value="">Remove from university</option>
              {universities.filter(u => u.uni_id !== user.uni_id).map(u => (
                <option key={u.uni_id} value={u.uni_id}>{u.uni_name}</option>
              ))}
            </select>
            <button
              onClick={onSwitchUniversity}
              disabled={switchUniTarget === '' && !user.uni_id}
              className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-40 transition-opacity"
              style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
            >
              Apply
            </button>
          </div>
        </div>

        {/* Change University Email */}
        <div className="rounded-lg p-4 space-y-3" style={{ backgroundColor: 'rgba(234,179,8,0.05)', border: '1px solid rgba(234,179,8,0.2)' }}>
          <p className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>Change University Email</p>
          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
            Changing the email will unverify the user — they will need to re-verify. Email must match the university's domain.
          </p>
          <div className="flex gap-2">
            <input
              type="email"
              value={emailInput}
              onChange={(e) => { setEmailInput(e.target.value); setEmailError(null); }}
              placeholder="student@university.ac.uk"
              className="flex-1 px-3 py-2 rounded-lg text-sm border outline-none"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: emailError ? 'rgba(239,68,68,0.5)' : `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
                fontSize: '16px',
              }}
            />
            <button
              onClick={handleEmailSubmit}
              disabled={savingEmail || !emailInput.trim()}
              className="px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-40 transition-opacity"
              style={{ backgroundColor: 'rgba(234,179,8,0.15)', color: 'rgb(234,179,8)', border: '1px solid rgba(234,179,8,0.3)' }}
            >
              {savingEmail ? 'Saving...' : 'Apply'}
            </button>
          </div>
          {emailError && <p className="text-xs" style={{ color: '#ef4444' }}>{emailError}</p>}
        </div>

        {/* Secondary University (dual enrollment) */}
        <div className="rounded-lg p-4 space-y-3" style={{ backgroundColor: 'rgba(99,102,241,0.05)', border: '1px solid rgba(99,102,241,0.2)' }}>
          <p className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>Secondary University (Dual Enrollment)</p>
          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
            Current: {user.secondary_university_name || 'None'}. Grants access to internal sections of a second university.
          </p>
          <div className="flex gap-2">
            <select
              value={secondaryUniTarget}
              onChange={(e) => onSecondaryUniTargetChange(e.target.value === '' ? '' : Number(e.target.value))}
              className="flex-1 px-3 py-2 rounded-lg text-sm border outline-none"
              style={{ backgroundColor: homeTheme.background.secondary, borderColor: `${homeTheme.accents.primary}33`, color: homeTheme.text.primary }}
            >
              <option value="">Remove secondary enrollment</option>
              {universities.filter(u => u.uni_id !== user.uni_id).map(u => (
                <option key={u.uni_id} value={u.uni_id}>{u.uni_name}</option>
              ))}
            </select>
            <button
              onClick={onSetSecondaryUniversity}
              disabled={savingSecondaryUni}
              className="px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-40 transition-opacity"
              style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
            >
              {savingSecondaryUni ? 'Saving...' : 'Apply'}
            </button>
          </div>
        </div>

        {/* Danger zone */}
        <div className="rounded-lg p-4 space-y-3" style={{ backgroundColor: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.2)' }}>
          <p className="text-sm font-semibold text-red-400">Danger Zone</p>
          <p className="text-xs" style={{ color: homeTheme.text.muted }}>
            Permanently delete this user and all their associated data. This cannot be undone.
          </p>
          <button
            onClick={onDeleteUser}
            className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            style={{ backgroundColor: 'rgba(239, 68, 68, 0.2)', color: '#ef4444' }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.3)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.2)'; }}
          >
            Delete User
          </button>
        </div>
      </div>
    </div>
  );
};

// Info Field Component
interface InfoFieldProps {
  label: string;
  value: string;
  mono?: boolean;
}

const InfoField = ({ label, value, mono = false }: InfoFieldProps) => {
  return (
    <div>
      <p className="text-xs mb-1" style={{ color: homeTheme.text.muted }}>
        {label}
      </p>
      <p className={`text-sm ${mono ? 'font-mono' : ''}`} style={{ color: homeTheme.text.primary }}>
        {value}
      </p>
    </div>
  );
};

export default UsersManager;
