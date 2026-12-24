import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import * as committeeService from '../../services/committeeService';

interface Member {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role_id: number;
  role_name: string;
  is_president: boolean;
}

interface HandoverModalProps {
  uniId: number;
  currentUserId: number;
  onClose: () => void;
}

const HandoverModal = ({ uniId, currentUserId, onClose }: HandoverModalProps) => {
  const [members, setMembers] = useState<Member[]>([]);
  const [selectedUser, setSelectedUser] = useState<Member | null>(null);
  const [confirmUsername, setConfirmUsername] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchMembers();
  }, [uniId]);

  const fetchMembers = async () => {
    try {
      const data = await committeeService.getMembers(uniId);
      // Filter out current user and deduplicate by user_id
      const seen = new Set<number>();
      const filtered: Member[] = [];
      for (const m of data.members as unknown as Member[]) {
        if (m.user_id !== currentUserId && !seen.has(m.user_id)) {
          seen.add(m.user_id);
          filtered.push(m);
        }
      }
      setMembers(filtered);
    } catch {
      setError('Failed to load members');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setError(null);
    setSubmitting(true);

    try {
      await committeeService.performHandover(uniId, {
        target_user_id: selectedUser.user_id,
        confirm_username: confirmUsername,
      });
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to hand over presidency');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredMembers = members.filter(
    (m) =>
      m.display_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const usernameMatches =
    selectedUser && confirmUsername.toLowerCase() === selectedUser.username.toLowerCase();

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div
        className="rounded-xl p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto"
        style={{
          backgroundColor: homeTheme.background.secondary,
          border: '1px solid rgba(245, 158, 11, 0.3)',
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
              Handover Presidency
            </h2>
            <p className="text-sm mt-1" style={{ color: '#f59e0b' }}>
              This action is irreversible. You will lose all president privileges.
            </p>
          </div>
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

        {isLoading ? (
          <div className="text-center py-12">
            <div
              className="inline-block animate-spin rounded-full h-8 w-8 border-b-2"
              style={{ borderColor: '#f59e0b' }}
            ></div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Step 1: Select Member */}
            {!selectedUser ? (
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
                  Select New President
                </label>
                <input
                  type="text"
                  placeholder="Search by name or username..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full px-4 py-2 rounded-lg border outline-none mb-3"
                  style={{
                    backgroundColor: homeTheme.background.primary,
                    borderColor: 'rgba(245, 158, 11, 0.3)',
                    color: homeTheme.text.primary,
                  }}
                />
                <div
                  className="max-h-60 overflow-y-auto rounded-lg border"
                  style={{
                    backgroundColor: homeTheme.background.primary,
                    borderColor: 'rgba(245, 158, 11, 0.2)',
                  }}
                >
                  {filteredMembers.length === 0 ? (
                    <div className="p-4 text-center" style={{ color: homeTheme.text.muted }}>
                      No eligible members found
                    </div>
                  ) : (
                    filteredMembers.map((member) => (
                      <button
                        key={member.user_id}
                        type="button"
                        onClick={() => setSelectedUser(member)}
                        className="w-full flex items-center gap-3 p-3 transition-colors border-b last:border-b-0"
                        style={{ borderColor: 'rgba(245, 158, 11, 0.1)' }}
                        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(245, 158, 11, 0.1)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                      >
                        {member.avatar_url ? (
                          <img src={member.avatar_url} alt={member.display_name} className="w-10 h-10 rounded-full" />
                        ) : (
                          <div
                            className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold"
                            style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}
                          >
                            {member.display_name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="text-left">
                          <p className="font-medium" style={{ color: homeTheme.text.primary }}>
                            {member.display_name}
                          </p>
                          <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                            @{member.username}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <>
                {/* Selected user display */}
                <div
                  className="flex items-center gap-3 p-4 rounded-lg border"
                  style={{
                    backgroundColor: 'rgba(245, 158, 11, 0.08)',
                    borderColor: 'rgba(245, 158, 11, 0.3)',
                  }}
                >
                  {selectedUser.avatar_url ? (
                    <img src={selectedUser.avatar_url} alt={selectedUser.display_name} className="w-10 h-10 rounded-full" />
                  ) : (
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold"
                      style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}
                    >
                      {selectedUser.display_name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1">
                    <p className="font-medium" style={{ color: homeTheme.text.primary }}>
                      {selectedUser.display_name}
                    </p>
                    <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                      @{selectedUser.username}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setSelectedUser(null); setConfirmUsername(''); }}
                    className="text-sm px-3 py-1 rounded-lg transition-colors"
                    style={{ color: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.1)' }}
                  >
                    Change
                  </button>
                </div>

                {/* Step 2: Username confirmation */}
                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
                    Type <strong style={{ color: '#f59e0b' }}>{selectedUser.username}</strong> to confirm
                  </label>
                  <input
                    type="text"
                    value={confirmUsername}
                    onChange={(e) => setConfirmUsername(e.target.value)}
                    placeholder={selectedUser.username}
                    className="w-full px-4 py-2 rounded-lg border outline-none"
                    style={{
                      backgroundColor: homeTheme.background.primary,
                      borderColor: usernameMatches ? '#22c55e' : 'rgba(245, 158, 11, 0.3)',
                      color: homeTheme.text.primary,
                    }}
                    autoFocus
                  />
                </div>
              </>
            )}

            {/* Error Message */}
            {error && (
              <div className="border border-red-500 bg-red-500/10 rounded p-3 flex gap-2 text-red-400 text-sm">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
                <span>{error}</span>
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
                disabled={!selectedUser || !usernameMatches || submitting}
                className="flex-1 px-4 py-3 rounded-lg font-medium text-white transition-all duration-300 disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}
              >
                {submitting ? 'Handing Over...' : 'Confirm Handover'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default HandoverModal;
