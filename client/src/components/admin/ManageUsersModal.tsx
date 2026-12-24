import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import * as adminService from '../../services/adminService';

interface ManageUsersModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface User {
  user_id: number;
  username: string;
  display_name: string;
  university_email: string;
  university_name: string;
  uni_id: number | null;
  verified: boolean;
  is_alumni: boolean;
  is_platform_admin: boolean;
  created_at: string;
}

interface University {
  uni_id: number;
  uni_name: string;
}

const ManageUsersModal = ({ isOpen, onClose }: ManageUsersModalProps) => {
  const dialog = useDialog();
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [verifyingUserId, setVerifyingUserId] = useState<number | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [selectedUniId, setSelectedUniId] = useState<number | null>(null);
  const [universities, setUniversities] = useState<University[]>([]);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyLoading, setVerifyLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchUsers();
      if (universities.length === 0) {
        adminService.getAdminUniversities().then(data => {
          setUniversities(data.universities as unknown as University[]);
        }).catch(() => {});
      }
    }
  }, [isOpen, searchTerm, page]);

  const fetchUsers = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        search: searchTerm,
        page: page.toString(),
        limit: '20',
      });

      const data = await adminService.getAdminUsers(params);
      setUsers(data.users as unknown as User[]);
      setTotalPages((data as unknown as { pagination: { pages: number } }).pagination?.pages ?? 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePromoteAdmin = async (userId: number) => {
    const ok = await dialog.confirm({ message: 'Are you sure you want to promote this user to platform admin?', variant: 'warning' });
    if (!ok) return;

    try {
      await adminService.promoteUserAdmin(userId);
      fetchUsers();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to promote user', variant: 'danger' });
    }
  };

  const handleDemoteAdmin = async (userId: number) => {
    const ok = await dialog.confirm({ message: 'Are you sure you want to remove admin status from this user?', variant: 'warning' });
    if (!ok) return;

    try {
      await adminService.demoteUserAdmin(userId);
      fetchUsers();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to demote user', variant: 'danger' });
    }
  };

  const handleVerifyStudent = async (userId: number) => {
    if (!emailInput.trim()) {
      setVerifyError('Please enter a student email address');
      return;
    }
    if (!selectedUniId) {
      setVerifyError('Please select a university');
      return;
    }
    setVerifyLoading(true);
    setVerifyError(null);
    try {
      await adminService.verifyUserStudent(userId, emailInput.trim(), selectedUniId);
      setVerifyingUserId(null);
      setEmailInput('');
      setSelectedUniId(null);
      fetchUsers();
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Failed to verify student');
    } finally {
      setVerifyLoading(false);
    }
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
            Manage Users
          </h2>
          <p style={{ color: homeTheme.text.secondary }}>
            View and manage platform users
          </p>
        </div>

        {/* Search */}
        <div className="mb-4">
          <input
            type="text"
            placeholder="Search by username, name, or email..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            className="w-full px-4 py-2 rounded-lg border transition-colors focus:outline-none focus:ring-2"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary
            }}
          />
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

        {/* Users List */}
        <div className="flex-1 overflow-y-auto mb-4">
          {isLoading ? (
            <div className="text-center py-12">
              <div
                className="inline-block animate-spin rounded-full h-8 w-8 border-b-2"
                style={{ borderColor: homeTheme.accents.primary }}
              ></div>
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-12" style={{ color: homeTheme.text.secondary }}>
              No users found
            </div>
          ) : (
            <div className="space-y-2">
              {users.map((user) => (
                <div
                  key={user.user_id}
                  className="p-4 rounded-lg border"
                  style={{
                    backgroundColor: homeTheme.background.secondary,
                    borderColor: `${homeTheme.accents.primary}22`
                  }}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold" style={{ color: homeTheme.text.primary }}>
                          {user.display_name}
                        </h3>
                        {user.is_platform_admin && (
                          <span
                            className="text-xs px-2 py-1 rounded"
                            style={{
                              backgroundColor: `${homeTheme.accents.primary}22`,
                              color: homeTheme.accents.primary
                            }}
                          >
                            Admin
                          </span>
                        )}
                        {user.verified ? (
                          <span
                            className="text-xs px-2 py-1 rounded"
                            style={{ backgroundColor: '#00ff0011', color: '#66ff66' }}
                          >
                            Verified
                          </span>
                        ) : (
                          <span
                            className="text-xs px-2 py-1 rounded"
                            style={{ backgroundColor: '#ffaa0011', color: '#ffaa44' }}
                          >
                            Unverified
                          </span>
                        )}
                        {user.is_alumni && (
                          <span
                            className="text-xs px-2 py-1 rounded"
                            style={{ backgroundColor: '#8888ff11', color: '#aaaaff' }}
                          >
                            Alumni
                          </span>
                        )}
                      </div>
                      <p className="text-sm mb-1" style={{ color: homeTheme.text.secondary }}>
                        @{user.username}
                      </p>
                      <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                        {user.university_email || 'No email set'} &bull; {user.university_name || 'No university'}
                      </p>
                    </div>
                    <div className="flex gap-2 flex-wrap justify-end">
                      <button
                        onClick={() => {
                          if (verifyingUserId === user.user_id) {
                            setVerifyingUserId(null);
                            setEmailInput('');
                            setSelectedUniId(null);
                            setVerifyError(null);
                          } else {
                            setVerifyingUserId(user.user_id);
                            setEmailInput(user.university_email || '');
                            setSelectedUniId(user.uni_id);
                            setVerifyError(null);
                          }
                        }}
                        className="px-3 py-1 text-sm rounded border transition-colors"
                        style={{
                          borderColor: '#00cc6633',
                          color: '#00cc66'
                        }}
                      >
                        Set Student
                      </button>
                      {!user.is_platform_admin ? (
                        <button
                          onClick={() => handlePromoteAdmin(user.user_id)}
                          className="px-3 py-1 text-sm rounded border transition-colors"
                          style={{
                            borderColor: `${homeTheme.accents.primary}33`,
                            color: homeTheme.accents.primary
                          }}
                        >
                          Promote
                        </button>
                      ) : (
                        <button
                          onClick={() => handleDemoteAdmin(user.user_id)}
                          className="px-3 py-1 text-sm rounded border transition-colors"
                          style={{
                            borderColor: '#ff000033',
                            color: '#ff6666'
                          }}
                        >
                          Demote
                        </button>
                      )}
                    </div>
                  </div>
                  {verifyingUserId === user.user_id && (
                    <div className="mt-3 pt-3 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                      <p className="text-xs mb-2" style={{ color: homeTheme.text.secondary }}>
                        Set student email and university. Email must match the university's domain.
                      </p>
                      <div className="flex gap-2 flex-wrap mb-2">
                        <select
                          value={selectedUniId ?? ''}
                          onChange={(e) => { setSelectedUniId(e.target.value ? Number(e.target.value) : null); setVerifyError(null); }}
                          className="flex-1 min-w-0 px-3 py-2 rounded border text-sm focus:outline-none focus:ring-2"
                          style={{
                            backgroundColor: homeTheme.background.primary,
                            borderColor: verifyError && !selectedUniId ? '#ff000066' : `${homeTheme.accents.primary}33`,
                            color: homeTheme.text.primary,
                          }}
                        >
                          <option value="">Select university...</option>
                          {universities.map(uni => (
                            <option key={uni.uni_id} value={uni.uni_id}>{uni.uni_name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex gap-2 flex-wrap">
                        <input
                          type="email"
                          placeholder="student@university.ac.uk"
                          value={emailInput}
                          onChange={(e) => { setEmailInput(e.target.value); setVerifyError(null); }}
                          className="flex-1 min-w-0 px-3 py-2 rounded border text-sm focus:outline-none focus:ring-2"
                          style={{
                            backgroundColor: homeTheme.background.primary,
                            borderColor: verifyError ? '#ff000066' : `${homeTheme.accents.primary}33`,
                            color: homeTheme.text.primary,
                            fontSize: '16px'
                          }}
                        />
                        <button
                          onClick={() => handleVerifyStudent(user.user_id)}
                          disabled={verifyLoading}
                          className="px-3 py-2 text-sm rounded border transition-colors disabled:opacity-50"
                          style={{ borderColor: '#00cc6633', color: '#00cc66' }}
                        >
                          {verifyLoading ? 'Saving...' : 'Confirm'}
                        </button>
                        <button
                          onClick={() => { setVerifyingUserId(null); setEmailInput(''); setSelectedUniId(null); setVerifyError(null); }}
                          className="px-3 py-2 text-sm rounded border transition-colors"
                          style={{ borderColor: '#ff000033', color: '#ff6666' }}
                        >
                          Cancel
                        </button>
                      </div>
                      {verifyError && (
                        <p className="text-xs mt-2" style={{ color: '#ff6666' }}>{verifyError}</p>
                      )}
                    </div>
                  )}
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

export default ManageUsersModal;
