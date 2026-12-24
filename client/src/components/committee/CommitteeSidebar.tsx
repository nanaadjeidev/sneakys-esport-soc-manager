import React from 'react';
import { useNavigate } from 'react-router-dom';
import homeTheme from '../../config/homeTheme';

const HELP_TAB_ID = 'help';

interface CommitteeSidebarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  isPresident: boolean;
  isAdmin?: boolean;
  canManageWelfare?: boolean;
  canManageEvents?: boolean;
  canManageMeetings?: boolean;
  canManageMembers?: boolean;
  mailUnreadCount?: number;
  isOpen?: boolean;
  onClose?: () => void;
  onStartWalkthrough?: () => void;
}

const CommitteeSidebar = ({ activeTab, onTabChange, isPresident, isAdmin = false, canManageWelfare = false, canManageEvents = false, canManageMeetings = false, canManageMembers = false, mailUnreadCount = 0, isOpen = false, onClose, onStartWalkthrough }: CommitteeSidebarProps) => {
  const navigate = useNavigate();
  const tabs = [
    {
      id: 'members',
      label: 'Members',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      ),
    },
    {
      id: 'members-portal',
      label: 'Members Portal',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      ),
      manageMembersOnly: true,
    },
    {
      id: 'roles',
      label: 'Roles',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
        </svg>
      ),
      presidentOrAdmin: true,
    },
    {
      id: 'years',
      label: 'Committee Years',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
      presidentOnly: true,
    },
    {
      id: 'teams',
      label: 'Teams',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
        </svg>
      ),
    },
    {
      id: 'trials',
      label: 'Trials',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
        </svg>
      ),
    },
    {
      id: 'templates',
      label: 'Templates',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
        </svg>
      ),
    },
    {
      id: 'mail',
      label: 'Society Mail',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      ),
    },
    {
      id: 'tasks',
      label: 'Tasks',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
        </svg>
      ),
    },
    {
      id: 'audit',
      label: 'Audit Log',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ),
      presidentOrAdmin: true,
    },
    {
      id: 'page',
      label: 'Public Page',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
        </svg>
      ),
    },
    {
      id: 'events',
      label: 'Events',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
      eventsOnly: true,
    },
    {
      id: 'meetings',
      label: 'Meetings',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      ),
    },
    {
      id: 'welfare',
      label: 'Welfare',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
        </svg>
      ),
      welfareOnly: true,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      ),
      presidentOrAdmin: true,
    },
    {
      id: HELP_TAB_ID,
      label: 'Help',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
  ] as Array<{ id: string; label: string; icon: React.ReactNode; presidentOnly?: boolean; presidentOrAdmin?: boolean; welfareOnly?: boolean; eventsOnly?: boolean; manageMembersOnly?: boolean; disabled?: boolean }>;

  const visibleTabs = tabs.filter(tab => {
    if (tab.presidentOnly && !isPresident) return false;
    if (tab.presidentOrAdmin && !isPresident && !isAdmin) return false;
    if (tab.welfareOnly && !canManageWelfare && !isPresident && !isAdmin) return false;
    if (tab.eventsOnly && !canManageEvents && !isPresident && !isAdmin) return false;
    if (tab.manageMembersOnly && !canManageMembers && !isPresident && !isAdmin) return false;
    return true;
  });

  const handleTabClick = (tabId: string) => {
    if (tabId === HELP_TAB_ID) {
      navigate('/help');
      onClose?.();
      return;
    }
    onTabChange(tabId);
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
        className={`w-64 h-full fixed left-0 top-0 flex flex-col border-r z-50 transform transition-transform duration-300 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } md:translate-x-0`}
        style={{
          backgroundColor: homeTheme.background.secondary,
          borderColor: `${homeTheme.accents.primary}22`,
        }}
      >
      {/* Header */}
      <div className="p-6 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
        <h2 className="text-xl font-bold" style={{ color: homeTheme.text.primary }}>
          Committee Portal
        </h2>
        <p className="text-sm mt-1" style={{ color: homeTheme.text.muted }}>
          Manage your society
        </p>
      </div>

      {/* Back to Home - top of nav, prominent */}
      <div className="px-4 pt-4">
        <button
          onClick={() => navigate('/')}
          className="w-full flex items-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-sm transition-all duration-200"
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
          Back to Home
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
        {visibleTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => !tab.disabled && handleTabClick(tab.id)}
              disabled={tab.disabled}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200 text-left ${
                tab.disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
              }`}
              style={{
                backgroundColor: isActive ? `${homeTheme.accents.primary}22` : 'transparent',
                color: isActive ? homeTheme.accents.primary : homeTheme.text.secondary,
              }}
              onMouseEnter={(e) => {
                if (!isActive && !tab.disabled) {
                  e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}11`;
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }
              }}
            >
              {tab.icon}
              <span className="font-medium flex-1">{tab.label}</span>
              {tab.id === HELP_TAB_ID && (
                <svg className="w-3.5 h-3.5 shrink-0 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              )}
              {tab.id === 'mail' && mailUnreadCount > 0 && (
                <span
                  className="text-xs px-1.5 py-0.5 rounded-full font-bold shrink-0"
                  style={{ backgroundColor: homeTheme.accents.primary, color: '#fff' }}
                >
                  {mailUnreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer label */}
      <div className="p-4 border-t" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
        {isPresident && onStartWalkthrough && (
          <button
            onClick={onStartWalkthrough}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium mb-3 transition-colors"
            style={{ backgroundColor: `${homeTheme.accents.primary}11`, color: homeTheme.accents.primary }}
            onMouseEnter={e => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; }}
            onMouseLeave={e => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}11`; }}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Setup Guide
          </button>
        )}
        <p className="text-xs text-center font-medium" style={{ color: homeTheme.text.muted }}>Committee Portal</p>
        <p className="text-xs text-center mt-0.5" style={{ color: homeTheme.text.muted }}>v{__APP_VERSION__}</p>
      </div>
    </div>
    </>
  );
};

export default CommitteeSidebar;
