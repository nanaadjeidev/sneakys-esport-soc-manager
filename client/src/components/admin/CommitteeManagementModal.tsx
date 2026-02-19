import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';

interface CommitteeManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface University {
  uni_id: number;
  uni_name: string;
}

interface CommitteeMember {
  user_id: number;
  role_id: number;
  username: string;
  display_name: string;
  committee_role: string;
  committee_name: string;
  role_order: number;
  start_date: string;
  days_in_role: number;
}

const CommitteeManagementModal = ({ isOpen, onClose }: CommitteeManagementModalProps) => {
  const dialog = useDialog();
  const [universities, setUniversities] = useState<University[]>([]);
  const [selectedUniId, setSelectedUniId] = useState<number | null>(null);
  const [committeeMembers, setCommitteeMembers] = useState<CommitteeMember[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchUniversities();
    }
  }, [isOpen]);

  useEffect(() => {
    if (selectedUniId) {
      fetchCommittee();
    }
  }, [selectedUniId]);

  const fetchUniversities = async () => {
    try {
      const response = await fetch('/api/admin/universities', {
        credentials: 'include'
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch universities');
      }

      // Filter out any universities with missing names
      const validUniversities = data.universities.filter((uni: University) => uni.uni_name && uni.uni_name.trim());
      setUniversities(validUniversities);
      if (validUniversities.length > 0) {
        setSelectedUniId(validUniversities[0].uni_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    }
  };

  const fetchCommittee = async () => {
    if (!selectedUniId) return;

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/admin/universities/${selectedUniId}/committee`, {
        credentials: 'include'
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch committee');
      }

      setCommitteeMembers(data.committee);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEndRole = async (userId: number, roleId: number, displayName: string, roleName: string) => {
    const ok = await dialog.confirm({ message: `End committee role for ${displayName} (${roleName})?`, variant: 'warning' });
    if (!ok) return;

    try {
      const response = await fetch('/api/admin/committee-roles/end', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({ user_id: userId, role_id: roleId })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to end role');
      }

      fetchCommittee();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to end role', variant: 'danger' });
    }
  };

  const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    return date.toLocaleDateString();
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
            Committee Management
          </h2>
          <p style={{ color: homeTheme.text.secondary }}>
            End committee terms and manage roles
          </p>
        </div>

        {/* University Selector */}
        <div className="mb-4">
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: homeTheme.text.primary }}
          >
            Select University
          </label>
          <select
            value={selectedUniId || ''}
            onChange={(e) => setSelectedUniId(Number(e.target.value))}
            className="w-full px-4 py-2 rounded-lg border transition-colors focus:outline-none focus:ring-2"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary
            }}
          >
            {universities.map((uni) => (
              <option key={uni.uni_id} value={uni.uni_id}>
                {uni.uni_name}
              </option>
            ))}
          </select>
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

        {/* Committee Members List */}
        <div className="flex-1 overflow-y-auto mb-4">
          {isLoading ? (
            <div className="text-center py-12">
              <div
                className="inline-block animate-spin rounded-full h-8 w-8 border-b-2"
                style={{ borderColor: homeTheme.accents.primary }}
              ></div>
            </div>
          ) : committeeMembers.length === 0 ? (
            <div className="text-center py-12" style={{ color: homeTheme.text.secondary }}>
              No active committee members
            </div>
          ) : (
            <div className="space-y-2">
              {committeeMembers.map((member) => (
                <div
                  key={`${member.user_id}-${member.role_id}`}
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
                          {member.display_name}
                        </h3>
                        <span
                          className="text-xs px-2 py-1 rounded"
                          style={{
                            backgroundColor: `${homeTheme.accents.primary}22`,
                            color: homeTheme.accents.primary
                          }}
                        >
                          {member.committee_role}
                        </span>
                      </div>
                      <p className="text-sm mb-1" style={{ color: homeTheme.text.secondary }}>
                        @{member.username}
                      </p>
                      <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                        Assigned: {formatDate(member.start_date)}
                      </p>
                    </div>
                    <button
                      onClick={() => handleEndRole(member.user_id, member.role_id, member.display_name, member.committee_role)}
                      className="px-3 py-1 text-sm rounded border transition-colors"
                      style={{
                        borderColor: '#ff000033',
                        color: '#ff6666'
                      }}
                    >
                      End Role
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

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

export default CommitteeManagementModal;
