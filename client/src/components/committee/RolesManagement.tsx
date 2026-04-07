import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import CreateRoleModal from './CreateRoleModal';
import EditPermissionsModal from './EditPermissionsModal';
import * as committeeService from '../../services/committeeService';

interface Permission {
  permission_type: string;
  game_id: number | null;
  game_name: string | null;
}

interface Role {
  role_id: number;
  role_name: string;
  role_description: string;
  role_order: number;
  member_count: number;
  permissions: Permission[];
}

interface RolesManagementProps {
  uniId: number;
  isPresident: boolean;
  isAdmin?: boolean;
}

const RolesManagement = ({ uniId, isPresident, isAdmin = false }: RolesManagementProps) => {
  const dialog = useDialog();
  const [roles, setRoles] = useState<Role[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [userMinRoleOrder, setUserMinRoleOrder] = useState<number>(999);
  const [orderEdits, setOrderEdits] = useState<Record<number, string>>({});
  const [orderSaving, setOrderSaving] = useState<Record<number, boolean>>({});

  useEffect(() => {
    fetchRoles();
  }, [uniId]);

  const fetchRoles = async () => {
    try {
      const data = await committeeService.getRoles(uniId);
      const rolesData = data.roles as unknown as Role[];
      setRoles(rolesData);
      setUserMinRoleOrder((data as unknown as { user_min_role_order?: number }).user_min_role_order ?? 999);
      // Initialise order edit inputs from current values
      const edits: Record<number, string> = {};
      for (const r of rolesData) edits[r.role_id] = String(r.role_order);
      setOrderEdits(edits);
    } catch {
      // Error is non-critical - list stays empty
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveOrder = async (roleId: number) => {
    const newOrder = parseInt(orderEdits[roleId], 10);
    if (isNaN(newOrder)) return;
    setOrderSaving(prev => ({ ...prev, [roleId]: true }));
    try {
      await committeeService.updateRoleOrder(uniId, roleId, newOrder);
      setRoles(prev => prev.map(r => r.role_id === roleId ? { ...r, role_order: newOrder } : r)
        .sort((a, b) => a.role_order - b.role_order || a.role_name.localeCompare(b.role_name)));
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update role order', variant: 'danger' });
    } finally {
      setOrderSaving(prev => ({ ...prev, [roleId]: false }));
    }
  };

  const handleDeleteRole = async (roleId: number, roleName: string) => {
    const ok = await dialog.confirm({ message: `Are you sure you want to delete the "${roleName}" role? This action cannot be undone.`, variant: 'danger' });
    if (!ok) return;

    try {
      await committeeService.deleteRole(uniId, roleId);
      await fetchRoles();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to delete role', variant: 'danger' });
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

  const coreRoles = ['president', 'vice president', 'treasurer', 'secretary', 'events coordinator'];

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
            Roles & Permissions
          </h2>
          <p className="text-sm mt-1" style={{ color: homeTheme.text.secondary }}>
            Manage committee roles and their permissions
          </p>
        </div>
        <button
          data-walkthrough="roles-create-btn"
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 rounded-lg font-medium text-white transition-all duration-300"
          style={{
            background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
          }}
        >
          + Create Role
        </button>
      </div>

      {/* Roles List */}
      <div className="space-y-4">
        {roles.map((role) => {
          const isCoreRole = coreRoles.includes(role.role_name.toLowerCase());
          const isPresidentRole = role.role_name.toLowerCase() === 'president';
          // Admins can only act on roles strictly below their own level; presidents can act on all non-president roles
          const belowUserLevel = role.role_order > userMinRoleOrder;
          const canEditOrder = belowUserLevel;
          const canEditPermissions = !isPresidentRole && (isPresident || (isAdmin && belowUserLevel));
          const canDelete = !isCoreRole && (isPresident || (isAdmin && belowUserLevel));
          const orderChanged = canEditOrder && orderEdits[role.role_id] !== undefined && parseInt(orderEdits[role.role_id], 10) !== role.role_order;

          return (
            <div
              key={role.role_id}
              className="rounded-xl border p-6"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}22`,
              }}
            >
              {/* Role Header */}
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>
                      {role.role_name}
                    </h3>
                    {isCoreRole && (
                      <span
                        className="text-xs px-2 py-1 rounded"
                        style={{
                          backgroundColor: `${homeTheme.accents.secondary}22`,
                          color: homeTheme.accents.secondary,
                        }}
                      >
                        Core Role
                      </span>
                    )}
                  </div>
                  {role.role_description && (
                    <p className="text-sm mb-2" style={{ color: homeTheme.text.secondary }}>
                      {role.role_description}
                    </p>
                  )}
                  <div className="flex items-center gap-3">
                    <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                      {role.member_count} {role.member_count === 1 ? 'member' : 'members'}
                    </p>
                    {/* Display order edit (for roles below user's own level) */}
                    {canEditOrder && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs" style={{ color: homeTheme.text.muted }}>Order:</span>
                        <input
                          type="number"
                          value={orderEdits[role.role_id] ?? role.role_order}
                          onChange={e => setOrderEdits(prev => ({ ...prev, [role.role_id]: e.target.value }))}
                          className="w-16 px-2 py-0.5 rounded text-xs text-white border border-white/20 bg-white/10 focus:outline-none focus:border-indigo-400"
                          min={1}
                        />
                        {orderChanged && (
                          <button
                            onClick={() => handleSaveOrder(role.role_id)}
                            disabled={orderSaving[role.role_id]}
                            className="text-xs px-2 py-0.5 rounded font-medium text-white disabled:opacity-50"
                            style={{ backgroundColor: homeTheme.accents.primary }}
                          >
                            {orderSaving[role.role_id] ? '…' : 'Save'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  {canEditPermissions && (
                    <button
                      onClick={() => setEditingRole(role)}
                      className="px-3 py-2 rounded-lg text-sm font-medium transition-colors"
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
                      Edit Permissions
                    </button>
                  )}
                  {canDelete && (
                    <button
                      onClick={() => handleDeleteRole(role.role_id, role.role_name)}
                      className="px-3 py-2 rounded-lg text-sm font-medium transition-colors"
                      style={{
                        backgroundColor: 'rgba(239, 68, 68, 0.1)',
                        color: '#ef4444',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.2)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.1)';
                      }}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>

              {/* Permissions */}
              <div>
                <h4 className="text-sm font-semibold mb-3" style={{ color: homeTheme.text.primary }}>
                  Permissions
                </h4>
                {(role.permissions ?? []).length === 0 ? (
                  <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                    No permissions assigned
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {(role.permissions ?? []).map((perm, idx) => (
                      <div
                        key={idx}
                        className="px-3 py-2 rounded-lg text-sm"
                        style={{
                          backgroundColor: `${homeTheme.accents.primary}11`,
                          color: homeTheme.text.primary,
                        }}
                      >
                        <span className="font-medium">{perm.permission_type.replace(/_/g, ' ')}</span>
                        {perm.game_name && (
                          <span style={{ color: homeTheme.text.muted }}>
                            {' '}· {perm.game_name}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {roles.length === 0 && (
        <div className="text-center py-12">
          <p style={{ color: homeTheme.text.muted }}>No roles found.</p>
        </div>
      )}

      {/* Create Role Modal */}
      {showCreateModal && (
        <CreateRoleModal
          uniId={uniId}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            fetchRoles();
          }}
        />
      )}

      {/* Edit Permissions Modal */}
      {editingRole && (
        <EditPermissionsModal
          uniId={uniId}
          role={editingRole}
          onClose={() => setEditingRole(null)}
          onSuccess={() => {
            setEditingRole(null);
            fetchRoles();
          }}
          isUserPresident={isPresident}
          isUserAdmin={isAdmin}
        />
      )}
    </div>
  );
};

export default RolesManagement;
