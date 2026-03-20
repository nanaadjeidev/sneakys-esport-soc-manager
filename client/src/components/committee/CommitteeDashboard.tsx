import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import homeTheme from '../../config/homeTheme';
import * as committeeService from '../../services/committeeService';
import CommitteeSidebar from './CommitteeSidebar';
import CommitteeMembers from './CommitteeMembers';
import RolesManagement from './RolesManagement';
import TeamManagement from './TeamManagement';
import TrialsManagement from './TrialsManagement';
import TemplatesManagement from './TemplatesManagement';
import TaskManagement from './TaskManagement';
import AuditLog from './AuditLog';
import DiscordSettings from './DiscordSettings';
import UniversityPageManager from './UniversityPageManager';
import WelfareTracking from './WelfareTracking';
import EventsManagement from './EventsManagement';
import MeetingsManagement from './MeetingsManagement';
import CommitteeYearManager from './CommitteeYearManager';

const CommitteeDashboard = () => {
  const { user, activeUniId } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => searchParams.get('tab') || 'members');

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };
  const [permissions, setPermissions] = useState([]);
  const [roles, setRoles] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [isPresident, setIsPresident] = useState(false);
  const [isActualPresident, setIsActualPresident] = useState(false); // Track if user is actually a president (never changes)
  const [isCommitteeMember, setIsCommitteeMember] = useState(false); // Track if user has at least one role (never changes)
  const [canManageTasks, setCanManageTasks] = useState(false);
  const [canManageWelfare, setCanManageWelfare] = useState(false);
  const [canManageEvents, setCanManageEvents] = useState(false);
  const [canManageMeetings, setCanManageMeetings] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [showPermissions, setShowPermissions] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (activeUniId) {
      // Reset state when university changes to prevent stale data flash
      setIsLoading(true);
      setIsCommitteeMember(false);
      setIsPresident(false);
      setIsActualPresident(false);
      setRoles([]);
      setPermissions([]);
      setSelectedRoleId(null);
      fetchPermissionsAndRoles();
    }
  }, [activeUniId]);

  // Update permissions when role view changes or roles load
  useEffect(() => {
    if (roles.length > 0) {
      updatePermissionsForRole();
    }
  }, [selectedRoleId, roles, isActualPresident]);

  const fetchPermissionsAndRoles = async () => {
    try {
      const [permissionsData, rolesData] = await Promise.all([
        committeeService.getMyPermissions(activeUniId!),
        committeeService.getMyRoles(activeUniId!),
      ]);

      // Note: Initial permissions will be overwritten by updatePermissionsForRole
      // which is called in the useEffect that depends on roles
      setPermissions((permissionsData.permissions ?? []) as any[]);

      // isCommitteeMember is set later from the roles response (which doesn't
      // require permissions to be configured, unlike the permissions JOIN)

      // Check if user is president (set both states initially)
      const hasPresidentRole = (permissionsData.permissions as any[]).some(
        (p: any) => p.role_name?.toLowerCase() === 'president'
      );
      setIsPresident(hasPresidentRole);
      setIsActualPresident(hasPresidentRole); // This never changes after initial load

      // Check if user has manage_tasks permission
      const hasManageTasksPerm = (permissionsData.permissions as any[]).some(
        (p: any) => p.permission_type === 'manage_tasks' || p.permission_type === 'admin'
      );
      setCanManageTasks(hasManageTasksPerm);
      const hasManageWelfarePerm = (permissionsData.permissions as any[]).some(
        (p: any) => p.permission_type === 'manage_welfare' || p.permission_type === 'admin'
      );
      setCanManageWelfare(hasManageWelfarePerm);
      const hasManageEventsPerm = (permissionsData.permissions as any[]).some(
        (p: any) => p.permission_type === 'manage_events' || p.permission_type === 'admin'
      );
      setCanManageEvents(hasManageEventsPerm);
      const hasManageMeetingsPerm = (permissionsData.permissions as any[]).some(
        (p: any) => p.permission_type === 'manage_meetings' || p.permission_type === 'admin'
      );
      setCanManageMeetings(hasManageMeetingsPerm);

      const rolesWithMeta = rolesData as any; // includes isPresident field from API
      setRoles((rolesData.roles ?? []) as any[]);
      setIsCommitteeMember((rolesData.roles ?? []).length > 0);
      setIsActualPresident(rolesWithMeta.isPresident); // Set the actual president status from API

      // Set default role view for all users with roles
      if ((rolesData.roles ?? []).length > 0) {
        // Check if there's a saved role view
        const savedRoleId = localStorage.getItem(`committee_view_role_${activeUniId}`);
        if (savedRoleId && rolesData.roles.some((r: any) => r.role_id === parseInt(savedRoleId))) {
          setSelectedRoleId(parseInt(savedRoleId));
        } else {
          // For presidents, default to President role
          if (rolesWithMeta.isPresident) {
            const presidentRole = rolesData.roles.find((r: any) => r.role_name.toLowerCase() === 'president');
            if (presidentRole) {
              setSelectedRoleId(presidentRole.role_id);
            } else {
              // Fallback to first role if president role not found
              setSelectedRoleId(rolesData.roles[0].role_id);
            }
          } else {
            // For non-presidents, default to first role
            setSelectedRoleId(rolesData.roles[0].role_id);
          }
        }
      }
    } catch {
      // Non-critical — user will see "not a committee member" state
    } finally {
      setIsLoading(false);
    }
  };

  const updatePermissionsForRole = () => {
    if (isActualPresident && selectedRoleId) {
      // Presidents can switch between role views
      const selectedRole = roles.find((r: any) => r.role_id === selectedRoleId);
      if (selectedRole) {
        const selectedRolePerms: any[] = selectedRole.permissions ?? [];
        setPermissions(selectedRolePerms);
        setIsPresident(selectedRole.role_name.toLowerCase() === 'president');
        // Don't update isActualPresident here - it should never change
        const hasManageTasksPerm = selectedRolePerms.some(
          (p: any) => p.permission_type === 'manage_tasks' || p.permission_type === 'admin'
        );
        setCanManageTasks(hasManageTasksPerm);
        setCanManageWelfare(selectedRolePerms.some(
          (p: any) => p.permission_type === 'manage_welfare' || p.permission_type === 'admin'
        ));
        setCanManageEvents(selectedRolePerms.some(
          (p: any) => p.permission_type === 'manage_events' || p.permission_type === 'admin'
        ));
        setCanManageMeetings(selectedRolePerms.some(
          (p: any) => p.permission_type === 'manage_meetings' || p.permission_type === 'admin'
        ));
      }
    } else {
      // Non-presidents get combined permissions from all their roles
      const allPermissions = roles.flatMap((r: any) => r.permissions ?? []);

      // Remove duplicates based on permission_id
      const uniquePermissions = Array.from(
        new Map(allPermissions.map((p: any) => [p.permission_id || `${p.permission_type}-${p.game_id}`, p])).values()
      );

      setPermissions(uniquePermissions);

      const hasManageTasksPerm = uniquePermissions.some(
        (p: any) => p.permission_type === 'manage_tasks' || p.permission_type === 'admin'
      );
      setCanManageTasks(hasManageTasksPerm);
      setCanManageWelfare(uniquePermissions.some(
        (p: any) => p.permission_type === 'manage_welfare' || p.permission_type === 'admin'
      ));
      setCanManageEvents(uniquePermissions.some(
        (p: any) => p.permission_type === 'manage_events' || p.permission_type === 'admin'
      ));
      setCanManageMeetings(uniquePermissions.some(
        (p: any) => p.permission_type === 'manage_meetings' || p.permission_type === 'admin'
      ));
    }
  };

  const handleRoleViewChange = (roleId: string) => {
    const newRoleId = parseInt(roleId);
    setSelectedRoleId(newRoleId);

    // Save to localStorage
    localStorage.setItem(`committee_view_role_${activeUniId}`, newRoleId.toString());
  };

  const resetToPresidentView = () => {
    const presidentRole = roles.find((r: any) => r.role_name.toLowerCase() === 'president');
    if (presidentRole) {
      setSelectedRoleId(presidentRole.role_id);
      localStorage.setItem(`committee_view_role_${activeUniId}`, presidentRole.role_id.toString());
    }
  };

  if (!user?.verified) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4" style={{ backgroundColor: homeTheme.background.primary }}>
        <div className="text-center max-w-sm">
          <div className="w-14 h-14 mx-auto mb-5 rounded-full flex items-center justify-center" style={{ backgroundColor: `${homeTheme.accents.primary}22` }}>
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.accents.primary }}>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold mb-3" style={{ color: homeTheme.text.primary }}>
            Verification Required
          </h2>
          <p className="mb-6 text-sm leading-relaxed" style={{ color: homeTheme.text.secondary }}>
            Verify your university email address to access the committee portal.
          </p>
          <a
            href="/settings"
            className="inline-block px-6 py-3 rounded-xl font-semibold text-sm text-white"
            style={{ background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})` }}
          >
            Go to Settings to Verify
          </a>
        </div>
      </div>
    );
  }

  if (!activeUniId) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-4" style={{ color: homeTheme.text.primary }}>
            No University Association
          </h2>
          <p style={{ color: homeTheme.text.secondary }}>
            You need to be verified and associated with a university to access the committee portal.
          </p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <div
          className="inline-block animate-spin rounded-full h-12 w-12 border-b-2"
          style={{ borderColor: homeTheme.accents.primary }}
        ></div>
      </div>
    );
  }

  if (!isCommitteeMember) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <div className="text-center max-w-md">
          <div
            className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4"
            style={{ backgroundColor: `${homeTheme.accents.primary}22` }}
          >
            <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: homeTheme.accents.primary }}>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold mb-4" style={{ color: homeTheme.text.primary }}>
            Not a Committee Member
          </h2>
          <p style={{ color: homeTheme.text.secondary }}>
            You don't have any committee roles at your university. Contact your society president to be added to the committee.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: homeTheme.background.primary }}>
      {/* Mobile hamburger button */}
      <button
        className="md:hidden fixed top-4 left-4 z-30 p-2 rounded-lg"
        style={{ backgroundColor: homeTheme.background.secondary, color: homeTheme.text.primary }}
        onClick={() => setSidebarOpen(true)}
      >
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {/* Sidebar */}
      <CommitteeSidebar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        isPresident={isPresident}
        isAdmin={permissions.some((p: any) => p.permission_type === 'admin')}
        canManageWelfare={canManageWelfare}
        canManageEvents={canManageEvents}
        canManageMeetings={canManageMeetings}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Content */}
      <div className="pl-0 md:pl-64">
        {/* Header */}
        <div className="border-b" style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}>
          <div className="px-4 sm:px-8 py-4 sm:py-6 pt-14 md:pt-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-3xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
                  {activeTab === 'members' && 'Committee Members'}
                  {activeTab === 'roles' && 'Roles & Permissions'}
                  {activeTab === 'years' && 'Committee Years'}
                  {activeTab === 'teams' && 'Team Management'}
                  {activeTab === 'trials' && 'Trials Management'}
                  {activeTab === 'templates' && 'Trial Templates'}
                  {activeTab === 'tasks' && 'Task Management'}
                  {activeTab === 'page' && 'Public Page'}
                  {activeTab === 'settings' && 'Settings'}
                  {activeTab === 'welfare' && 'Welfare Tracking'}
                  {activeTab === 'events' && 'Events Management'}
                  {activeTab === 'meetings' && 'Meetings'}
                </h1>
                <p style={{ color: homeTheme.text.secondary }}>
                  {activeTab === 'members' && 'View and manage your committee members'}
                  {activeTab === 'roles' && 'Configure roles and permissions'}
                  {activeTab === 'years' && 'Manage committee cohort years and perform handovers'}
                  {activeTab === 'teams' && 'Manage your competitive teams'}
                  {activeTab === 'trials' && 'Manage player trials and sign-ups'}
                  {activeTab === 'templates' && 'Browse, create, and manage trial templates'}
                  {activeTab === 'tasks' && 'Assign and track tasks'}
                  {activeTab === 'page' && 'Customise your public university profile page'}
                  {activeTab === 'settings' && 'Manage university integrations'}
                  {activeTab === 'welfare' && 'Track and manage member welfare concerns'}
                  {activeTab === 'events' && 'Create and manage university events, RSVPs, and reminders'}
                  {activeTab === 'meetings' && 'Schedule meetings, track attendance, and share notes'}
                </p>
              </div>
              {isPresident && (
                <div
                  className="px-4 py-2 rounded-lg"
                  style={{
                    backgroundColor: `${homeTheme.accents.secondary}22`,
                    color: homeTheme.accents.secondary,
                  }}
                >
                  <span className="text-sm font-semibold">President</span>
                </div>
              )}
            </div>

            {/* Role View Selector and Permissions */}
            <div className="mt-4 space-y-3">
              {/* Display user's roles */}
              {roles.length > 1 && !isActualPresident && (
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                    Your roles:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {roles.map((role: any) => (
                      <span
                        key={role.role_id}
                        className="text-xs px-3 py-1 rounded-full"
                        style={{
                          backgroundColor: `${homeTheme.accents.primary}22`,
                          color: homeTheme.accents.primary,
                        }}
                      >
                        {role.role_name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Role View Selector - Only for Presidents */}
              {isActualPresident && roles.length > 0 && selectedRoleId && (
                <div className="flex items-center gap-3">
                  <label className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                    View as:
                  </label>
                  <select
                    value={selectedRoleId}
                    onChange={(e) => handleRoleViewChange(e.target.value)}
                    className="px-4 py-2 rounded-lg border outline-none"
                    style={{
                      backgroundColor: homeTheme.background.primary,
                      borderColor: `${homeTheme.accents.primary}33`,
                      color: homeTheme.text.primary,
                    }}
                  >
                    {roles.map((role: any) => (
                      <option key={role.role_id} value={role.role_id}>
                        {role.role_name}
                      </option>
                    ))}
                  </select>
                  {!isPresident && (
                    <button
                      onClick={resetToPresidentView}
                      className="text-xs px-3 py-1 rounded-lg font-medium transition-colors"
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
                      Back to President
                    </button>
                  )}
                </div>
              )}

              {/* No Permissions Warning */}
              {permissions.length === 0 && (
                <div className="p-4 rounded-lg" style={{ backgroundColor: `${homeTheme.accents.secondary}11`, border: `1px solid ${homeTheme.accents.secondary}33` }}>
                  <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
                    This role has no permissions assigned. You won't be able to perform any actions while viewing as this role.
                  </p>
                </div>
              )}

              {/* Permissions Toggle */}
              <div>
                <button
                  onClick={() => setShowPermissions(!showPermissions)}
                  className="text-sm px-3 py-1 rounded-lg transition-colors"
                  style={{
                    backgroundColor: `${homeTheme.accents.primary}11`,
                    color: homeTheme.accents.primary,
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}11`;
                  }}
                >
                  {showPermissions ? 'Hide Permissions' : 'Show Permissions'}
                </button>

                {showPermissions && (
                  <div className="mt-3">
                    {permissions.some((p: any) => p.permission_type === 'admin') && (
                      <div className="mb-3 p-3 rounded-lg" style={{ backgroundColor: `${homeTheme.accents.secondary}11`, border: `1px solid ${homeTheme.accents.secondary}33` }}>
                        <p className="text-sm font-semibold mb-1" style={{ color: homeTheme.accents.secondary }}>
                          Admin Access
                        </p>
                        <p className="text-xs" style={{ color: homeTheme.text.secondary }}>
                          This role has admin permission, which grants full access to all features and permissions.
                        </p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {(() => {
                        // If admin permission exists, only show that one
                        const hasAdmin = permissions.some((p: any) => p.permission_type === 'admin');
                        const permsToShow = hasAdmin
                          ? permissions.filter((p: any) => p.permission_type === 'admin')
                          : permissions;

                        return permsToShow.map((perm: any, idx: number) => (
                          <div
                            key={idx}
                            className="px-3 py-1 rounded-full text-xs font-medium"
                            style={{
                              backgroundColor: perm.permission_type === 'admin'
                                ? `${homeTheme.accents.secondary}22`
                                : `${homeTheme.accents.primary}22`,
                              color: perm.permission_type === 'admin'
                                ? homeTheme.accents.secondary
                                : homeTheme.accents.primary,
                            }}
                          >
                            {perm.permission_type.replace('_', ' ')}
                            {perm.game_name && ` - ${perm.game_name}`}
                          </div>
                        ));
                      })()}
                      {permissions.length === 0 && (
                        <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                          No permissions assigned to this role
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="px-4 sm:px-8 py-4 sm:py-8">
          {activeTab === 'members' && <CommitteeMembers uniId={activeUniId!} isPresident={isPresident} />}
          {activeTab === 'roles' && <RolesManagement uniId={activeUniId!} isPresident={isActualPresident} />}
          {activeTab === 'years' && <CommitteeYearManager uniId={activeUniId!} isPresident={isActualPresident} />}
          {activeTab === 'teams' && <TeamManagement uniId={activeUniId!} selectedRoleId={selectedRoleId} />}
          {activeTab === 'trials' && <TrialsManagement uniId={activeUniId!} selectedRoleId={selectedRoleId} />}
          {activeTab === 'templates' && <TemplatesManagement />}
          {activeTab === 'tasks' && <TaskManagement uniId={activeUniId!} canManage={canManageTasks} />}
          {activeTab === 'audit' && <AuditLog uniId={activeUniId!} />}
          {activeTab === 'page' && <UniversityPageManager uniId={activeUniId!} />}
          {activeTab === 'settings' && <DiscordSettings uniId={activeUniId!} isPresident={isActualPresident} />}
          {activeTab === 'welfare' && <WelfareTracking uniId={activeUniId!} />}
          {activeTab === 'events' && <EventsManagement uniId={activeUniId!} canManage={canManageEvents || isPresident} />}
          {activeTab === 'meetings' && <MeetingsManagement uniId={activeUniId!} canManage={canManageMeetings || isActualPresident} />}
        </div>
      </div>
    </div>
  );
};

export default CommitteeDashboard;
