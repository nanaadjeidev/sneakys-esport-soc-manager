import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import { useAuth } from '../../contexts/AuthContext';
import AddMemberModal from './AddMemberModal';
import HandoverModal from './HandoverModal';
import * as committeeService from '../../services/committeeService';
import type { PendingInvite } from '../../services/committeeService';

interface Role {
  role_id: number;
  role_name: string;
}

interface Member {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  verified: boolean;
  university_email: string | null;
  role_id: number;
  role_name: string;
  role_description: string;
  role_order: number;
  assigned_at: string;
  days_in_role: number;
  is_president: boolean;
  custom_description?: string | null;
}

interface CommitteeMembersProps {
  uniId: number;
  isPresident: boolean;
}

const CommitteeMembers = ({ uniId, isPresident }: CommitteeMembersProps) => {
  const dialog = useDialog();
  const { user } = useAuth();
  const [copiedMember, setCopiedMember] = useState(false);
  const [copiedCommittee, setCopiedCommittee] = useState(false);
  const [copiedInviteId, setCopiedInviteId] = useState<number | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [editingInviteId, setEditingInviteId] = useState<number | null>(null);
  const [editingInviteRoleId, setEditingInviteRoleId] = useState<number | null>(null);
  const [savingInviteEdit, setSavingInviteEdit] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showHandoverModal, setShowHandoverModal] = useState(false);
  const [removingMember, setRemovingMember] = useState<{ userId: number; roleId: number } | null>(null);
  const [cancellingInvite, setCancellingInvite] = useState<number | null>(null);
  const [editingDescription, setEditingDescription] = useState<{ userId: number; roleId: number } | null>(null);
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [savingDescription, setSavingDescription] = useState(false);

  useEffect(() => {
    fetchMembers();
    if (isPresident) {
      fetchPendingInvites();
      committeeService.getRoles(uniId).then(d => setRoles((d.roles as unknown as Role[]) ?? [])).catch(() => {});
    }
  }, [uniId, isPresident]);

  const fetchMembers = async () => {
    try {
      const data = await committeeService.getMembers(uniId);
      setMembers(data.members as unknown as Member[]);
    } catch {
      // Error is non-critical - list stays empty
    } finally {
      setIsLoading(false);
    }
  };

  const fetchPendingInvites = async () => {
    try {
      const data = await committeeService.getPendingInvites(uniId);
      setPendingInvites(data.invites);
    } catch {
      // Non-critical
    }
  };

  const handleSaveInviteRole = async (inviteId: number) => {
    if (!editingInviteRoleId) return;
    setSavingInviteEdit(true);
    try {
      await committeeService.updatePendingInvite(uniId, inviteId, editingInviteRoleId);
      setPendingInvites(prev => prev.map(i =>
        i.id === inviteId
          ? { ...i, role_id: editingInviteRoleId, role_name: roles.find(r => r.role_id === editingInviteRoleId)?.role_name ?? i.role_name }
          : i
      ));
      setEditingInviteId(null);
      setEditingInviteRoleId(null);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update invite', variant: 'danger' });
    } finally {
      setSavingInviteEdit(false);
    }
  };

  const handleCancelInvite = async (inviteId: number) => {
    const ok = await dialog.confirm({ message: 'Cancel this pending invite?', variant: 'warning' });
    if (!ok) return;
    setCancellingInvite(inviteId);
    try {
      await committeeService.cancelPendingInvite(uniId, inviteId);
      setPendingInvites(prev => prev.filter(i => i.id !== inviteId));
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to cancel invite', variant: 'danger' });
    } finally {
      setCancellingInvite(null);
    }
  };

  const handleSaveDescription = async (userId: number, roleId: number) => {
    setSavingDescription(true);
    try {
      await committeeService.updateMemberDescription(uniId, userId, roleId, descriptionDraft.trim() || null);
      setMembers(prev => prev.map(m =>
        m.user_id === userId && m.role_id === roleId
          ? { ...m, custom_description: descriptionDraft.trim() || null }
          : m
      ));
      setEditingDescription(null);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to save phrase', variant: 'danger' });
    } finally {
      setSavingDescription(false);
    }
  };

  const handleRemoveMember = async (userId: number, roleId: number) => {
    const ok = await dialog.confirm({ message: 'Are you sure you want to remove this member from their role?', variant: 'warning' });
    if (!ok) return;

    setRemovingMember({ userId, roleId });

    try {
      await committeeService.removeMemberRole(uniId, userId, roleId);
      await fetchMembers();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to remove member', variant: 'danger' });
    } finally {
      setRemovingMember(null);
    }
  };

  if (isLoading) {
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
        <div className="flex gap-2 flex-wrap justify-end">
          {user?.uni_slug && (
            <>
              {/* Member invite link — for sharing with students */}
              <button
                data-walkthrough="members-copy-member-link"
                onClick={() => {
                  const url = `${window.location.origin}/login?uni=${user.uni_slug}`;
                  navigator.clipboard.writeText(url).then(() => {
                    setCopiedMember(true);
                    setTimeout(() => setCopiedMember(false), 2000);
                  });
                }}
                className="px-4 py-2 rounded-lg font-medium text-sm transition-all duration-200"
                style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}22, ${homeTheme.accents.secondary}22)`, color: homeTheme.text.primary, border: `1px solid ${homeTheme.accents.primary}33` }}
              >
                {copiedMember ? 'Copied!' : 'Copy member invite link'}
              </button>
              {/* Committee invite link — for onboarding committee */}
              <button
                onClick={() => {
                  const url = `${window.location.origin}/login?uni=${user.uni_slug}&type=committee&by=${user.user_id}`;
                  navigator.clipboard.writeText(url).then(() => {
                    setCopiedCommittee(true);
                    setTimeout(() => setCopiedCommittee(false), 2000);
                  });
                }}
                className="px-4 py-2 rounded-lg font-medium text-sm transition-all duration-200"
                style={{ border: `1px solid ${homeTheme.accents.primary}44`, color: homeTheme.accents.primary }}
              >
                {copiedCommittee ? 'Copied!' : 'Copy committee invite link'}
              </button>
            </>
          )}
          {isPresident && (
            <>
            <button
              onClick={() => setShowHandoverModal(true)}
              className="px-4 py-2 rounded-lg font-medium transition-all duration-300"
              style={{
                background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                color: '#fff',
              }}
            >
              Handover Presidency
            </button>
            <button
              data-walkthrough="members-add-btn"
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 rounded-lg font-medium text-white transition-all duration-300"
              style={{
                background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
              }}
            >
              + Add Member
            </button>
            </>
          )}
        </div>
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
              {roleData.members.map((member) => {
                const canEditDescription = member.user_id === user?.user_id;
                return (
                <div
                  key={`${member.user_id}-${member.role_id}`}
                  className="p-4 rounded-lg border transition-all duration-200 hover:shadow-md"
                  style={{
                    backgroundColor: homeTheme.background.primary,
                    borderColor: `${homeTheme.accents.primary}11`,
                  }}
                >
                  <div className="flex items-center gap-3">
                    {/* Avatar */}
                    {member.avatar_url ? (
                      <img
                        src={member.avatar_url}
                        alt={member.display_name}
                        className="w-10 h-10 rounded-full shrink-0"
                      />
                    ) : (
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
                        }}
                      >
                        {member.display_name.charAt(0).toUpperCase()}
                      </div>
                    )}

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold truncate" style={{ color: homeTheme.text.primary }}>
                          {member.display_name}
                        </h4>
                        {member.is_president && (
                          <span
                            className="text-xs px-2 py-0.5 rounded shrink-0"
                            style={{
                              backgroundColor: `${homeTheme.accents.secondary}22`,
                              color: homeTheme.accents.secondary,
                            }}
                          >
                            President
                          </span>
                        )}
                      </div>
                      <p className="text-sm truncate" style={{ color: homeTheme.text.secondary }}>
                        @{member.username}
                      </p>
                      <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                        {member.days_in_role} {member.days_in_role === 1 ? 'day' : 'days'} in role
                      </p>
                      {/* Personal phrase */}
                      {editingDescription?.userId === member.user_id && editingDescription?.roleId === member.role_id ? (
                        <div className="mt-2 flex gap-2 flex-wrap">
                          <input
                            type="text"
                            value={descriptionDraft}
                            onChange={e => setDescriptionDraft(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') handleSaveDescription(member.user_id, member.role_id);
                              if (e.key === 'Escape') setEditingDescription(null);
                            }}
                            maxLength={50}
                            placeholder='Your personal phrase or motto...'
                            className="flex-1 min-w-0 px-2 py-1 rounded-lg text-xs border"
                            style={{
                              backgroundColor: homeTheme.background.primary,
                              borderColor: `${homeTheme.accents.primary}33`,
                              color: homeTheme.text.primary,
                              fontSize: '14px',
                            }}
                            autoFocus
                          />
                          <button
                            onClick={() => handleSaveDescription(member.user_id, member.role_id)}
                            disabled={savingDescription}
                            className="px-2 py-1 rounded-lg text-xs font-medium text-white disabled:opacity-50"
                            style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
                          >
                            {savingDescription ? '...' : 'Save'}
                          </button>
                          <button
                            onClick={() => setEditingDescription(null)}
                            className="px-2 py-1 rounded-lg text-xs"
                            style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="mt-1.5 flex items-center gap-2">
                          {member.custom_description ? (
                            <p className="text-xs italic" style={{ color: homeTheme.text.muted }}>
                              "{member.custom_description}"
                            </p>
                          ) : (
                            canEditDescription && (
                              <p className="text-xs" style={{ color: `${homeTheme.text.muted}88` }}>
                                No phrase set
                              </p>
                            )
                          )}
                          {canEditDescription && (
                            <button
                              onClick={() => {
                                setEditingDescription({ userId: member.user_id, roleId: member.role_id });
                                setDescriptionDraft(member.custom_description ?? '');
                              }}
                              className="text-xs underline shrink-0"
                              style={{ color: `${homeTheme.accents.primary}88` }}
                            >
                              {member.custom_description ? 'Edit phrase' : 'Add phrase'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Actions - hidden on mobile, shown on larger screens */}
                    {isPresident && (
                      <button
                        onClick={() => handleRemoveMember(member.user_id, member.role_id)}
                        disabled={removingMember?.userId === member.user_id && removingMember?.roleId === member.role_id}
                        className="hidden sm:block px-3 py-1.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 shrink-0"
                        style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}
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

                  {/* Mobile remove button - full width below the member info */}
                  {isPresident && (
                    <button
                      onClick={() => handleRemoveMember(member.user_id, member.role_id)}
                      disabled={removingMember?.userId === member.user_id && removingMember?.roleId === member.role_id}
                      className="sm:hidden w-full mt-3 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
                      style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}
                    >
                      {removingMember?.userId === member.user_id && removingMember?.roleId === member.role_id ? 'Removing...' : 'Remove'}
                    </button>
                  )}
                </div>
              );
              })}
            </div>
          </div>
        ))}
      </div>

      {sortedRoles.length === 0 && (
        <div className="text-center py-12">
          <p style={{ color: homeTheme.text.muted }}>No committee members yet.</p>
        </div>
      )}

      {/* Pending Invites */}
      {isPresident && pendingInvites.length > 0 && (
        <div
          className="mt-6 rounded-xl border p-5"
          style={{
            backgroundColor: homeTheme.background.secondary,
            borderColor: `${homeTheme.accents.primary}22`,
          }}
        >
          <div className="flex items-center gap-2 mb-4">
            <h3 className="text-base font-bold" style={{ color: homeTheme.text.primary }}>
              Pending Invites
            </h3>
            <span
              className="text-xs px-2 py-0.5 rounded-full font-semibold"
              style={{ backgroundColor: `${homeTheme.accents.secondary}22`, color: homeTheme.accents.secondary }}
            >
              {pendingInvites.length}
            </span>
          </div>
          <p className="text-xs mb-4" style={{ color: homeTheme.text.muted }}>
            These members will be auto-assigned to their role when they sign in with Discord.
          </p>
          <div className="space-y-2">
            {pendingInvites.map((invite) => (
              <div
                key={invite.id}
                className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg border"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}11`,
                }}
              >
                {editingInviteId === invite.id ? (
                  /* ── Edit role inline ── */
                  <div className="flex-1 flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium shrink-0" style={{ color: homeTheme.text.primary }}>
                      @{invite.discord_username}
                    </span>
                    <select
                      value={editingInviteRoleId ?? invite.role_id}
                      onChange={e => setEditingInviteRoleId(Number(e.target.value))}
                      className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border text-sm outline-none"
                      style={{
                        backgroundColor: homeTheme.background.secondary,
                        borderColor: `${homeTheme.accents.primary}44`,
                        color: homeTheme.text.primary,
                        fontSize: '14px',
                      }}
                    >
                      {roles.map(r => (
                        <option key={r.role_id} value={r.role_id}>{r.role_name}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => handleSaveInviteRole(invite.id)}
                      disabled={savingInviteEdit}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-white disabled:opacity-50"
                      style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
                    >
                      {savingInviteEdit ? '...' : 'Save'}
                    </button>
                    <button
                      onClick={() => { setEditingInviteId(null); setEditingInviteRoleId(null); }}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium"
                      style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                        style={{ background: `${homeTheme.accents.primary}22` }}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill={homeTheme.accents.primary}>
                          <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z" />
                        </svg>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate" style={{ color: homeTheme.text.primary }}>
                          @{invite.discord_username}
                        </p>
                        <p className="text-xs truncate" style={{ color: homeTheme.text.muted }}>
                          {invite.role_name}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {user?.uni_slug && (
                        <button
                          onClick={() => {
                            const url = `${window.location.origin}/login?uni=${user.uni_slug}&type=committee&by=${user.user_id}`;
                            navigator.clipboard.writeText(url).then(() => {
                              setCopiedInviteId(invite.id);
                              setTimeout(() => setCopiedInviteId(null), 2000);
                            });
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                          style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.accents.primary }}
                          title="Copy login link to share"
                        >
                          {copiedInviteId === invite.id ? 'Copied!' : 'Copy link'}
                        </button>
                      )}
                      <button
                        onClick={() => { setEditingInviteId(invite.id); setEditingInviteRoleId(invite.role_id); }}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                        style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.text.secondary }}
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleCancelInvite(invite.id)}
                        disabled={cancellingInvite === invite.id}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
                        style={{ backgroundColor: 'rgba(239,68,68,0.1)', color: '#ef4444' }}
                      >
                        {cancellingInvite === invite.id ? '...' : 'Delete'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Member Modal */}
      {showAddModal && (
        <AddMemberModal
          uniId={uniId}
          inviteLink={user?.uni_slug ? `${window.location.origin}/login?uni=${user.uni_slug}&type=committee&by=${user.user_id}` : undefined}
          onClose={() => setShowAddModal(false)}
          onSuccess={() => {
            setShowAddModal(false);
            fetchMembers();
            if (isPresident) fetchPendingInvites();
          }}
        />
      )}

      {/* Handover Modal */}
      {showHandoverModal && user && (
        <HandoverModal
          uniId={uniId}
          currentUserId={user.user_id}
          onClose={() => setShowHandoverModal(false)}
        />
      )}
    </div>
  );
};

export default CommitteeMembers;
