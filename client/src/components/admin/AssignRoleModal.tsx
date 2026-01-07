import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';

interface AssignRoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  uni_id: number;
  uni_name: string;
}

interface User {
  user_id: number;
  username: string;
  display_name: string;
  university_email: string;
}

interface Role {
  role_id: number;
  role_name: string;
  role_description: string | null;
  role_order: number;
  active_members: number;
}

const AssignRoleModal = ({ isOpen, onClose, onSuccess, uni_id, uni_name }: AssignRoleModalProps) => {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchUsers();
      fetchRoles();
    }
  }, [isOpen, uni_id]);

  const fetchUsers = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/users?uni_id=${uni_id}&verified=true`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch users');
      }

      const data = await response.json();
      setUsers(data.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchRoles = async () => {
    try {
      const response = await fetch(`/api/admin/universities/${uni_id}/roles`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch roles');
      }

      const data = await response.json();
      setRoles(data.roles);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load roles');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedUserId || !selectedRoleId) {
      setError('Please select both a user and a role');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch('/api/admin/committee-roles/assign', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          user_id: selectedUserId,
          role_id: selectedRoleId,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to assign role');
      }

      onSuccess();
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign role');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setSelectedUserId(null);
    setSelectedRoleId(null);
    setError(null);
    onClose();
  };

  if (!isOpen) return null;

  const selectedUser = users.find(u => u.user_id === selectedUserId);
  const selectedRole = roles.find(r => r.role_id === selectedRoleId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black bg-opacity-50" onClick={handleClose}></div>

      {/* Modal */}
      <div
        className="relative w-full max-w-2xl max-h-[90vh] overflow-hidden p-6 rounded-xl border shadow-2xl"
        style={{
          backgroundColor: homeTheme.background.primary,
          borderColor: `${homeTheme.accents.primary}33`,
        }}
      >
        {/* Header */}
        <div className="mb-6">
          <h2 className="text-2xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
            Assign Committee Role
          </h2>
          <p style={{ color: homeTheme.text.secondary }}>
            Assign a committee role to a user at {uni_name}
          </p>
        </div>

        {/* Error */}
        {error && (
          <div
            className="mb-4 p-3 rounded-lg border"
            style={{
              backgroundColor: 'rgba(239, 68, 68, 0.1)',
              borderColor: 'rgba(239, 68, 68, 0.3)',
              color: '#ef4444',
            }}
          >
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* User Selection */}
          <div>
            <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
              Select User *
            </label>
            {isLoading ? (
              <div className="text-center py-4">
                <div
                  className="inline-block animate-spin rounded-full h-6 w-6 border-b-2"
                  style={{ borderColor: homeTheme.accents.primary }}
                ></div>
              </div>
            ) : (
              <select
                value={selectedUserId || ''}
                onChange={(e) => setSelectedUserId(e.target.value ? parseInt(e.target.value) : null)}
                className="w-full px-4 py-3 rounded-lg border outline-none transition-colors"
                style={{
                  backgroundColor: homeTheme.background.secondary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
                required
                disabled={isSubmitting}
              >
                <option value="">-- Select a user --</option>
                {users.map((user) => (
                  <option key={user.user_id} value={user.user_id}>
                    {user.display_name} (@{user.username}) - {user.university_email}
                  </option>
                ))}
              </select>
            )}
            {users.length === 0 && !isLoading && (
              <p className="text-sm mt-2" style={{ color: homeTheme.text.muted }}>
                No verified users found for this university
              </p>
            )}
          </div>

          {/* Role Selection */}
          <div>
            <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
              Select Role *
            </label>
            <select
              value={selectedRoleId || ''}
              onChange={(e) => setSelectedRoleId(e.target.value ? parseInt(e.target.value) : null)}
              className="w-full px-4 py-3 rounded-lg border outline-none transition-colors"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
              required
              disabled={isSubmitting}
            >
              <option value="">-- Select a role --</option>
              {roles.map((role) => (
                <option key={role.role_id} value={role.role_id}>
                  {role.role_name} {role.active_members > 0 ? `(${role.active_members} active)` : ''}
                </option>
              ))}
            </select>
            {selectedRole?.role_description && (
              <p className="text-sm mt-2" style={{ color: homeTheme.text.muted }}>
                {selectedRole.role_description}
              </p>
            )}
            {roles.length === 0 && (
              <p className="text-sm mt-2" style={{ color: homeTheme.text.muted }}>
                No roles defined for this university. Create roles first.
              </p>
            )}
          </div>

          {/* Preview */}
          {selectedUser && selectedRole && (
            <div
              className="p-4 rounded-lg border"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}22`,
              }}
            >
              <p className="text-sm mb-2" style={{ color: homeTheme.text.muted }}>
                Assignment Preview:
              </p>
              <p style={{ color: homeTheme.text.primary }}>
                <span className="font-semibold">{selectedUser.display_name}</span> will be assigned as{' '}
                <span className="font-semibold" style={{ color: homeTheme.accents.primary }}>
                  {selectedRole.role_name}
                </span>
              </p>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="flex-1 px-4 py-3 rounded-lg border font-medium transition-colors"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !selectedUserId || !selectedRoleId}
              className="flex-1 px-4 py-3 rounded-lg font-medium transition-colors disabled:opacity-50"
              style={{
                backgroundColor: homeTheme.accents.primary,
                color: '#ffffff',
              }}
            >
              {isSubmitting ? 'Assigning...' : 'Assign Role'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AssignRoleModal;
