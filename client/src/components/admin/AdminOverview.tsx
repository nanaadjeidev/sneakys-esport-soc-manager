import { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import homeTheme from '../../config/homeTheme';
import AddUniversityModal from './AddUniversityModal';
import ManageUsersModal from './ManageUsersModal';
import AuditLogsModal from './AuditLogsModal';
import CommitteeManagementModal from './CommitteeManagementModal';

interface Stats {
  universities: number;
  users: number;
  verifiedUsers: number;
  admins: number;
  teams: number;
  activeCommitteeMembers: number;
  premium_users?: number;
  premium_universities?: number;
}

// SVG Icon Components
const UniversityIcon = () => (
  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
  </svg>
);

const UsersIcon = () => (
  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
  </svg>
);

const VerifiedIcon = () => (
  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const AdminIcon = () => (
  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
  </svg>
);

const TeamsIcon = () => (
  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z" />
  </svg>
);

const CommitteeIcon = () => (
  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

const PremiumUserIcon = () => (
  <svg className="w-8 h-8" viewBox="0 0 20 20" fill="currentColor">
    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
  </svg>
);

const PremiumUniIcon = () => (
  <svg className="w-8 h-8" viewBox="0 0 20 20" fill="currentColor">
    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
  </svg>
);

const PlusIcon = () => (
  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
  </svg>
);

const UserManageIcon = () => (
  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
  </svg>
);

const DocumentIcon = () => (
  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
  </svg>
);

const SettingsIcon = () => (
  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);

const AdminOverview = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal states
  const [isAddUniversityOpen, setIsAddUniversityOpen] = useState(false);
  const [isManageUsersOpen, setIsManageUsersOpen] = useState(false);
  const [isAuditLogsOpen, setIsAuditLogsOpen] = useState(false);
  const [isCommitteeManagementOpen, setIsCommitteeManagementOpen] = useState(false);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const response = await fetch('/api/admin/stats', {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch stats');
      }

      const data = await response.json();
      setStats(data.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load statistics');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-7xl">
      {/* Header */}
      <div className="mb-6 sm:mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
          Admin Dashboard
        </h1>
        <p className="text-sm sm:text-base" style={{ color: homeTheme.text.secondary }}>
          Welcome back, {user?.display_name}
        </p>
      </div>

      {/* Stats Grid */}
      {isLoading ? (
        <div className="text-center py-8 sm:py-12">
          <div
            className="inline-block animate-spin rounded-full h-8 w-8 sm:h-12 sm:w-12 border-b-2"
            style={{ borderColor: homeTheme.accents.primary }}
          ></div>
        </div>
      ) : error ? (
        <div
          className="p-3 sm:p-4 rounded-lg border text-sm sm:text-base"
          style={{
            backgroundColor: `${homeTheme.accents.primary}11`,
            borderColor: `${homeTheme.accents.primary}33`,
            color: homeTheme.text.secondary,
          }}
        >
          Error: {error}
        </div>
      ) : stats ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 lg:gap-6">
          <StatCard
            title="Universities"
            value={stats.universities}
            icon={<UniversityIcon />}
            description="Total registered universities"
          />
          <StatCard
            title="Total Users"
            value={stats.users}
            icon={<UsersIcon />}
            description="All platform users"
          />
          <StatCard
            title="Verified Users"
            value={stats.verifiedUsers}
            icon={<VerifiedIcon />}
            description="Email verified users"
          />
          <StatCard
            title="Platform Admins"
            value={stats.admins}
            icon={<AdminIcon />}
            description="Super admin accounts"
          />
          <StatCard
            title="Teams"
            value={stats.teams}
            icon={<TeamsIcon />}
            description="Total esports teams"
          />
          <StatCard
            title="Committee Members"
            value={stats.activeCommitteeMembers}
            icon={<CommitteeIcon />}
            description="Active committee positions"
          />
          <StatCard
            title="Premium Users"
            value={stats.premium_users ?? 0}
            icon={<PremiumUserIcon />}
            description="Users with premium access"
          />
          <StatCard
            title="Premium Universities"
            value={stats.premium_universities ?? 0}
            icon={<PremiumUniIcon />}
            description="Universities with premium"
          />
        </div>
      ) : null}

      {/* Quick Actions */}
      <div className="mt-8 sm:mt-12">
        <h2 className="text-xl sm:text-2xl font-bold mb-3 sm:mb-4" style={{ color: homeTheme.text.primary }}>
          Quick Actions
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
          <QuickActionCard
            title="Add University"
            description="Register a new university on the platform"
            icon={<PlusIcon />}
            onClick={() => setIsAddUniversityOpen(true)}
          />
          <QuickActionCard
            title="Manage Users"
            description="View and manage platform users"
            icon={<UserManageIcon />}
            onClick={() => setIsManageUsersOpen(true)}
          />
          <QuickActionCard
            title="View Audit Logs"
            description="Review recent admin actions"
            icon={<DocumentIcon />}
            onClick={() => setIsAuditLogsOpen(true)}
          />
          <QuickActionCard
            title="Committee Management"
            description="End committee terms and manage roles"
            icon={<SettingsIcon />}
            onClick={() => setIsCommitteeManagementOpen(true)}
          />
        </div>
      </div>

      {/* Modals */}
      <AddUniversityModal
        isOpen={isAddUniversityOpen}
        onClose={() => setIsAddUniversityOpen(false)}
        onSuccess={() => {
          fetchStats(); // Refresh stats when a new university is added
        }}
      />
      <ManageUsersModal
        isOpen={isManageUsersOpen}
        onClose={() => setIsManageUsersOpen(false)}
      />
      <AuditLogsModal
        isOpen={isAuditLogsOpen}
        onClose={() => setIsAuditLogsOpen(false)}
      />
      <CommitteeManagementModal
        isOpen={isCommitteeManagementOpen}
        onClose={() => setIsCommitteeManagementOpen(false)}
      />
    </div>
  );
};

interface StatCardProps {
  title: string;
  value: number;
  icon: React.ReactNode;
  description: string;
}

const StatCard = ({ title, value, icon, description }: StatCardProps) => {
  return (
    <div
      className="p-4 sm:p-6 rounded-xl border"
      style={{
        backgroundColor: homeTheme.background.secondary,
        borderColor: `${homeTheme.accents.primary}22`,
      }}
    >
      <div className="flex items-start justify-between mb-3 sm:mb-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs sm:text-sm mb-1 truncate" style={{ color: homeTheme.text.muted }}>
            {title}
          </p>
          <p className="text-2xl sm:text-3xl font-bold" style={{ color: homeTheme.accents.primary }}>
            {value.toLocaleString()}
          </p>
        </div>
        <div className="flex-shrink-0 ml-2" style={{ color: homeTheme.accents.primary }}>{icon}</div>
      </div>
      <p className="text-xs" style={{ color: homeTheme.text.secondary }}>
        {description}
      </p>
    </div>
  );
};

interface QuickActionCardProps {
  title: string;
  description: string;
  icon: React.ReactNode;
  onClick: () => void;
}

const QuickActionCard = ({ title, description, icon, onClick }: QuickActionCardProps) => {
  return (
    <button
      onClick={onClick}
      className="p-3 sm:p-4 rounded-xl border text-left transition-all duration-200 hover:scale-102"
      style={{
        backgroundColor: homeTheme.background.secondary,
        borderColor: `${homeTheme.accents.primary}22`,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = `${homeTheme.accents.primary}66`;
        e.currentTarget.style.backgroundColor = `${homeTheme.background.secondary}dd`;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = `${homeTheme.accents.primary}22`;
        e.currentTarget.style.backgroundColor = homeTheme.background.secondary;
      }}
    >
      <div className="flex items-start gap-3 sm:gap-4">
        <div className="flex-shrink-0" style={{ color: homeTheme.accents.primary }}>{icon}</div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold mb-1 text-sm sm:text-base" style={{ color: homeTheme.text.primary }}>
            {title}
          </h3>
          <p className="text-xs sm:text-sm" style={{ color: homeTheme.text.secondary }}>
            {description}
          </p>
        </div>
      </div>
    </button>
  );
};

export default AdminOverview;
