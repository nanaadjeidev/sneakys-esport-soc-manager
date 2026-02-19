import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';

interface Permission {
  permission_id?: number;
  permission_type: string;
  game_id: number | null;
  game_name: string | null;
}

interface Role {
  role_id: number;
  role_name: string;
  permissions: Permission[];
}

interface Game {
  game_id: number;
  game_name: string;
}

interface EditPermissionsModalProps {
  uniId: number;
  role: Role;
  onClose: () => void;
  onSuccess: () => void;
  isUserPresident: boolean;
}

const AVAILABLE_PERMISSIONS = [
  { type: 'admin', label: 'Admin', description: 'Full access to all features and permissions (presidents only)', game_specific: false, president_only: true },
  { type: 'manage_committee', label: 'Manage Committee', description: 'Add/remove committee members and assign roles', game_specific: false, president_only: false },
  { type: 'manage_teams', label: 'Manage Teams', description: 'Create and manage competitive teams', game_specific: true, president_only: false },
  { type: 'manage_events', label: 'Manage Events', description: 'Create and organise events', game_specific: false, president_only: false },
  { type: 'edit_public_page', label: 'Edit Public Page', description: 'Edit society\'s public page', game_specific: false, president_only: false },
  { type: 'view_analytics', label: 'View Analytics', description: 'Access analytics and reports', game_specific: false, president_only: false },
  { type: 'manage_tasks', label: 'Manage Tasks', description: 'Create and assign tasks', game_specific: false, president_only: false },
];

