import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useDialog } from '../../contexts/DialogContext';
import homeTheme from '../../config/homeTheme';
import * as committeeService from '../../services/committeeService';

interface Task {
  task_id: number;
  title: string;
  description: string | null;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  due_date: string | null;
  created_at: string;
  completed_at: string | null;
  assigned_to: number | null;
  assigned_to_role: number | null;
  assigned_to_id: number | null;
  assigned_to_name: string | null;
  assigned_to_username: string | null;
  assigned_to_avatar: string | null;
  assigned_to_role_name: string | null;
  assigned_by_id: number | null;
  assigned_by_name: string | null;
  assigned_by_username: string | null;
  user_has_assigned_role: boolean;
  comment_count: number;
}

interface Role {
  role_id: number;
  role_name: string;
}

interface CommitteeMember {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role_name: string;
}

interface TaskManagementProps {
  uniId: number;
  canManage: boolean;
}

const TaskManagement = ({ uniId, canManage }: TaskManagementProps) => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterAssignee, setFilterAssignee] = useState<string>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [committeeMembers, setCommitteeMembers] = useState<CommitteeMember[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);

  // Deep-link: highlight and scroll to a specific task from the URL
  const highlightTaskId = Number(searchParams.get('task')) || null;
  const didScrollRef = useRef(false);

  useEffect(() => {
    if (!highlightTaskId || isLoading || didScrollRef.current) return;
    const el = document.getElementById(`task-card-${highlightTaskId}`);
    if (el) {
      didScrollRef.current = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      // Clear the task param after 3 s so the highlight fades naturally
      const t = setTimeout(() => {
        const next = new URLSearchParams(searchParams.toString());
        next.delete('task');
        setSearchParams(next, { replace: true });
      }, 3000);
      return () => clearTimeout(t);
    }
  }, [highlightTaskId, isLoading, tasks]);

  useEffect(() => {
    fetchTasks();
    fetchCommitteeMembers();
    fetchRoles();
  }, [uniId, filterStatus, filterAssignee]);

  const fetchTasks = async () => {
    try {
      const data = await committeeService.getTasks(uniId, { status: filterStatus, assigned_to: filterAssignee });
      setTasks(data.tasks as unknown as Task[]);
    } catch {
      // Error is non-critical - list stays empty
    } finally {
      setIsLoading(false);
    }
  };

  const fetchCommitteeMembers = async () => {
    try {
      const data = await committeeService.getMembers(uniId);
      setCommitteeMembers(data.members as unknown as CommitteeMember[]);
    } catch {
      // Error is non-critical - list stays empty
    }
  };

  const fetchRoles = async () => {
    try {
      const data = await committeeService.getRoles(uniId);
      setRoles(data.roles as unknown as Role[]);
    } catch {
      // Error is non-critical - list stays empty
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

  const pendingTasks = tasks.filter(t => t.status === 'pending');
  const inProgressTasks = tasks.filter(t => t.status === 'in_progress');
  const completedTasks = tasks.filter(t => t.status === 'completed');

  return (
    <div>
      {/* Header with filters and create button */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <div>
            <label className="text-sm font-medium mr-2" style={{ color: homeTheme.text.primary }}>
              Status:
            </label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 rounded-lg border outline-none"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
            >
              <option value="all">All</option>
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div>
            <label className="text-sm font-medium mr-2" style={{ color: homeTheme.text.primary }}>
              Assignee:
            </label>
            <select
              value={filterAssignee}
              onChange={(e) => setFilterAssignee(e.target.value)}
              className="px-3 py-2 rounded-lg border outline-none"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
            >
              <option value="all">All Members</option>
              <option value={user?.user_id || ''}>My Tasks</option>
              {committeeMembers.map((member) => (
                <option key={member.user_id} value={member.user_id}>
                  {member.display_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {canManage && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 rounded-lg font-medium transition-colors"
            style={{
              backgroundColor: homeTheme.accents.primary,
              color: 'white',
            }}
          >
            Create Task
          </button>
        )}
      </div>

      {/* Task Stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div
          className="p-4 rounded-lg border"
          style={{
            backgroundColor: homeTheme.background.secondary,
            borderColor: `${homeTheme.accents.primary}22`,
          }}
        >
          <p className="text-sm" style={{ color: homeTheme.text.muted }}>
            Pending
          </p>
          <p className="text-2xl font-bold mt-1" style={{ color: homeTheme.text.primary }}>
            {pendingTasks.length}
          </p>
        </div>
        <div
          className="p-4 rounded-lg border"
          style={{
            backgroundColor: homeTheme.background.secondary,
            borderColor: `${homeTheme.accents.primary}22`,
          }}
        >
          <p className="text-sm" style={{ color: homeTheme.text.muted }}>
            In Progress
          </p>
          <p className="text-2xl font-bold mt-1" style={{ color: homeTheme.text.primary }}>
            {inProgressTasks.length}
          </p>
        </div>
        <div
          className="p-4 rounded-lg border"
          style={{
            backgroundColor: homeTheme.background.secondary,
            borderColor: `${homeTheme.accents.primary}22`,
          }}
        >
          <p className="text-sm" style={{ color: homeTheme.text.muted }}>
            Completed
          </p>
          <p className="text-2xl font-bold mt-1" style={{ color: homeTheme.text.primary }}>
            {completedTasks.length}
          </p>
        </div>
      </div>

      {/* Tasks List */}
      {tasks.length === 0 ? (
        <div className="text-center py-12">
          <p style={{ color: homeTheme.text.muted }}>
            {filterStatus === 'all' && filterAssignee === 'all'
              ? 'No tasks yet. Create one to get started!'
              : 'No tasks match the current filters'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => (
            <TaskCard
              key={task.task_id}
              task={task}
              onUpdate={fetchTasks}
              uniId={uniId}
              canManage={canManage}
              currentUserId={user?.user_id || 0}
              committeeMembers={committeeMembers}
              roles={roles}
              highlighted={task.task_id === highlightTaskId}
            />
          ))}
        </div>
      )}

      {/* Create Task Modal */}
      {showCreateModal && (
        <CreateTaskModal
          uniId={uniId}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            fetchTasks();
          }}
          committeeMembers={committeeMembers}
          roles={roles}
        />
      )}
    </div>
  );
};

interface TaskCardProps {
  task: Task;
  onUpdate: () => void;
  uniId: number;
  canManage: boolean;
  currentUserId: number;
  committeeMembers: CommitteeMember[];
  roles: Role[];
  highlighted?: boolean;
}

const TaskCard = ({ task, onUpdate, uniId, canManage, currentUserId, committeeMembers, roles, highlighted }: TaskCardProps) => {
  const dialog = useDialog();
  const [updating, setUpdating] = useState(false);
  const [editingTask, setEditingTask] = useState(false);

  const canEdit = canManage || task.assigned_to_id === currentUserId || task.user_has_assigned_role;

  const updateTaskStatus = async (newStatus: string) => {
    setUpdating(true);
    try {
      await committeeService.updateTask(uniId, task.task_id, { status: newStatus } as Parameters<typeof committeeService.updateTask>[2]);
      onUpdate();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update task', variant: 'danger' });
    } finally {
      setUpdating(false);
    }
  };

  const deleteTask = async () => {
    if (!await dialog.confirm({ message: 'Are you sure you want to delete this task?', variant: 'danger' })) return;

    try {
      await committeeService.deleteTask(uniId, task.task_id);
      onUpdate();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to delete task', variant: 'danger' });
    }
  };

  const priorityColors = {
    low: { bg: `${homeTheme.accents.primary}11`, text: homeTheme.text.secondary },
    medium: { bg: `${homeTheme.accents.primary}22`, text: homeTheme.accents.primary },
    high: { bg: `${homeTheme.accents.secondary}22`, text: homeTheme.accents.secondary },
    urgent: { bg: '#ff000022', text: '#ff0000' },
  };

  const statusColors = {
    pending: { bg: `${homeTheme.accents.primary}11`, text: homeTheme.text.secondary },
    in_progress: { bg: `${homeTheme.accents.primary}22`, text: homeTheme.accents.primary },
    completed: { bg: '#00ff0022', text: '#00ff00' },
    cancelled: { bg: '#ff000022', text: '#ff0000' },
  };

  return (
    <div
      id={`task-card-${task.task_id}`}
      className="rounded-xl border p-5 transition-all duration-200"
      style={{
        backgroundColor: homeTheme.background.secondary,
        borderColor: highlighted ? homeTheme.accents.primary : `${homeTheme.accents.primary}22`,
        boxShadow: highlighted ? `0 0 0 2px ${homeTheme.accents.primary}66` : undefined,
      }}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <h4 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
              {task.title}
            </h4>
            <span
              className="text-xs px-2 py-1 rounded"
              style={{
                backgroundColor: priorityColors[task.priority].bg,
                color: priorityColors[task.priority].text,
              }}
            >
              {task.priority}
            </span>
            <span
              className="text-xs px-2 py-1 rounded"
              style={{
                backgroundColor: statusColors[task.status].bg,
                color: statusColors[task.status].text,
              }}
            >
              {task.status.replace('_', ' ')}
            </span>
          </div>

          {task.description && (
            <p className="text-sm mb-3" style={{ color: homeTheme.text.secondary }}>
              {task.description}
            </p>
          )}

          <div className="flex items-center gap-4 text-xs" style={{ color: homeTheme.text.muted }}>
            {task.assigned_to_name && (
              <div>
                Assigned to: <span style={{ color: homeTheme.text.primary }}>{task.assigned_to_name}</span>
              </div>
            )}
            {task.assigned_to_role_name && (
              <div>
                Assigned to role: <span style={{ color: homeTheme.text.primary }}>{task.assigned_to_role_name}</span>
              </div>
            )}
            {!task.assigned_to_name && !task.assigned_to_role_name && (
              <div>
                <span style={{ color: homeTheme.text.muted }}>Unassigned</span>
              </div>
            )}
            {task.due_date && (
              <div>
                Due: <span style={{ color: homeTheme.text.primary }}>{new Date(task.due_date).toLocaleDateString()}</span>
              </div>
            )}
            <div>
              Created: {new Date(task.created_at).toLocaleDateString()}
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          {canEdit && task.status !== 'completed' && (
            <button
              onClick={() => updateTaskStatus(task.status === 'in_progress' ? 'completed' : 'in_progress')}
              disabled={updating}
              className="px-3 py-1 rounded text-sm font-medium transition-colors"
              style={{
                backgroundColor: `${homeTheme.accents.primary}22`,
                color: homeTheme.accents.primary,
              }}
            >
              {updating ? 'Updating...' : task.status === 'in_progress' ? 'Complete' : 'Start'}
            </button>
          )}
          {canEdit && task.status === 'completed' && (
            <button
              onClick={() => updateTaskStatus('in_progress')}
              disabled={updating}
              className="px-3 py-1 rounded text-sm font-medium transition-colors"
              style={{
                backgroundColor: `${homeTheme.accents.secondary}22`,
                color: homeTheme.accents.secondary,
              }}
            >
              {updating ? 'Updating...' : 'Reopen'}
            </button>
          )}
          {canManage && (
            <button
              onClick={() => setEditingTask(true)}
              className="p-2 rounded-lg transition-colors"
              style={{
                backgroundColor: 'transparent',
                color: homeTheme.text.muted,
              }}
              title="Edit task"
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
                e.currentTarget.style.color = homeTheme.accents.primary;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
                e.currentTarget.style.color = homeTheme.text.muted;
              }}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
            </button>
          )}
          {canManage && (
            <button
              onClick={deleteTask}
              className="p-2 rounded-lg transition-colors"
              style={{
                backgroundColor: 'transparent',
                color: homeTheme.text.muted,
              }}
              title="Delete task"
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#ff000022';
                e.currentTarget.style.color = '#ff0000';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
                e.currentTarget.style.color = homeTheme.text.muted;
              }}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {editingTask && (
        <EditTaskModal
          uniId={uniId}
          task={task}
          onClose={() => setEditingTask(false)}
          onSuccess={() => {
            setEditingTask(false);
            onUpdate();
          }}
          committeeMembers={committeeMembers}
          roles={roles}
        />
      )}
    </div>
  );
};

