import { useNavigate, useLocation } from 'react-router-dom';
import homeTheme from '../../../config/homeTheme';

interface AdminSidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

// SVG Icon Components
const OverviewIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
  </svg>
);

const UniversitiesIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
  </svg>
);

const UsersIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
  </svg>
);

const TeamsIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
  </svg>
);

const CommitteeIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

const AuditLogsIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
  </svg>
);

const ReportsIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 21V4m0 0l9-1 9 1v12l-9-1-9 1" />
  </svg>
);

const ServerLogsIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
  </svg>
);

const BackupsIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M4 7v10c0 1.1.9 2 2 2h12a2 2 0 002-2V7M4 7h16M4 7l2-3h8l2 3" />
  </svg>
);

const ServerStatsIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M9 3H5a2 2 0 00-2 2v4m6-6h10a2 2 0 012 2v4M9 3v18m0 0h10a2 2 0 002-2V9M9 21H5a2 2 0 01-2-2V9m0 0h18" />
  </svg>
);

const TemplatesIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6M5 8h14M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1z" />
  </svg>
);

const AdminSidebar = ({ isOpen = false, onClose }: AdminSidebarProps) => {
  const navigate = useNavigate();
  const location = useLocation();

  const menuItems = [
    { path: '/admin', label: 'Overview', icon: <OverviewIcon /> },
    { path: '/admin/universities', label: 'Universities', icon: <UniversitiesIcon /> },
    { path: '/admin/users', label: 'Users', icon: <UsersIcon /> },
    { path: '/admin/teams', label: 'Teams', icon: <TeamsIcon /> },
    { path: '/admin/committee', label: 'Committee', icon: <CommitteeIcon /> },
    { path: '/admin/reports', label: 'Reports', icon: <ReportsIcon /> },
    { path: '/admin/templates', label: 'Templates', icon: <TemplatesIcon /> },
    { path: '/admin/audit-logs', label: 'Audit Logs', icon: <AuditLogsIcon /> },
    { path: '/admin/server-logs', label: 'Server Logs', icon: <ServerLogsIcon /> },
    { path: '/admin/server-stats', label: 'Server Stats', icon: <ServerStatsIcon /> },
    { path: '/admin/backups', label: 'Backups', icon: <BackupsIcon /> },
  ];

  const isActive = (path: string) => {
    if (path === '/admin') {
      return location.pathname === '/admin';
    }
    return location.pathname.startsWith(path);
  };

  const handleNavClick = (path: string) => {
    navigate(path);
    onClose?.();
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={onClose}
        />
      )}
      <div
        className={`w-64 h-screen fixed left-0 top-0 border-r overflow-y-auto flex flex-col z-50 transform transition-transform duration-300 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } md:translate-x-0`}
        style={{
          backgroundColor: homeTheme.background.secondary,
          borderColor: `${homeTheme.accents.primary}22`,
        }}
      >
      {/* Header */}
      <div className="flex-shrink-0 p-4 sm:p-6 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
        <div
          className="flex items-center gap-3 cursor-pointer"
          onClick={() => handleNavClick('/')}
        >
          <div
            className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{
              background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
            }}
          >
            <span className="text-white font-bold text-lg sm:text-xl">A</span>
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold truncate" style={{ color: homeTheme.text.primary }}>
              Admin Panel
            </h2>
            <p className="text-xs truncate" style={{ color: homeTheme.text.muted }}>
              Platform Management
            </p>
          </div>
        </div>
      </div>

      {/* Back to Site — prominent, top of nav */}
      <div className="px-3 sm:px-4 pt-3 sm:pt-4">
        <button
          onClick={() => handleNavClick('/')}
          className="w-full flex items-center gap-2 px-3 sm:px-4 py-2.5 rounded-lg font-semibold text-sm transition-all duration-200"
          style={{
            backgroundColor: `${homeTheme.accents.primary}22`,
            color: homeTheme.accents.primary,
            border: `1px solid ${homeTheme.accents.primary}44`,
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}33`;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
          }}
        >
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Back to Site
        </button>
      </div>

      {/* Menu Items */}
      <nav className="flex-1 p-3 sm:p-4 overflow-y-auto">
        {menuItems.map((item) => (
          <button
            key={item.path}
            onClick={() => handleNavClick(item.path)}
            className="w-full flex items-center gap-3 px-3 sm:px-4 py-2 sm:py-3 rounded-lg mb-2 transition-all duration-200"
            style={{
              backgroundColor: isActive(item.path)
                ? `${homeTheme.accents.primary}22`
                : 'transparent',
              color: isActive(item.path)
                ? homeTheme.accents.primary
                : homeTheme.text.secondary,
            }}
            onMouseEnter={(e) => {
              if (!isActive(item.path)) {
                e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}11`;
              }
            }}
            onMouseLeave={(e) => {
              if (!isActive(item.path)) {
                e.currentTarget.style.backgroundColor = 'transparent';
              }
            }}
          >
            {item.icon}
            <span className="font-medium text-sm sm:text-base">{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Footer label */}
      <div className="flex-shrink-0 p-3 sm:p-4 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
        <p className="text-xs text-center font-medium" style={{ color: homeTheme.text.muted }}>Admin Panel</p>
        <p className="text-xs text-center mt-0.5" style={{ color: homeTheme.text.muted }}>v{__APP_VERSION__}</p>
      </div>
    </div>
    </>
  );
};

export default AdminSidebar;
