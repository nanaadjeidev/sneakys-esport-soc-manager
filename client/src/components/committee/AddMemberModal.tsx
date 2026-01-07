import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';

interface Role {
  role_id: number;
  role_name: string;
  role_description: string;
  member_count: number;
}

interface User {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

interface AddMemberModalProps {
  uniId: number;
  onClose: () => void;
  onSuccess: () => void;
}

const AddMemberModal = ({ uniId, onClose, onSuccess }: AddMemberModalProps) => {
  const [roles, setRoles] = useState<Role[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUser, setSelectedUser] = useState<number | null>(null);
  const [selectedRole, setSelectedRole] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchData();
  }, [uniId]);

  const fetchData = async () => {
    try {
      const [rolesRes, usersRes] = await Promise.all([
        fetch(`/api/committee/${uniId}/roles`, { credentials: 'include' }),
        fetch(`/api/admin/university-users/${uniId}`, { credentials: 'include' }),
      ]);

      if (rolesRes.ok) {
        const rolesData = await rolesRes.json();
        setRoles(rolesData.roles);
      }

      if (usersRes.ok) {
        const usersData = await usersRes.json();
        setUsers(usersData.users);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
      setError('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedUser || !selectedRole) {
      setError('Please select both a user and a role');
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(`/api/committee/${uniId}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          user_id: selectedUser,
          role_id: selectedRole,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        onSuccess();
      } else {
        setError(data.error || 'Failed to add member');
      }
    } catch (error) {
      console.error('Error adding member:', error);
      setError('Failed to add member');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredUsers = users.filter((user) =>
    user.display_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    user.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div
        className="rounded-xl p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto"
        style={{
          backgroundColor: homeTheme.background.secondary,
          border: `1px solid ${homeTheme.accents.primary}22`,
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
            Add Committee Member
          </h2>
          <button
            onClick={onClose}
            className="text-2xl font-bold transition-colors"
            style={{ color: homeTheme.text.muted }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = homeTheme.text.primary;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = homeTheme.text.muted;
            }}
          >
            ×
          </button>
        </div>

        {loading ? (
          <div className="text-center py-12">
            <div
              className="inline-block animate-spin rounded-full h-8 w-8 border-b-2"
              style={{ borderColor: homeTheme.accents.primary }}
            ></div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Select User */}
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
                Select User
              </label>
              <input
                type="text"
                placeholder="Search by name or username..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-4 py-2 rounded-lg border outline-none mb-3"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
              />
              <div
                className="max-h-60 overflow-y-auto rounded-lg border"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}22`,
                }}
              >
                {filteredUsers.length === 0 ? (
                  <div className="p-4 text-center" style={{ color: homeTheme.text.muted }}>
                    No users found
                  </div>
                ) : (
                  filteredUsers.map((user) => (
                    <button
                      key={user.user_id}
                      type="button"
                      onClick={() => setSelectedUser(user.user_id)}
                      className="w-full flex items-center gap-3 p-3 transition-colors border-b last:border-b-0"
                      style={{
                        backgroundColor: selectedUser === user.user_id ? `${homeTheme.accents.primary}22` : 'transparent',
                        borderColor: `${homeTheme.accents.primary}11`,
                      }}
                    >
                      {user.avatar_url ? (
                        <img src={user.avatar_url} alt={user.display_name} className="w-10 h-10 rounded-full" />
                      ) : (
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold"
                          style={{
                            background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
                          }}
                        >
                          {user.display_name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="text-left">
                        <p className="font-medium" style={{ color: homeTheme.text.primary }}>
                          {user.display_name}
                        </p>
                        <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                          @{user.username}
                        </p>
                      </div>
                      {selectedUser === user.user_id && (
                        <svg className="w-5 h-5 ml-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.accents.primary }}>
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Select Role */}
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
                Select Role
              </label>
              <div className="space-y-2">
                {roles.map((role) => (
                  <button
                    key={role.role_id}
                    type="button"
                    onClick={() => setSelectedRole(role.role_id)}
                    className="w-full text-left p-4 rounded-lg border transition-all duration-200"
                    style={{
                      backgroundColor: selectedRole === role.role_id ? `${homeTheme.accents.primary}22` : homeTheme.background.primary,
                      borderColor: selectedRole === role.role_id ? homeTheme.accents.primary : `${homeTheme.accents.primary}22`,
                    }}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <h4 className="font-bold" style={{ color: homeTheme.text.primary }}>
                        {role.role_name}
                      </h4>
                      <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                        {role.member_count} {role.member_count === 1 ? 'member' : 'members'}
                      </span>
                    </div>
                    {role.role_description && (
                      <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                        {role.role_description}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div className="p-3 rounded-lg" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
                <p className="text-sm">{error}</p>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-3 rounded-lg font-medium transition-colors"
                style={{
                  backgroundColor: `${homeTheme.accents.primary}11`,
                  color: homeTheme.text.secondary,
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!selectedUser || !selectedRole || submitting}
                className="flex-1 px-4 py-3 rounded-lg font-medium text-white transition-all duration-300 disabled:opacity-50"
                style={{
                  background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
                }}
              >
                {submitting ? 'Adding...' : 'Add Member'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default AddMemberModal;