interface CreateTaskModalProps {
  uniId: number;
  onClose: () => void;
  onSuccess: () => void;
  committeeMembers: CommitteeMember[];
  roles: Role[];
}

const CreateTaskModal = ({ uniId, onClose, onSuccess, committeeMembers, roles }: CreateTaskModalProps) => {
  const dialog = useDialog();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [assignType, setAssignType] = useState<'user' | 'role'>('user');
  const [assignedTo, setAssignedTo] = useState<number | ''>('');
  const [assignedToRole, setAssignedToRole] = useState<number | ''>('');
  const [dueDate, setDueDate] = useState('');
  const [creating, setCreating] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      await dialog.alert('Title is required');
      return;
    }

    setCreating(true);
    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        description: description.trim() || null,
        priority,
        due_date: dueDate || null,
      };

      // Add assignment based on type
      if (assignType === 'user') {
        payload.assigned_to = assignedTo || null;
      } else {
        payload.assigned_to_role = assignedToRole || null;
      }

      await committeeService.createTask(uniId, payload as Parameters<typeof committeeService.createTask>[1]);
      onSuccess();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to create task', variant: 'danger' });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div
        className="rounded-xl max-w-lg w-full p-6"
        style={{ backgroundColor: homeTheme.background.secondary }}
      >
        <h3 className="text-xl font-bold mb-4" style={{ color: homeTheme.text.primary }}>
          Create New Task
        </h3>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.primary }}>
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border outline-none"
              style={{
                backgroundColor: homeTheme.background.primary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.primary }}>
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 rounded-lg border outline-none"
              style={{
                backgroundColor: homeTheme.background.primary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.primary }}>
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high' | 'urgent')}
                className="w-full px-3 py-2 rounded-lg border outline-none"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.primary }}>
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border outline-none"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
              Assign To
            </label>

            {/* Assignment Type Toggle */}
            <div className="flex gap-4 mb-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="assignType"
                  value="user"
                  checked={assignType === 'user'}
                  onChange={(e) => setAssignType(e.target.value as 'user' | 'role')}
                  style={{ accentColor: homeTheme.accents.primary }}
                />
                <span className="text-sm" style={{ color: homeTheme.text.primary }}>
                  Individual
                </span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="assignType"
                  value="role"
                  checked={assignType === 'role'}
                  onChange={(e) => setAssignType(e.target.value as 'user' | 'role')}
                  style={{ accentColor: homeTheme.accents.primary }}
                />
                <span className="text-sm" style={{ color: homeTheme.text.primary }}>
                  Role
                </span>
              </label>
            </div>

            {/* User Assignment Dropdown */}
            {assignType === 'user' && (
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value ? parseInt(e.target.value) : '')}
                className="w-full px-3 py-2 rounded-lg border outline-none"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
              >
                <option value="">Unassigned</option>
                {committeeMembers.map((member) => (
                  <option key={member.user_id} value={member.user_id}>
                    {member.display_name} - {member.role_name}
                  </option>
                ))}
              </select>
            )}

            {/* Role Assignment Dropdown */}
            {assignType === 'role' && (
              <select
                value={assignedToRole}
                onChange={(e) => setAssignedToRole(e.target.value ? parseInt(e.target.value) : '')}
                className="w-full px-3 py-2 rounded-lg border outline-none"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
              >
                <option value="">Unassigned</option>
                {roles.map((role) => (
                  <option key={role.role_id} value={role.role_id}>
                    {role.role_name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="submit"
              disabled={creating}
              className="flex-1 px-4 py-2 rounded-lg font-medium"
              style={{
                backgroundColor: homeTheme.accents.primary,
                color: 'white',
              }}
            >
              {creating ? 'Creating...' : 'Create Task'}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={creating}
              className="px-4 py-2 rounded-lg font-medium"
              style={{
                backgroundColor: `${homeTheme.accents.primary}11`,
                color: homeTheme.text.secondary,
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface EditTaskModalProps {
  uniId: number;
  task: Task;
  onClose: () => void;
  onSuccess: () => void;
  committeeMembers: CommitteeMember[];
  roles: Role[];
}

const EditTaskModal = ({ uniId, task, onClose, onSuccess, committeeMembers, roles }: EditTaskModalProps) => {
  const dialog = useDialog();
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || '');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>(task.priority);
  const [assignType, setAssignType] = useState<'user' | 'role'>(
    task.assigned_to_role ? 'role' : 'user'
  );
  const [assignedTo, setAssignedTo] = useState<number | ''>(task.assigned_to ?? '');
  const [assignedToRole, setAssignedToRole] = useState<number | ''>(task.assigned_to_role ?? '');
  const [dueDate, setDueDate] = useState(
    task.due_date ? task.due_date.split('T')[0] : ''
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      await dialog.alert('Title is required');
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        description: description.trim() || null,
        priority,
        due_date: dueDate || null,
        assigned_to: assignType === 'user' ? (assignedTo || null) : null,
        assigned_to_role: assignType === 'role' ? (assignedToRole || null) : null,
      };
      await committeeService.updateTask(uniId, task.task_id, payload as Parameters<typeof committeeService.updateTask>[2]);
      onSuccess();
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update task', variant: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div
        className="rounded-xl max-w-lg w-full p-6"
        style={{ backgroundColor: homeTheme.background.secondary }}
      >
        <h3 className="text-xl font-bold mb-4" style={{ color: homeTheme.text.primary }}>
          Edit Task
        </h3>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.primary }}>
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border outline-none"
              style={{
                backgroundColor: homeTheme.background.primary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.primary }}>
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 rounded-lg border outline-none"
              style={{
                backgroundColor: homeTheme.background.primary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.primary }}>
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high' | 'urgent')}
                className="w-full px-3 py-2 rounded-lg border outline-none"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: homeTheme.text.primary }}>
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border outline-none"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
              Assign To
            </label>
            <div className="flex gap-4 mb-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="editAssignType"
                  value="user"
                  checked={assignType === 'user'}
                  onChange={(e) => setAssignType(e.target.value as 'user' | 'role')}
                  style={{ accentColor: homeTheme.accents.primary }}
                />
                <span className="text-sm" style={{ color: homeTheme.text.primary }}>Individual</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="editAssignType"
                  value="role"
                  checked={assignType === 'role'}
                  onChange={(e) => setAssignType(e.target.value as 'user' | 'role')}
                  style={{ accentColor: homeTheme.accents.primary }}
                />
                <span className="text-sm" style={{ color: homeTheme.text.primary }}>Role</span>
              </label>
            </div>

            {assignType === 'user' && (
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value ? parseInt(e.target.value) : '')}
                className="w-full px-3 py-2 rounded-lg border outline-none"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
              >
                <option value="">Unassigned</option>
                {committeeMembers.map((member) => (
                  <option key={member.user_id} value={member.user_id}>
                    {member.display_name} &#8211; {member.role_name}
                  </option>
                ))}
              </select>
            )}

            {assignType === 'role' && (
              <select
                value={assignedToRole}
                onChange={(e) => setAssignedToRole(e.target.value ? parseInt(e.target.value) : '')}
                className="w-full px-3 py-2 rounded-lg border outline-none"
                style={{
                  backgroundColor: homeTheme.background.primary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary,
                }}
              >
                <option value="">Unassigned</option>
                {roles.map((role) => (
                  <option key={role.role_id} value={role.role_id}>
                    {role.role_name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 px-4 py-2 rounded-lg font-medium"
              style={{
                backgroundColor: homeTheme.accents.primary,
                color: 'white',
              }}
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-lg font-medium"
              style={{
                backgroundColor: `${homeTheme.accents.primary}11`,
                color: homeTheme.text.secondary,
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default TaskManagement;
