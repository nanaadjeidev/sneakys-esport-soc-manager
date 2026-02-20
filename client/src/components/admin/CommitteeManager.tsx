import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import Modal from './shared/Modal';
import ConfirmDialog from './shared/ConfirmDialog';

interface University {
  uni_id: number;
  uni_name: string;
}

interface CommitteeMember {
  role_id: number;
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  committee_role: string;
  committee_name: string;
  start_date: string;
  days_in_role: number;
}

interface RoleHistory {
  role_id: number;
  user_id: number;
  username: string;
  display_name: string;
  committee_role: string;
  committee_name: string;
  start_date: string;
  end_date: string | null;
  ended_by_username: string | null;
  days_served: number;
}

const CommitteeManager = () => {
  const dialog = useDialog();
  const [universities, setUniversities] = useState<University[]>([]);
  const [selectedUniversity, setSelectedUniversity] = useState<number | null>(null);
  const [committeeMembers, setCommitteeMembers] = useState<CommitteeMember[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modal states
  const [showEndDialog, setShowEndDialog] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [selectedRole, setSelectedRole] = useState<CommitteeMember | null>(null);
  const [roleHistory, setRoleHistory] = useState<RoleHistory[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetchUniversities();
  }, []);

  useEffect(() => {
    if (selectedUniversity) {
      fetchCommitteeMembers(selectedUniversity);
    } else {
      setCommitteeMembers([]);
    }
  }, [selectedUniversity]);

  const fetchUniversities = async () => {
    try {
      const response = await fetch('/api/admin/universities', {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch universities');
      }

      const data = await response.json();
      // Filter out any universities with missing names
      const validUniversities = data.universities.filter((uni: University) => uni.uni_name && uni.uni_name.trim());
      setUniversities(validUniversities);

      // Auto-select first university if available
      if (validUniversities.length > 0 && !selectedUniversity) {
        setSelectedUniversity(validUniversities[0].uni_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load universities');
    }
  };

  const fetchCommitteeMembers = async (uniId: number) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/universities/${uniId}/committee`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch committee members');
      }

      const data = await response.json();
      setCommitteeMembers(data.committee);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load committee members');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchRoleHistory = async (roleId: number) => {
    setIsLoadingHistory(true);
    try {
      const response = await fetch(`/api/admin/committee-roles/${roleId}/history`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch role history');
      }

      const data = await response.json();
      setRoleHistory(data.history);
      setShowHistoryModal(true);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to load role history', variant: 'danger' });
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleEndRole = async () => {
    if (!selectedRole || !selectedUniversity) return;

    setIsSubmitting(true);
    try {
      const response = await fetch(`/api/admin/committee-roles/end`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ user_id: selectedRole.user_id, role_id: selectedRole.role_id }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to end role');
      }

      await fetchCommitteeMembers(selectedUniversity);
      setShowEndDialog(false);
      setSelectedRole(null);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to end role', variant: 'danger' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEndDialog = (role: CommitteeMember) => {
    setSelectedRole(role);
    setShowEndDialog(true);
  };

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
          Committee Management
        </h1>
        <p style={{ color: homeTheme.text.secondary }}>
          End committee terms and manage roles
        </p>
      </div>

      {/* University Selector */}
      <div className="mb-6">
        <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
          Select University
        </label>
        <select
          value={selectedUniversity || ''}
          onChange={(e) => setSelectedUniversity(e.target.value ? parseInt(e.target.value) : null)}
          className="w-full max-w-md px-4 py-3 rounded-lg border outline-none transition-colors"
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
        >
          <option value="">-- Select a university --</option>
          {universities.map((uni) => (
            <option key={uni.uni_id} value={uni.uni_id}>
              {uni.uni_name}
            </option>
          ))}
        </select>
      </div>

      {/* Content */}
      {!selectedUniversity ? (
        <div className="text-center py-12">
          <svg
            className="w-16 h-16 mx-auto mb-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            style={{ color: homeTheme.text.muted }}
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
          <p style={{ color: homeTheme.text.secondary }}>
            Select a university to view committee members
          </p>
        </div>
      ) : isLoading ? (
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
      ) : committeeMembers.length === 0 ? (
        <div className="text-center py-12">
          <p style={{ color: homeTheme.text.secondary }}>
            No active committee members for this university
          </p>
        </div>
      ) : (
        <div>
          <p className="text-sm mb-4" style={{ color: homeTheme.text.muted }}>
            {committeeMembers.length} active committee member{committeeMembers.length !== 1 ? 's' : ''}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {committeeMembers.map((member) => (
              <CommitteeMemberCard
                key={member.role_id}
                member={member}
                onEndRole={openEndDialog}
                onViewHistory={() => fetchRoleHistory(member.role_id)}
              />
            ))}
          </div>
        </div>
      )}

      {/* End Role Confirmation */}
      <ConfirmDialog
        isOpen={showEndDialog}
        onClose={() => {
          setShowEndDialog(false);
          setSelectedRole(null);
        }}
        onConfirm={handleEndRole}
        title="End Committee Term"
        message={`Are you sure you want to end ${selectedRole?.display_name}'s term as ${selectedRole?.committee_role}? This action cannot be undone.`}
        confirmText="End Term"
        cancelText="Cancel"
        isDangerous={true}
      />

      {/* Role History Modal */}
      <Modal
        isOpen={showHistoryModal}
        onClose={() => {
          setShowHistoryModal(false);
          setRoleHistory([]);
        }}
        title="Role History"
        maxWidth="max-w-3xl"
      >
        {isLoadingHistory ? (
          <div className="text-center py-8">
            <div
              className="inline-block animate-spin rounded-full h-8 w-8 border-b-2"
              style={{ borderColor: homeTheme.accents.primary }}
            ></div>
          </div>
        ) : roleHistory.length === 0 ? (
          <p style={{ color: homeTheme.text.secondary }}>No history available</p>
        ) : (
          <div className="space-y-4">
            {roleHistory.map((role) => (
              <div
                key={role.role_id}
                className="p-4 rounded-lg border"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}22`,
                }}
              >
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h4 className="font-bold" style={{ color: homeTheme.text.primary }}>
                      {role.display_name}
                    </h4>
                    <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                      @{role.username}
                    </p>
                  </div>
                  <span
                    className={`text-xs px-2 py-1 rounded ${role.end_date ? '' : 'bg-opacity-20'}`}
                    style={{
                      backgroundColor: role.end_date ? 'rgba(239, 68, 68, 0.2)' : `${homeTheme.accents.primary}22`,
                      color: role.end_date ? '#ef4444' : homeTheme.accents.primary,
                    }}
                  >
                    {role.end_date ? 'Ended' : 'Active'}
                  </span>
                </div>
                <div className="text-sm space-y-1">
                  <p style={{ color: homeTheme.text.secondary }}>
                    <span className="font-medium" style={{ color: homeTheme.text.primary }}>
                      Role:
                    </span>{' '}
                    {role.committee_role} - {role.committee_name}
                  </p>
                  <p style={{ color: homeTheme.text.secondary }}>
                    <span className="font-medium" style={{ color: homeTheme.text.primary }}>
                      Start Date:
                    </span>{' '}
                    {new Date(role.start_date).toLocaleDateString()}
                  </p>
                  {role.end_date && (
                    <>
                      <p style={{ color: homeTheme.text.secondary }}>
                        <span className="font-medium" style={{ color: homeTheme.text.primary }}>
                          End Date:
                        </span>{' '}
                        {new Date(role.end_date).toLocaleDateString()}
                      </p>
                      {role.ended_by_username && (
                        <p style={{ color: homeTheme.text.secondary }}>
                          <span className="font-medium" style={{ color: homeTheme.text.primary }}>
                            Ended By:
                          </span>{' '}
                          {role.ended_by_username}
                        </p>
                      )}
                    </>
                  )}
                  <p style={{ color: homeTheme.text.secondary }}>
                    <span className="font-medium" style={{ color: homeTheme.text.primary }}>
                      Duration:
                    </span>{' '}
                    {role.days_served} days
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
};

// Committee Member Card Component
interface CommitteeMemberCardProps {
  member: CommitteeMember;
  onEndRole: (member: CommitteeMember) => void;
  onViewHistory: () => void;
}

const CommitteeMemberCard = ({ member, onEndRole, onViewHistory }: CommitteeMemberCardProps) => {
  return (
    <div
      className="p-6 rounded-xl border"
      style={{
        backgroundColor: homeTheme.background.secondary,
        borderColor: `${homeTheme.accents.primary}22`,
      }}
    >
      {/* User Header */}
      <div className="flex items-start gap-3 mb-4">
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
        <div className="flex-1">
          <h3 className="font-bold" style={{ color: homeTheme.text.primary }}>
            {member.display_name}
          </h3>
          <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
            @{member.username}
          </p>
        </div>
      </div>

      {/* Role Information */}
      <div className="mb-4 space-y-2">
        <div>
          <p className="text-xs mb-1" style={{ color: homeTheme.text.muted }}>
            Position
          </p>
          <p className="font-semibold" style={{ color: homeTheme.accents.primary }}>
            {member.committee_role}
          </p>
        </div>
        <div>
          <p className="text-xs mb-1" style={{ color: homeTheme.text.muted }}>
            Committee
          </p>
          <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
            {member.committee_name}
          </p>
        </div>
        <div>
          <p className="text-xs mb-1" style={{ color: homeTheme.text.muted }}>
            In Role For
          </p>
          <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
            {member.days_in_role} days (since {new Date(member.start_date).toLocaleDateString()})
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        <button
          onClick={onViewHistory}
          className="flex-1 px-3 py-2 rounded-lg font-medium text-sm transition-colors"
          style={{
            backgroundColor: `${homeTheme.accents.primary}22`,
            color: homeTheme.accents.primary,
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}33`;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
          }}
        >
          History
        </button>
        <button
          onClick={() => onEndRole(member)}
          className="flex-1 px-3 py-2 rounded-lg font-medium text-sm transition-colors"
          style={{
            backgroundColor: 'rgba(239, 68, 68, 0.2)',
            color: '#ef4444',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.3)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.2)';
          }}
        >
          End Term
        </button>
      </div>
    </div>
  );
};

export default CommitteeManager;
