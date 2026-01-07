import { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import homeTheme from '../../config/homeTheme';
import CommitteeSidebar from './CommitteeSidebar';
import CommitteeMembers from './CommitteeMembers';
import RolesManagement from './RolesManagement';
import TeamManagement from './TeamManagement';
import TaskManagement from './TaskManagement';

const CommitteeDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('members');
  const [permissions, setPermissions] = useState([]);
  const [isPresident, setIsPresident] = useState(false);
  const [canManageTasks, setCanManageTasks] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showPermissions, setShowPermissions] = useState(false);

  useEffect(() => {
    if (user?.uni_id) {
      fetchPermissions();
    }
  }, [user]);

  const fetchPermissions = async () => {
    try {
      const response = await fetch(`/api/committee/${user.uni_id}/my-permissions`, {
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        setPermissions(data.permissions);

        // Check if user is president
        const hasPresidentRole = data.permissions.some(
          (p: any) => p.role_name.toLowerCase() === 'president'
        );
        setIsPresident(hasPresidentRole);

        // Check if user has manage_tasks permission
        const hasManageTasksPerm = data.permissions.some(
          (p: any) => p.permission_type === 'manage_tasks' || p.permission_type === 'admin'
        );
        setCanManageTasks(hasManageTasksPerm);
      }
    } catch (error) {
      console.error('Error fetching permissions:', error);
    } finally {
      setLoading(false);
    }
  };

  if (!user?.uni_id) {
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: homeTheme.background.primary }}>
        <div
          className="inline-block animate-spin rounded-full h-12 w-12 border-b-2"
          style={{ borderColor: homeTheme.accents.primary }}
        ></div>
      </div>
    );
  }

  if (permissions.length === 0) {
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
      {/* Sidebar */}
      <CommitteeSidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        isPresident={isPresident}
      />

      {/* Main Content */}
      <div className="pl-64">
        {/* Header */}
        <div className="border-b" style={{ borderColor: `${homeTheme.accents.primary}22`, backgroundColor: homeTheme.background.secondary }}>
          <div className="px-8 py-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
                  {activeTab === 'members' && 'Committee Members'}
                  {activeTab === 'roles' && 'Roles & Permissions'}
                  {activeTab === 'teams' && 'Team Management'}
                  {activeTab === 'tasks' && 'Task Management'}
                </h1>
                <p style={{ color: homeTheme.text.secondary }}>
                  {activeTab === 'members' && 'View and manage your committee members'}
                  {activeTab === 'roles' && 'Configure roles and permissions'}
                  {activeTab === 'teams' && 'Manage your competitive teams'}
                  {activeTab === 'tasks' && 'Assign and track tasks'}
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

            {/* Permissions Toggle */}
            <div className="mt-4">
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
                <div className="mt-3 flex flex-wrap gap-2">
                  {permissions.map((perm: any, idx: number) => (
                    <div
                      key={idx}
                      className="px-3 py-1 rounded-full text-xs font-medium"
                      style={{
                        backgroundColor: `${homeTheme.accents.primary}22`,
                        color: homeTheme.accents.primary,
                      }}
                    >
                      {perm.permission_type.replace('_', ' ')}
                      {perm.game_name && ` - ${perm.game_name}`}
                    </div>
                  ))}
                  {permissions.length === 0 && (
                    <p className="text-sm" style={{ color: homeTheme.text.muted }}>
                      No permissions assigned
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="px-8 py-8">
          {activeTab === 'members' && <CommitteeMembers uniId={user.uni_id} isPresident={isPresident} />}
          {activeTab === 'roles' && <RolesManagement uniId={user.uni_id} />}
          {activeTab === 'teams' && <TeamManagement uniId={user.uni_id} />}
          {activeTab === 'tasks' && <TaskManagement uniId={user.uni_id} canManage={canManageTasks} />}
        </div>
      </div>
    </div>
  );
};

export default CommitteeDashboard;
