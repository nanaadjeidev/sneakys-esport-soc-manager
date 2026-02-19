import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import AddMemberModal from './AddMemberModal';

interface Member {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role_id: number;
  role_name: string;
  role_description: string;
  role_order: number;
  assigned_at: string;
  days_in_role: number;
  is_president: boolean;
}

interface CommitteeMembersProps {
  uniId: number;
  isPresident: boolean;
}

const CommitteeMembers = ({ uniId, isPresident }: CommitteeMembersProps) => {
  const dialog = useDialog();
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [removingMember, setRemovingMember] = useState<{ userId: number; roleId: number } | null>(null);

  useEffect(() => {
    fetchMembers();
  }, [uniId]);

  const fetchMembers = async () => {
    try {
      const response = await fetch(`/api/committee/${uniId}/members`, {
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        setMembers(data.members);
      }
    } catch (error) {
      console.error('Error fetching members:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveMember = async (userId: number, roleId: number) => {
    const ok = await dialog.confirm({ message: 'Are you sure you want to remove this member from their role?', variant: 'warning' });
    if (!ok) return;

    setRemovingMember({ userId, roleId });

    try {
      const response = await fetch(`/api/committee/${uniId}/members/${userId}/${roleId}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (response.ok) {
        await fetchMembers();
      } else {
        const data = await response.json();
        await dialog.alert({ message: data.error || 'Failed to remove member', variant: 'danger' });
      }
    } catch (error) {
      console.error('Error removing member:', error);
      await dialog.alert({ message: 'Failed to remove member', variant: 'danger' });
    } finally {
      setRemovingMember(null);
    }
  };

  if (loading) {
    return (
      <div className="text-center py-12">
        <div
          className="inline-block animate-spin rounded-full h-8 w-8 border-b-2"
          style={{ borderColor: homeTheme.accents.primary }}
        ></div>
      </div>
    );
  }

  // Group members by role
  const groupedMembers = members.reduce((acc, member) => {
    if (!acc[member.role_name]) {
      acc[member.role_name] = {
        role_id: member.role_id,
        role_description: member.role_description,
        role_order: member.role_order,
        members: [],
      };
    }
    acc[member.role_name].members.push(member);
    return acc;
  }, {} as Record<string, { role_id: number; role_description: string; role_order: number; members: Member[] }>);

  const sortedRoles = Object.entries(groupedMembers).sort(([, a], [, b]) => a.role_order - b.role_order);

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
            Committee Members
          </h2>
          <p className="text-sm mt-1" style={{ color: homeTheme.text.secondary }}>
            {members.length} active {members.length === 1 ? 'member' : 'members'}
          </p>
        </div>
        {isPresident && (
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 rounded-lg font-medium text-white transition-all duration-300"
            style={{
              background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
            }}
          >
            + Add Member
          </button>
        )}
      </div>

      {/* Members by Role */}
      <div className="space-y-6">
        {sortedRoles.map(([roleName, roleData]) => (
          <div
            key={roleName}
            className="rounded-xl border p-6"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}22`,
            }}
          >
            {/* Role Header */}
            <div className="mb-4">
              <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
                {roleName}
              </h3>
              {roleData.role_description && (
                <p className="text-sm mt-1" style={{ color: homeTheme.text.muted }}>
                  {roleData.role_description}
                </p>
              )}
            </div>

            {/* Members List */}
            <div className="space-y-3">
              {roleData.members.map((member) => (
                <div
                  key={`${member.user_id}-${member.role_id}`}
                  className="flex items-center justify-between p-4 rounded-lg border transition-all duration-200 hover:shadow-md"
                  style={{
                    backgroundColor: homeTheme.background.primary,
                    borderColor: `${homeTheme.accents.primary}11`,
                  }}
                >
                  <div className="flex items-center gap-4">
                    {/* Avatar */}
                    {member.avatar_url ? (
                      <img
                        src={member.avatar_url}
                        alt={member.display_name}
                        className="w-12 h-12 rounded-full"
                      />
                    ) : (
                      <div
                        className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold"
                        style={{
                          background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
                        }}
                      >
                        {member.display_name.charAt(0).toUpperCase()}
                      </div>
                    )}

                    {/* Info */}
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold" style={{ color: homeTheme.text.primary }}>
                          {member.display_name}
                        </h4>
                        {member.is_president && (
                          <span
                            className="text-xs px-2 py-1 rounded"
                            style={{
                              backgroundColor: `${homeTheme.accents.secondary}22`,
                              color: homeTheme.accents.secondary,
                            }}
                          >
                            President
                          </span>
                        )}
                      </div>
                      <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                        @{member.username}
                      </p>
                      <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
                        {member.days_in_role} {member.days_in_role === 1 ? 'day' : 'days'} in role
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  {isPresident && (
                    <button
                      onClick={() => handleRemoveMember(member.user_id, member.role_id)}
                      disabled={removingMember?.userId === member.user_id && removingMember?.roleId === member.role_id}
                      className="px-3 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
                      style={{
                        backgroundColor: 'rgba(239, 68, 68, 0.1)',
                        color: '#ef4444',
                      }}
                      onMouseEnter={(e) => {
                        if (!(removingMember?.userId === member.user_id && removingMember?.roleId === member.role_id)) {
                          e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.2)';
                        }
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.1)';
                      }}
                    >
                      {removingMember?.userId === member.user_id && removingMember?.roleId === member.role_id ? 'Removing...' : 'Remove'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {sortedRoles.length === 0 && (
        <div className="text-center py-12">
          <p style={{ color: homeTheme.text.muted }}>No committee members yet.</p>
        </div>
      )}

      {/* Add Member Modal */}
      {showAddModal && (
        <AddMemberModal
          uniId={uniId}
          onClose={() => setShowAddModal(false)}
          onSuccess={() => {
            setShowAddModal(false);
            fetchMembers();
          }}
        />
      )}
    </div>
  );
};

export default CommitteeMembers;
