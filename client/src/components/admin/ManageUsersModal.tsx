import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';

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
  verified: boolean;
  is_alumni: boolean;
  is_platform_admin: boolean;
  created_at: string;
}

const ManageUsersModal = ({ isOpen, onClose }: ManageUsersModalProps) => {
  const dialog = useDialog();
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    if (isOpen) {
      fetchUsers();
    }
  }, [isOpen, searchTerm, page]);

  const fetchUsers = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        search: searchTerm,
        page: page.toString(),
        limit: '20'
      });

      const response = await fetch(`/api/admin/users?${params}`, {
        credentials: 'include'
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch users');
      }

      setUsers(data.users);
      setTotalPages(data.pagination.pages);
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
      const response = await fetch(`/api/admin/users/${userId}/promote-admin`, {
        method: 'POST',
        credentials: 'include'
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to promote user');
      }

      fetchUsers();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to promote user', variant: 'danger' });
    }
  };

  const handleDemoteAdmin = async (userId: number) => {
    const ok = await dialog.confirm({ message: 'Are you sure you want to remove admin status from this user?', variant: 'warning' });
    if (!ok) return;

    try {
      const response = await fetch(`/api/admin/users/${userId}/demote-admin`, {
        method: 'POST',
        credentials: 'include'
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to demote user');
      }

      fetchUsers();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to demote user', variant: 'danger' });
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
                        {user.verified && (
                          <span className="text-xs">✓</span>
                        )}
                      </div>
                      <p className="text-sm mb-1" style={{ color: homeTheme.text.secondary }}>
                        @{user.username}
                      </p>
                      <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                        {user.university_email} • {user.university_name}
                      </p>
                    </div>
                    <div className="flex gap-2">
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
