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
import MembersPortal from './MembersPortal';
import SocietyMail from './SocietyMail';
import ContactInfoSettings from './ContactInfoSettings';
import SetupWalkthrough from './SetupWalkthrough';
import RoleSetupWizard from './RoleSetupWizard';

const CommitteeDashboard = () => {
  const { user, activeUniId } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => searchParams.get('tab') || 'members');

  // Sync activeTab when URL changes (e.g. deep-links from other tabs)
  useEffect(() => {
    const tabFromUrl = searchParams.get('tab');
    if (tabFromUrl && tabFromUrl !== activeTab) setActiveTab(tabFromUrl);
  }, [searchParams]);

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };
  const [permissions, setPermissions] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [isPresident, setIsPresident] = useState(false);
  const [isActualPresident, setIsActualPresident] = useState(false); // Track if user is actually a president (never changes)
  const [isCommitteeMember, setIsCommitteeMember] = useState(false); // Track if user has at least one role (never changes)
  const [canManageTasks, setCanManageTasks] = useState(false);
  const [canManageWelfare, setCanManageWelfare] = useState(false);
  const [canManageEvents, setCanManageEvents] = useState(false);
  const [canManageMeetings, setCanManageMeetings] = useState(false);
  const [canManageMembers, setCanManageMembers] = useState(false);
  const [linkGameServerGameIds, setLinkGameServerGameIds] = useState<(number | null)[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showPermissions, setShowPermissions] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [supportServerInvite, setSupportServerInvite] = useState<string | null>(null);
  const [inSupportServer, setInSupportServer] = useState(false);
  const [discordBannerDismissed, setDiscordBannerDismissed] = useState(
    () => localStorage.getItem('support_server_banner_dismissed') === 'true'
  );
  const [mailUnreadCount, setMailUnreadCount] = useState(0);
  const [hasContactInfo, setHasContactInfo] = useState<boolean | null>(null);
  const [contactBannerDismissed, setContactBannerDismissed] = useState(false);
  const [showWalkthrough, setShowWalkthrough] = useState(false);
  const [showRoleSetupWizard, setShowRoleSetupWizard] = useState(false);
  const [pendingTemplate, setPendingTemplate] = useState<any>(null);

  // Fetch support server invite/membership once on mount
  useEffect(() => {
    fetch('/api/dashboard', { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data) return;
        setSupportServerInvite(data.support_server_invite || null);
        setInSupportServer(!!data.in_support_server);
      })
      .catch(() => {/* non-critical */});
  }, []);

  // Fetch mail unread count + contact info status; poll unread count every 60 seconds
  useEffect(() => {
    if (!activeUniId) return;

    const fetchUnreadCount = () => {
      fetch(`/api/committee/${activeUniId}/mail/unread-count`, { credentials: 'include' })
        .then(r => r.ok ? r.json() : null)
        .then(d => { if (d) setMailUnreadCount(d.count || 0); })
        .catch(() => {/* non-critical */});
    };

    fetchUnreadCount();

    fetch(`/api/committee/${activeUniId}/page/contact`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (!d) return;
        const info = d.contact_info || {};
        setHasContactInfo(Object.values(info).some((v) => v && String(v).trim().length > 0));
      })
      .catch(() => {/* non-critical */});

    const interval = setInterval(fetchUnreadCount, 60_000);
    return () => clearInterval(interval);
  }, [activeUniId]);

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
      const hasManageMembersPerm = (permissionsData.permissions as any[]).some(
        (p: any) => p.permission_type === 'manage_members' || p.permission_type === 'admin'
      );
      setCanManageMembers(hasManageMembersPerm);
      const isAdminOrPresident = (permissionsData.permissions as any[]).some(
        (p: any) => p.permission_type === 'admin'
      ) || hasPresidentRole;
      setLinkGameServerGameIds(
        isAdminOrPresident
          ? [null]
          : (permissionsData.permissions as any[])
              .filter((p: any) => p.permission_type === 'link_game_servers')
              .map((p: any) => (p.game_id as number | null) ?? null)
      );

      const rolesWithMeta = rolesData as any; // includes isPresident field from API
      setRoles((rolesData.roles ?? []) as any[]);
      setIsCommitteeMember((rolesData.roles ?? []).length > 0);
      setIsActualPresident(rolesWithMeta.isPresident); // Set the actual president status from API

      // Show setup walkthrough for presidents who haven't completed it
      if (rolesWithMeta.isPresident && activeUniId) {
        fetch(`/api/committee/${activeUniId}/page/walkthrough-status`, { credentials: 'include' })
          .then(r => r.ok ? r.json() : null)
          .then(d => { if (d && !d.completed) setShowWalkthrough(true); })
          .catch(() => {});

        // Show role setup wizard if president has no roles set up yet
        committeeService.getRoleSetupStatus(activeUniId)
          .then(d => { if (d.show) setShowRoleSetupWizard(true); })
          .catch(() => {});
      }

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
      // Non-critical - user will see "not a committee member" state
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

  const completeWalkthrough = () => {
    setShowWalkthrough(false);
    if (activeUniId) {
      fetch(`/api/committee/${activeUniId}/page/walkthrough-complete`, { method: 'POST', credentials: 'include' }).catch(() => {});
    }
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
        canManageMembers={canManageMembers}
        mailUnreadCount={mailUnreadCount}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onStartWalkthrough={isActualPresident ? () => setShowWalkthrough(true) : undefined}
      />

      {/* Main Content */}
      <div className="pl-0 md:pl-64">
        {/* Header */}
        <div className="border-b" style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}>
          <div className="px-4 sm:px-8 py-4 sm:py-6 pt-14 md:pt-4 max-w-7xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-3xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
                  {activeTab === 'members' && 'Committee Members'}
                  {activeTab === 'members-portal' && 'Members Portal'}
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
                  {activeTab === 'mail' && 'Society Mail'}
                </h1>
                <p style={{ color: homeTheme.text.secondary }}>
                  {activeTab === 'members' && 'View and manage your committee members'}
                  {activeTab === 'members-portal' && 'Manage university members and review alumni applications'}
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
                  {activeTab === 'mail' && 'Send and receive messages between university societies'}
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

        {/* Discord support server banner */}
        {supportServerInvite && !inSupportServer && !discordBannerDismissed && (
          <div className="px-4 sm:px-8 pt-4 max-w-7xl mx-auto">
            <div
              className="flex items-center gap-4 p-4 rounded-xl"
              style={{ backgroundColor: '#5865f211', border: '1px solid #5865f244' }}
            >
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                style={{ backgroundColor: '#5865f222' }}
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="#5865f2" aria-hidden="true">
                  <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.015.043.03.056a19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>
                  Join the platform support server
                </p>
                <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                  You'll receive your committee role automatically. Connect with other committees and get platform support.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={supportServerInvite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                  style={{ backgroundColor: '#5865f2', color: '#fff' }}
                >
                  Join Server
                </a>
                <button
                  onClick={() => {
                    localStorage.setItem('support_server_banner_dismissed', 'true');
                    setDiscordBannerDismissed(true);
                  }}
                  className="p-1.5 rounded-lg"
                  style={{ color: homeTheme.text.muted, backgroundColor: `${homeTheme.accents.primary}11` }}
                  aria-label="Dismiss"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Contact info nudge banner */}
        {hasContactInfo === false && !contactBannerDismissed && isPresident && (
          <div className="px-4 sm:px-8 pt-4 max-w-7xl mx-auto">
            <div
              className="flex items-center gap-4 p-4 rounded-xl"
              style={{ backgroundColor: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)' }}
            >
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'rgba(245,158,11,0.15)' }}
              >
                <svg className="w-5 h-5" fill="none" stroke="#f59e0b" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold" style={{ color: '#f59e0b' }}>
                  Set up your contact information
                </p>
                <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                  Your university page has no contact methods. Other societies and visitors cannot reach you - add at least one contact method in Settings.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleTabChange('settings')}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                  style={{ backgroundColor: 'rgba(245,158,11,0.25)', color: '#f59e0b' }}
                >
                  Go to Settings
                </button>
                <button
                  onClick={() => setContactBannerDismissed(true)}
                  className="p-1.5 rounded-lg"
                  style={{ color: homeTheme.text.muted, backgroundColor: `${homeTheme.accents.primary}11` }}
                  aria-label="Dismiss"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Role setup wizard - shown to new presidents with no roles yet */}
        {showRoleSetupWizard && activeUniId && (
          <RoleSetupWizard
            uniId={activeUniId}
            onComplete={() => setShowRoleSetupWizard(false)}
          />
        )}

        {/* Setup walkthrough */}
        {showWalkthrough && (
          <SetupWalkthrough
            activeTab={activeTab}
            onTabChange={handleTabChange}
            onComplete={completeWalkthrough}
            onDismiss={() => setShowWalkthrough(false)}
            uniSlug={user?.uni_slug}
            userId={user?.user_id}
          />
        )}

        {/* Content */}
        <div className="px-4 sm:px-8 py-4 sm:py-8 max-w-7xl mx-auto">
          {activeTab === 'members' && <CommitteeMembers uniId={activeUniId!} isPresident={isPresident} />}
          {activeTab === 'members-portal' && <MembersPortal uniId={activeUniId!} />}
          {activeTab === 'roles' && <RolesManagement uniId={activeUniId!} isPresident={isActualPresident} isAdmin={permissions.some((p: any) => p.permission_type === 'admin')} />}
          {activeTab === 'years' && <CommitteeYearManager uniId={activeUniId!} isPresident={isActualPresident} />}
          {activeTab === 'teams' && <TeamManagement uniId={activeUniId!} selectedRoleId={isActualPresident ? selectedRoleId : null} />}
          {activeTab === 'trials' && <TrialsManagement uniId={activeUniId!} selectedRoleId={isActualPresident ? selectedRoleId : null} initialTemplate={pendingTemplate} onInitialTemplateConsumed={() => setPendingTemplate(null)} />}
          {activeTab === 'templates' && <TemplatesManagement onUseTemplate={(t) => { setPendingTemplate(t); handleTabChange('trials'); }} />}
          {activeTab === 'tasks' && <TaskManagement uniId={activeUniId!} canManage={canManageTasks} />}
          {activeTab === 'audit' && <AuditLog uniId={activeUniId!} />}
          {activeTab === 'page' && <div data-walkthrough="page-content"><UniversityPageManager uniId={activeUniId!} /></div>}
          {activeTab === 'welfare' && <WelfareTracking uniId={activeUniId!} />}
          {activeTab === 'events' && <EventsManagement uniId={activeUniId!} canManage={canManageEvents || isPresident} />}
          {activeTab === 'meetings' && <MeetingsManagement uniId={activeUniId!} canManage={canManageMeetings || isActualPresident} />}
          {activeTab === 'mail' && <SocietyMail uniId={activeUniId!} />}
          {activeTab === 'settings' && (
            <div className="space-y-6" data-walkthrough="settings-content">
              <DiscordSettings uniId={activeUniId!} isPresident={isActualPresident} linkGameServerGameIds={linkGameServerGameIds} />
              <ContactInfoSettings
                uniId={activeUniId!}
                onSaved={(info) => {
                  const hasAny = Object.values(info).some(v => v && String(v).trim().length > 0);
                  setHasContactInfo(hasAny);
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CommitteeDashboard;
