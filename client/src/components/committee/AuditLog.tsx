import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import * as committeeService from '../../services/committeeService';

interface AuditLogEntry {
  log_id: number;
  action_type: string;
  target_type: string | null;
  target_id: number | null;
  details: any;
  created_at: string;
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  target_username: string | null;
  target_display_name: string | null;
}

interface AuditLogProps {
  uniId: number;
}

const AuditLog = ({ uniId }: AuditLogProps) => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const limit = 50;

  useEffect(() => {
    fetchLogs();
  }, [uniId, offset]);

  const fetchLogs = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await committeeService.getAuditLog(uniId, limit, offset);
      setLogs(data.logs);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit log');
    } finally {
      setIsLoading(false);
    }
  };

  const formatAction = (actionType: string) => {
    return actionType
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };

  const getActionDescription = (log: AuditLogEntry) => {
    switch (log.action_type) {
      case 'add_player':
        return `Added ${log.details.player_display_name || 'player'} to ${log.details.game_name || ''} team "${log.details.team_name || log.details.team_id}"${log.details.player_role ? ` as ${log.details.player_role}` : ''}`;
      case 'remove_player':
        return `Removed ${log.details.player_display_name || 'player'} from ${log.details.game_name || ''} team "${log.details.team_name || log.details.team_id}"`;
      case 'set_captain':
        return log.details.captain_user_id
          ? `Set ${log.details.captain_display_name || 'captain'} as captain of ${log.details.game_name || ''} team "${log.details.team_name || log.details.team_id}"`
          : `Removed captain from ${log.details.game_name || ''} team "${log.details.team_name || log.details.team_id}"`;
      case 'update_player_role':
        return `Updated ${log.details.player_display_name || 'player'}'s role to ${log.details.player_role || 'none'} in ${log.details.game_name || ''} team "${log.details.team_name || log.details.team_id}"`;
      case 'update_team':
        return `Renamed ${log.details.game_name || ''} team from "${log.details.old_team_name}" to "${log.details.new_team_name}"`;
      case 'add_member':
        return `Added ${log.target_display_name || 'user'} to committee`;
      case 'remove_member':
        return `Removed ${log.target_display_name || 'user'} from committee`;
      case 'assign_role':
        return `Assigned ${log.details.role_name || 'role'} to ${log.target_display_name || 'user'}`;
      case 'remove_role_assignment':
        return `Removed ${log.details.role_name || 'role'} from ${log.target_display_name || 'user'}`;
      case 'add_permission':
        return `Added ${log.details.permission_type}${log.details.game_name ? ` (${log.details.game_name})` : ''} permission to ${log.details.role_name || 'role'}`;
      case 'remove_permission':
        return `Removed ${log.details.permission_type}${log.details.game_name ? ` (${log.details.game_name})` : ''} permission from ${log.details.role_name || 'role'}`;
      case 'create_task':
        const assignmentInfo = log.details.assigned_to_role_name
          ? ` assigned to ${log.details.assigned_to_role_name} role`
          : log.details.assigned_to ? ' assigned to user' : '';
        return `Created task "${log.details.title}"${log.details.priority ? ` (${log.details.priority} priority)` : ''}${assignmentInfo}`;
      case 'update_task':
        return `Updated task${log.details.updated_fields ? `: ${log.details.updated_fields.join(', ')}` : ''}${log.details.new_status ? ` (status: ${log.details.new_status})` : ''}`;
      case 'delete_task':
        return `Deleted task "${log.details.title}"${log.details.status ? ` (was ${log.details.status})` : ''}`;
      default:
        return formatAction(log.action_type);
    }
  };

  const hasNextPage = offset + limit < total;
  const hasPrevPage = offset > 0;

  if (isLoading && logs.length === 0) {
    return (
      <div className="text-center py-12">
        <div
          className="inline-block animate-spin rounded-full h-8 w-8 border-b-2"
          style={{ borderColor: homeTheme.accents.primary }}
        ></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="border border-red-500 bg-red-500/10 rounded p-3 flex gap-2 text-red-400 text-sm">
        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        </svg>
        <span>{error}</span>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
          Audit Log
        </h2>
        <p className="text-sm mt-1" style={{ color: homeTheme.text.secondary }}>
          Track all administrative actions taken by committee members
        </p>
        <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
          Total entries: {total}
        </p>
      </div>

      {/* Log Entries */}
      {logs.length === 0 ? (
        <div className="text-center py-12">
          <p style={{ color: homeTheme.text.muted }}>No audit log entries yet</p>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {logs.map((log) => (
              <div
                key={log.log_id}
                className="p-4 rounded-lg border"
                style={{
                  backgroundColor: homeTheme.background.secondary,
                  borderColor: `${homeTheme.accents.primary}22`,
                }}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <div>
                        <p className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                          {log.display_name}
                          <span className="text-xs ml-2" style={{ color: homeTheme.text.muted }}>
                            @{log.username}
                          </span>
                        </p>
                      </div>
                      <span
                        className="text-xs px-2 py-1 rounded"
                        style={{
                          backgroundColor: `${homeTheme.accents.primary}11`,
                          color: homeTheme.accents.primary,
                        }}
                      >
                        {formatAction(log.action_type)}
                      </span>
                    </div>
                    <p className="text-sm mb-1" style={{ color: homeTheme.text.secondary }}>
                      {getActionDescription(log)}
                    </p>
                    <p className="text-xs" style={{ color: homeTheme.text.muted }}>
                      {formatDate(log.created_at)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {(hasPrevPage || hasNextPage) && (
            <div className="flex items-center justify-between mt-6">
              <button
                onClick={() => setOffset(Math.max(0, offset - limit))}
                disabled={!hasPrevPage}
                className="px-4 py-2 rounded-lg text-sm font-medium transition-all disabled:opacity-50"
                style={{
                  backgroundColor: `${homeTheme.accents.primary}22`,
                  color: homeTheme.accents.primary,
                }}
              >
                Previous
              </button>
              <span className="text-sm" style={{ color: homeTheme.text.secondary }}>
                Showing {offset + 1} - {Math.min(offset + limit, total)} of {total}
              </span>
              <button
                onClick={() => setOffset(offset + limit)}
                disabled={!hasNextPage}
                className="px-4 py-2 rounded-lg text-sm font-medium transition-all disabled:opacity-50"
                style={{
                  backgroundColor: `${homeTheme.accents.primary}22`,
                  color: homeTheme.accents.primary,
                }}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default AuditLog;