const EditPermissionsModal = ({ uniId, role, onClose, onSuccess, isUserPresident }: EditPermissionsModalProps) => {
  const dialog = useDialog();
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPermission, setSelectedPermission] = useState('');
  const [selectedGame, setSelectedGame] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [removingPermId, setRemovingPermId] = useState<number | null>(null);

  useEffect(() => {
    fetchGames();
  }, []);

  const fetchGames = async () => {
    try {
      const response = await fetch('/api/admin/games', {
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        setGames(data.games);
      }
    } catch (error) {
      console.error('Error fetching games:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddPermission = async () => {
    if (!selectedPermission) return;

    const permDef = AVAILABLE_PERMISSIONS.find(p => p.type === selectedPermission);
    if (permDef?.game_specific && selectedGame === null) {
      await dialog.alert('Please select a game or "All Games" for this permission');
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(`/api/committee/${uniId}/roles/${role.role_id}/permissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          permission_type: selectedPermission,
          game_id: permDef?.game_specific ? (selectedGame === 0 ? null : selectedGame) : null,
        }),
      });

      if (response.ok) {
        setSelectedPermission('');
        setSelectedGame(null);
        onSuccess();
      } else {
        const data = await response.json();
        await dialog.alert({ message: data.error || 'Failed to add permission', variant: 'danger' });
      }
    } catch (error) {
      console.error('Error adding permission:', error);
      await dialog.alert({ message: 'Failed to add permission', variant: 'danger' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemovePermission = async (permissionId: number) => {
    const ok = await dialog.confirm({ message: 'Are you sure you want to remove this permission?', variant: 'warning' });
    if (!ok) return;

    setRemovingPermId(permissionId);

    try {
      const response = await fetch(`/api/committee/${uniId}/roles/${role.role_id}/permissions/${permissionId}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (response.ok) {
        onSuccess();
      } else {
        const data = await response.json();
        await dialog.alert({ message: data.error || 'Failed to remove permission', variant: 'danger' });
      }
    } catch (error) {
      console.error('Error removing permission:', error);
      await dialog.alert({ message: 'Failed to remove permission', variant: 'danger' });
    } finally {
      setRemovingPermId(null);
    }
  };

  const isPresident = role.role_name.toLowerCase() === 'president';
  const selectedPermDef = AVAILABLE_PERMISSIONS.find(p => p.type === selectedPermission);

  // Get permissions that aren't already assigned
  const availablePerms = AVAILABLE_PERMISSIONS.filter(perm => {
    // Filter out president-only permissions if user is not president
    if (perm.president_only && !isUserPresident) {
      return false;
    }

    if (!perm.game_specific) {
      // For non-game-specific permissions, check if already assigned
      return !role.permissions.some(p => p.permission_type === perm.type && p.game_id === null);
    }
    // For game-specific permissions, always show (can be assigned multiple times for different games)
    return true;
  });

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
          <div>
            <h2 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
              Edit Permissions
            </h2>
            <p className="text-sm mt-1" style={{ color: homeTheme.text.secondary }}>
              {role.role_name}
            </p>
          </div>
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

        {isPresident && (
          <div className="mb-6 p-4 rounded-lg" style={{ backgroundColor: `${homeTheme.accents.secondary}11`, border: `1px solid ${homeTheme.accents.secondary}33` }}>
            <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
              President role permissions cannot be modified. Presidents have full access to all features.
            </p>
          </div>
        )}

        {!isPresident && (
          <>
            {/* Add Permission Section */}
            <div className="mb-6 p-4 rounded-lg" style={{ backgroundColor: homeTheme.background.primary, border: `1px solid ${homeTheme.accents.primary}22` }}>
              <h3 className="text-lg font-bold mb-4" style={{ color: homeTheme.text.primary }}>
                Add Permission
              </h3>

              {/* Permission Type Select */}
              <div className="mb-3">
                <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
                  Permission Type
                </label>
                <select
                  value={selectedPermission}
                  onChange={(e) => {
                    setSelectedPermission(e.target.value);
                    setSelectedGame(null);
                  }}
                  className="w-full px-4 py-2 rounded-lg border outline-none"
                  style={{
                    backgroundColor: homeTheme.background.secondary,
                    borderColor: `${homeTheme.accents.primary}33`,
                    color: homeTheme.text.primary,
                  }}
                >
                  <option value="">Select a permission...</option>
                  {availablePerms.map((perm) => (
                    <option key={perm.type} value={perm.type}>
                      {perm.label}
                    </option>
                  ))}
                </select>
                {selectedPermDef && (
                  <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
                    {selectedPermDef.description}
                  </p>
                )}
              </div>

              {/* Game Select (if game-specific permission) */}
              {selectedPermDef?.game_specific && (
                <div className="mb-3">
                  <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
                    Game <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <select
                    value={selectedGame === null ? '' : selectedGame}
                    onChange={(e) => setSelectedGame(e.target.value === '' ? null : parseInt(e.target.value))}
                    className="w-full px-4 py-2 rounded-lg border outline-none"
                    style={{
                      backgroundColor: homeTheme.background.secondary,
                      borderColor: `${homeTheme.accents.primary}33`,
                      color: homeTheme.text.primary,
                    }}
                  >
                    <option value="">Select a game...</option>
                    <option value="0">All Games</option>
                    {games.map((game) => (
                      <option key={game.game_id} value={game.game_id}>
                        {game.game_name}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
                    {selectedGame === 0 && 'This permission will apply to teams of all games'}
                    {selectedGame && selectedGame !== 0 && `This permission will only apply to ${games.find(g => g.game_id === selectedGame)?.game_name} teams`}
                    {selectedGame === null && 'Select a specific game or "All Games"'}
                  </p>
                </div>
              )}

              <button
                onClick={handleAddPermission}
                disabled={!selectedPermission || submitting || (selectedPermDef?.game_specific && selectedGame === null)}
                className="w-full px-4 py-2 rounded-lg font-medium text-white transition-all duration-300 disabled:opacity-50"
                style={{
                  background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
                }}
              >
                {submitting ? 'Adding...' : 'Add Permission'}
              </button>
            </div>

            {/* Current Permissions */}
            <div>
              <h3 className="text-lg font-bold mb-4" style={{ color: homeTheme.text.primary }}>
                Current Permissions ({role.permissions.length})
              </h3>

              {role.permissions.length === 0 ? (
                <p className="text-sm text-center py-8" style={{ color: homeTheme.text.muted }}>
                  No permissions assigned yet
                </p>
              ) : (
                <div className="space-y-2">
                  {role.permissions.map((perm, idx) => {
                    const permDef = AVAILABLE_PERMISSIONS.find(p => p.type === perm.permission_type);
                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-4 rounded-lg border"
                        style={{
                          backgroundColor: homeTheme.background.primary,
                          borderColor: `${homeTheme.accents.primary}22`,
                        }}
                      >
                        <div>
                          <p className="font-medium" style={{ color: homeTheme.text.primary }}>
                            {permDef?.label || perm.permission_type.replace(/_/g, ' ')}
                          </p>
                          {perm.game_id === null && permDef?.game_specific && (
                            <p className="text-sm mt-1" style={{ color: homeTheme.text.secondary }}>
                              Game: All Games
                            </p>
                          )}
                          {perm.game_name && (
                            <p className="text-sm mt-1" style={{ color: homeTheme.text.secondary }}>
                              Game: {perm.game_name}
                            </p>
                          )}
                        </div>
                        {perm.permission_id && (
                          <button
                            onClick={() => handleRemovePermission(perm.permission_id!)}
                            disabled={removingPermId === perm.permission_id}
                            className="px-3 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
                            style={{
                              backgroundColor: 'rgba(239, 68, 68, 0.1)',
                              color: '#ef4444',
                            }}
                          >
                            {removingPermId === perm.permission_id ? 'Removing...' : 'Remove'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* Close Button */}
        <div className="mt-6">
          <button
            onClick={onClose}
            className="w-full px-4 py-3 rounded-lg font-medium transition-colors"
            style={{
              backgroundColor: `${homeTheme.accents.primary}22`,
              color: homeTheme.accents.primary,
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default EditPermissionsModal;
