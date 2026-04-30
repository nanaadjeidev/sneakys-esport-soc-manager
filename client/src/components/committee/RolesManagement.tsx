import { useState, useEffect } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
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

// ── Sortable row ──────────────────────────────────────────────────────────────

interface SortableRoleRowProps {
  role: Role;
  isDraggable: boolean;
  canEditPermissions: boolean;
  canDelete: boolean;
  isCoreRole: boolean;
  isSaving: boolean;
  onEditPermissions: (role: Role) => void;
  onDeleteRole: (roleId: number, roleName: string) => void;
}

const SortableRoleRow = ({
  role,
  isDraggable,
  canEditPermissions,
  canDelete,
  isCoreRole,
  isSaving,
  onEditPermissions,
  onDeleteRole,
}: SortableRoleRowProps) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: role.role_id, disabled: !isDraggable });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={{
        ...style,
        backgroundColor: homeTheme.background.secondary,
        borderColor: isDragging
          ? homeTheme.accents.primary
          : `${homeTheme.accents.primary}22`,
      }}
      className="rounded-xl border p-6"
    >
      {/* Role Header */}
      <div className="flex flex-col gap-3 mb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          {/* Drag handle */}
          {isDraggable ? (
            <button
              {...attributes}
              {...listeners}
              className="mt-1 p-1 rounded cursor-grab active:cursor-grabbing shrink-0 touch-none"
              style={{ color: homeTheme.text.muted }}
              aria-label="Drag to reorder"
              title="Drag to reorder"
            >
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M8 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm8-12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
              </svg>
            </button>
          ) : (
            <div className="mt-1 p-1 w-7 h-7 shrink-0" /> /* spacer to align non-draggable rows */
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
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
              {isSaving && (
                <span className="text-xs" style={{ color: homeTheme.text.muted }}>
                  Saving order…
                </span>
              )}
            </div>
            {role.role_description && (
              <p className="text-sm mb-1" style={{ color: homeTheme.text.secondary }}>
                {role.role_description}
              </p>
            )}
            <p className="text-xs" style={{ color: homeTheme.text.muted }}>
              {role.member_count} {role.member_count === 1 ? 'member' : 'members'} · order {role.role_order}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2 shrink-0 pl-9 sm:pl-0">
          {canEditPermissions && (
            <button
              onClick={() => onEditPermissions(role)}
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
              onClick={() => onDeleteRole(role.role_id, role.role_name)}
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
      <div className="pl-8">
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
};

// ── Main component ────────────────────────────────────────────────────────────

const RolesManagement = ({ uniId, isPresident, isAdmin = false }: RolesManagementProps) => {
  const dialog = useDialog();
  const [roles, setRoles] = useState<Role[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [userMinRoleOrder, setUserMinRoleOrder] = useState<number>(999);
  const [savingOrderIds, setSavingOrderIds] = useState<Set<number>>(new Set());

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    fetchRoles();
  }, [uniId]);

  const fetchRoles = async () => {
    try {
      const data = await committeeService.getRoles(uniId);
      const rolesData = data.roles as unknown as Role[];
      setRoles(rolesData);
      setUserMinRoleOrder((data as unknown as { user_min_role_order?: number }).user_min_role_order ?? 999);
    } catch {
      // Error is non-critical - list stays empty
    } finally {
      setIsLoading(false);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = roles.findIndex(r => r.role_id === active.id);
    const newIndex = roles.findIndex(r => r.role_id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(roles, oldIndex, newIndex);

    // Assign new sequential role_order values (1-based) reflecting the new positions
    const updated = reordered.map((r, i) => ({ ...r, role_order: i + 1 }));
    setRoles(updated);

    // Determine which roles changed order and persist only those
    // Compare each role's new order against its own original order (not by position)
    const changed = updated.filter((r) => {
      const original = roles.find(orig => orig.role_id === r.role_id);
      return original && r.role_order !== original.role_order;
    });
    const changedIds = new Set(changed.map(r => r.role_id));
    setSavingOrderIds(changedIds);

    try {
      await Promise.all(
        changed.map(r => committeeService.updateRoleOrder(uniId, r.role_id, r.role_order))
      );
      // Refresh userMinRoleOrder from server after reorder
      const data = await committeeService.getRoles(uniId);
      setUserMinRoleOrder((data as unknown as { user_min_role_order?: number }).user_min_role_order ?? 999);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to save role order', variant: 'danger' });
      await fetchRoles(); // revert on error
    } finally {
      setSavingOrderIds(new Set());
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
            {isPresident || isAdmin
              ? 'Drag to reorder roles. Higher in the list means higher in the hierarchy.'
              : 'View committee roles and their permissions.'}
          </p>
        </div>
        {isPresident && (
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
        )}
      </div>

      {/* Roles List */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={roles.map(r => r.role_id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-4">
            {roles.map((role) => {
              const isCoreRole = coreRoles.includes(role.role_name.toLowerCase());
              const isPresidentRole = role.role_name.toLowerCase() === 'president';
              const belowUserLevel = role.role_order > userMinRoleOrder;
              const canDrag = isPresident ? !isPresidentRole : (isAdmin && belowUserLevel);
              const canEditPermissions = !isPresidentRole && (isPresident || (isAdmin && belowUserLevel));
              const canDelete = !isCoreRole && (isPresident || (isAdmin && belowUserLevel));

              return (
                <SortableRoleRow
                  key={role.role_id}
                  role={role}
                  isDraggable={canDrag}
                  canEditPermissions={canEditPermissions}
                  canDelete={canDelete}
                  isCoreRole={isCoreRole}
                  isSaving={savingOrderIds.has(role.role_id)}
                  onEditPermissions={setEditingRole}
                  onDeleteRole={handleDeleteRole}
                />
              );
            })}
          </div>
        </SortableContext>
      </DndContext>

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
