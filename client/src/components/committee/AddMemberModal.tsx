import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import * as committeeService from '../../services/committeeService';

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
  inviteLink?: string;
  onClose: () => void;
  onSuccess: () => void;
}

type ActiveTab = 'existing' | 'pending';

const AddMemberModal = ({ uniId, inviteLink, onClose, onSuccess }: AddMemberModalProps) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('existing');
  const [roles, setRoles] = useState<Role[]>([]);
  const [users, setUsers] = useState<User[]>([]);

  // Existing user tab state
  const [selectedUser, setSelectedUser] = useState<number | null>(null);
  const [selectedRole, setSelectedRole] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Pre-invite tab state
  const [discordUsername, setDiscordUsername] = useState('');
  const [pendingRole, setPendingRole] = useState<number | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingSuccessName, setPendingSuccessName] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    fetchData();
  }, [uniId]);

  const fetchData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [rolesData, usersData] = await Promise.all([
        committeeService.getRoles(uniId),
        committeeService.getAllMembers(uniId),
      ]);
      setRoles(rolesData.roles as unknown as Role[]);
      setUsers(usersData.members as unknown as User[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedUser || !selectedRole) {
      setError('Please select both a user and a role');
      return;
    }
    setSubmitting(true);
    try {
      await committeeService.assignMemberRole(uniId, selectedUser, selectedRole);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add member');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitPending = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = discordUsername.trim();
    if (!trimmed) {
      setError('Please enter a Discord username');
      return;
    }
    if (!pendingRole) {
      setError('Please select a role');
      return;
    }
    setSubmitting(true);
    try {
      await committeeService.addPendingInvite(uniId, trimmed, pendingRole);
      setPendingSuccessName(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send invite');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredUsers = users.filter(
    (user) =>
      user.display_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const tabStyle = (tab: ActiveTab): React.CSSProperties => ({
    padding: '8px 18px',
    borderRadius: 8,
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    border: 'none',
    transition: 'all 0.15s',
    background: activeTab === tab ? `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` : `${homeTheme.accents.primary}11`,
    color: activeTab === tab ? 'white' : homeTheme.text.secondary,
  });

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div
        data-walkthrough="members-modal"
        className="rounded-xl p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto"
        style={{
          backgroundColor: homeTheme.background.secondary,
          border: `1px solid ${homeTheme.accents.primary}22`,
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
            Add Committee Member
          </h2>
          <button
            onClick={onClose}
            className="text-2xl font-bold transition-colors"
            style={{ color: homeTheme.text.muted }}
            onMouseEnter={(e) => { e.currentTarget.style.color = homeTheme.text.primary; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = homeTheme.text.muted; }}
          >
            ×
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6">
          <button style={tabStyle('existing')} onClick={() => { setActiveTab('existing'); setError(null); setPendingSuccessName(null); }}>
            Existing User
          </button>
          <button style={tabStyle('pending')} onClick={() => { setActiveTab('pending'); setError(null); setPendingSuccessName(null); }}>
            Pre-invite by Discord
          </button>
        </div>

        {isLoading ? (
          <div className="text-center py-12">
            <div
              className="inline-block animate-spin rounded-full h-8 w-8 border-b-2"
              style={{ borderColor: homeTheme.accents.primary }}
            />
          </div>
        ) : activeTab === 'existing' ? (
          <form onSubmit={handleSubmitExisting} className="space-y-6">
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
                  fontSize: '16px',
                }}
              />
              <div
                className="max-h-60 overflow-y-auto rounded-lg border"
                style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}22` }}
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
                          style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
                        >
                          {user.display_name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="text-left">
                        <p className="font-medium" style={{ color: homeTheme.text.primary }}>{user.display_name}</p>
                        <p className="text-sm" style={{ color: homeTheme.text.secondary }}>@{user.username}</p>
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
            <RoleSelector roles={roles} selected={selectedRole} onSelect={setSelectedRole} />

            {error && <ErrorBanner message={error} />}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-3 rounded-lg font-medium transition-colors"
                style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!selectedUser || !selectedRole || submitting}
                className="flex-1 px-4 py-3 rounded-lg font-medium text-white transition-all duration-300 disabled:opacity-50"
                style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
              >
                {submitting ? 'Adding...' : 'Add Member'}
              </button>
            </div>
          </form>
        ) : pendingSuccessName ? (
          <div className="space-y-5">
            {/* Success banner */}
            <div
              className="rounded-lg px-4 py-3 flex items-center gap-3"
              style={{ backgroundColor: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)' }}
            >
              <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#22c55e' }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              <p className="text-sm font-medium" style={{ color: '#22c55e' }}>
                Invite created for @{pendingSuccessName}
              </p>
            </div>

            {inviteLink && (
              <div>
                <p className="text-sm mb-2" style={{ color: homeTheme.text.secondary }}>
                  Share this login link with them so they can sign in and get their role automatically:
                </p>
                <div
                  className="flex items-center gap-2 rounded-lg border px-3 py-2"
                  style={{ backgroundColor: homeTheme.background.primary, borderColor: `${homeTheme.accents.primary}33` }}
                >
                  <p
                    className="flex-1 text-xs truncate font-mono"
                    style={{ color: homeTheme.text.muted }}
                  >
                    {inviteLink}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(inviteLink).then(() => {
                        setLinkCopied(true);
                        setTimeout(() => setLinkCopied(false), 2000);
                      });
                    }}
                    className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
                    style={{
                      background: linkCopied ? 'rgba(34,197,94,0.15)' : `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
                      color: linkCopied ? '#22c55e' : 'white',
                    }}
                  >
                    {linkCopied ? 'Copied!' : 'Copy'}
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onSuccess}
              className="w-full px-4 py-3 rounded-lg font-medium text-white transition-all duration-300"
              style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitPending} className="space-y-6">
            <div
              className="rounded-lg px-4 py-3 text-sm"
              style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary, lineHeight: 1.6 }}
            >
              Enter the person's Discord username (not their display name). They'll receive a message from the bot
              and get automatically assigned to their role when they sign in.
            </div>

            {/* Discord username input */}
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
                Discord username
              </label>
              <input
                type="text"
                placeholder="e.g. johndoe (username, not display name)"
                value={discordUsername}
                onChange={(e) => setDiscordUsername(e.target.value)}
                className="w-full px-4 py-2.5 rounded-lg border outline-none"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                  fontSize: '16px',
                }}
                autoFocus
              />
              <p className="text-xs mt-1.5" style={{ color: homeTheme.text.muted }}>
                This is the lowercase handle shown under their profile picture in Discord.
              </p>
            </div>

            {/* Select Role */}
            <RoleSelector roles={roles} selected={pendingRole} onSelect={setPendingRole} />

            {error && <ErrorBanner message={error} />}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-3 rounded-lg font-medium transition-colors"
                style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!discordUsername.trim() || !pendingRole || submitting}
                className="flex-1 px-4 py-3 rounded-lg font-medium text-white transition-all duration-300 disabled:opacity-50"
                style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
              >
                {submitting ? 'Sending...' : 'Send Invite'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

// ─── Shared sub-components ────────────────────────────────────────────────────

function RoleSelector({
  roles,
  selected,
  onSelect,
}: {
  roles: Role[];
  selected: number | null;
  onSelect: (id: number) => void;
}) {
  return (
    <div>
      <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
        Select Role
      </label>
      <div className="space-y-2">
        {roles.map((role) => (
          <button
            key={role.role_id}
            type="button"
            onClick={() => onSelect(role.role_id)}
            className="w-full text-left p-4 rounded-lg border transition-all duration-200"
            style={{
              backgroundColor: selected === role.role_id ? `${homeTheme.accents.primary}22` : homeTheme.background.primary,
              borderColor: selected === role.role_id ? homeTheme.accents.primary : `${homeTheme.accents.primary}22`,
            }}
          >
            <div className="flex items-center justify-between mb-1">
              <h4 className="font-bold" style={{ color: homeTheme.text.primary }}>{role.role_name}</h4>
              <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                {role.member_count} {role.member_count === 1 ? 'member' : 'members'}
              </span>
            </div>
            {role.role_description && (
              <p className="text-sm" style={{ color: homeTheme.text.secondary }}>{role.role_description}</p>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="border border-red-500 bg-red-500/10 rounded p-3 flex gap-2 text-red-400 text-sm">
      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
      </svg>
      <span>{message}</span>
    </div>
  );
}

export default AddMemberModal;
