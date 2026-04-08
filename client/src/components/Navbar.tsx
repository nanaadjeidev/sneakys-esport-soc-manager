import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import homeTheme from '../config/homeTheme';
import * as notificationsService from '../services/notificationsService';
import type { Notification } from '../services/notificationsService';
import { getMyPermissions } from '../services/committeeService';

const Navbar: React.FC = () => {
  const navigate = useNavigate();
  const { user, activeUniId, isAuthenticated, isPlatformAdmin, login, logout } = useAuth();
  const { mode, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState<boolean>(false);
  const [showDropdown, setShowDropdown] = useState<boolean>(false);
  const [showMobileMenu, setShowMobileMenu] = useState<boolean>(false);
  const [isCommitteeMember, setIsCommitteeMember] = useState<boolean>(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [showNotifDropdown, setShowNotifDropdown] = useState<boolean>(false);
  const [recentNotifs, setRecentNotifs] = useState<Notification[]>([]);
  const [committeeAddedNotif, setCommitteeAddedNotif] = useState<Notification | null>(null);
  const navRef = useRef<HTMLElement>(null);

  // Track navbar height (including unverified banner) as a CSS variable so pages
  // can use padding-top: var(--navbar-height) instead of hardcoded values.
  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    const update = () =>
      document.documentElement.style.setProperty('--navbar-height', `${el.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Add scroll effect
  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Check committee status, and surface any unread committee_added notification
  useEffect(() => {
    const checkCommitteeStatus = async () => {
      if (!activeUniId || !isAuthenticated) {
        setIsCommitteeMember(false);
        return;
      }

      try {
        const data = await getMyPermissions(activeUniId);
        const isMember = (data.permissions?.length ?? 0) > 0 || (data as any).is_president === true;
        setIsCommitteeMember(isMember);

        // If newly a committee member, look for an unread committee_added notification
        if (isMember) {
          const notifData = await notificationsService.getNotifications(10);
          const added = (notifData.notifications || []).find(
            n => n.notification_type === 'committee_added' && !n.is_read
          );
          if (added) setCommitteeAddedNotif(added);
        }
      } catch {
        // Non-critical - committee status defaults to false
      }
    };

    checkCommitteeStatus();
  }, [activeUniId, isAuthenticated]);

  // Poll unread notification count every 60 seconds
  useEffect(() => {
    if (!isAuthenticated) { setUnreadCount(0); return; }

    const fetchCount = async () => {
      try {
        const data = await notificationsService.getNotificationCount();
        setUnreadCount(data.unread_count || 0);
      } catch { /* non-critical */ }
    };

    fetchCount();
    const interval = setInterval(fetchCount, 60000);
    const handleVisibility = () => { if (!document.hidden) fetchCount(); };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isAuthenticated]);

  const fetchRecentNotifs = async () => {
    try {
      const data = await notificationsService.getNotifications(5);
      setRecentNotifs(data.notifications || []);
      setUnreadCount(data.unread_count || 0);
      // Mark all fetched notifications as read
      const unreadIds = (data.notifications || [])
        .filter(n => !n.is_read)
        .map(n => n.notification_id);
      if (unreadIds.length > 0) {
        notificationsService.markNotificationsRead(unreadIds)
          .then(() => {
            setUnreadCount(prev => Math.max(0, prev - unreadIds.length));
            setRecentNotifs(prev => prev.map(n => ({ ...n, is_read: true })));
          })
          .catch(() => {});
      }
    } catch { /* non-critical */ }
  };

  const markOneRead = (notifId: number) => {
    setRecentNotifs(prev => prev.map(n =>
      n.notification_id === notifId ? { ...n, is_read: true } : n
    ));
    setUnreadCount(prev => Math.max(0, prev - 1));
    notificationsService.markNotificationsRead([notifId]).catch(() => {});
  };

  const markAllRead = async () => {
    try {
      await notificationsService.markNotificationsRead();
      setUnreadCount(0);
      setRecentNotifs(prev => prev.map(n => ({ ...n, is_read: true })));
    } catch { /* non-critical */ }
  };

  // Strip origin from link_url so React Router gets a path, not a full URL
  const toPath = (url: string) => {
    try { return new URL(url).pathname; } catch { return url; }
  };

  const relativeTime = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  return (
    <nav
      ref={navRef}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled ? 'backdrop-blur-md' : ''
      }`}
      style={{
        backgroundColor: scrolled
          ? `${homeTheme.background.primary}dd`
          : 'transparent',
        borderBottom: scrolled ? `1px solid ${homeTheme.accents.primary}22` : 'none',
      }}
    >
      {/* Unverified user banner */}
      {isAuthenticated && user && !user.verified && (
        <div
          className="w-full flex flex-wrap items-center justify-center gap-2 px-4 py-2 text-sm font-medium"
          style={{ backgroundColor: '#92400e', color: '#fde68a' }}
        >
          <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
          <span>Your account is unverified. Verify with your university email to unlock all features.</span>
          <button
            onClick={() => navigate('/settings')}
            className="ml-1 px-4 py-2.5 rounded-md text-xs font-semibold transition-colors flex-shrink-0 min-h-[44px]"
            style={{ backgroundColor: '#fde68a', color: '#92400e' }}
          >
            Verify Now
          </button>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
        {/* Logo */}
        <div
          className="flex items-center gap-3 cursor-pointer group"
          onClick={() => navigate('/')}
        >
          <img
            src="/favicon.jpg"
            alt="Sneaky's Esports Uni Hub"
            className="w-10 h-10 rounded-lg object-cover transition-transform group-hover:scale-110"
          />
          <span
            className="text-xl font-bold tracking-tight"
            style={{ color: homeTheme.text.primary }}
          >
            <span className="hidden sm:inline">Sneaky's Esports Uni Hub</span>
            <span className="sm:hidden">Sneaky's Hub</span>
          </span>
        </div>

        {/* Navigation Links */}
        <div className="hidden md:flex items-center gap-8">
          <NavLink onClick={() => navigate('/')}>Home</NavLink>
          <NavLink onClick={() => navigate('/universities')}>Universities</NavLink>
          <NavLink onClick={() => navigate('/scrims')}>Scrims Board</NavLink>
          <NavLink onClick={() => navigate('/about')}>About</NavLink>
        </div>

        {/* Mobile Menu Button */}
        <button
          onClick={() => setShowMobileMenu(!showMobileMenu)}
          className="md:hidden p-2 rounded-lg transition-colors"
          style={{
            backgroundColor: showMobileMenu ? `${homeTheme.accents.primary}22` : 'transparent',
          }}
          aria-label="Toggle menu"
        >
          <svg
            className="w-6 h-6"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            style={{ color: homeTheme.text.primary }}
          >
            {showMobileMenu ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            )}
          </svg>
        </button>

        {/* Auth + Theme Toggle */}
        <div className="hidden md:flex items-center gap-3">
          {/* Dark / Light toggle */}
          <button
            onClick={toggleTheme}
            className="w-9 h-9 rounded-lg flex items-center justify-center transition-all duration-300"
            style={{ backgroundColor: `${homeTheme.accents.primary}1a`, color: homeTheme.text.secondary }}
            onMouseEnter={e => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}33`; e.currentTarget.style.color = homeTheme.text.primary; }}
            onMouseLeave={e => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}1a`; e.currentTarget.style.color = homeTheme.text.secondary; }}
            title={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label="Toggle theme"
          >
            {mode === 'dark' ? (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707M17.657 17.657l-.707-.707M6.343 6.343l-.707-.707M12 8a4 4 0 100 8 4 4 0 000-8z" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
              </svg>
            )}
          </button>

          {!isAuthenticated ? (
            <button
              onClick={login}
              className="px-5 py-2.5 rounded-lg font-medium text-sm transition-all duration-300 hover:shadow-lg"
              style={{
                backgroundColor: homeTheme.buttons.primary.background,
                color: homeTheme.buttons.primary.text,
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = homeTheme.buttons.primary.hover;
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = homeTheme.buttons.primary.background;
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              Sign In with Discord
            </button>
          ) : (
            <div className="flex items-center gap-3">
              {isPlatformAdmin && (
                <button
                  onClick={() => navigate('/admin')}
                  className="px-5 py-2.5 rounded-lg font-medium text-sm transition-all duration-300 hover:shadow-lg"
                  style={{
                    backgroundColor: `${homeTheme.accents.secondary}22`,
                    color: homeTheme.accents.secondary,
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = `${homeTheme.accents.secondary}33`;
                    e.currentTarget.style.transform = 'translateY(-2px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = `${homeTheme.accents.secondary}22`;
                    e.currentTarget.style.transform = 'translateY(0)';
                  }}
                >
                  Admin
                </button>
              )}
              {isCommitteeMember && (
                <div className="relative">
                  <button
                    onClick={() => {
                      if (committeeAddedNotif) {
                        notificationsService.markNotificationsRead([committeeAddedNotif.notification_id]).catch(() => {});
                        setCommitteeAddedNotif(null);
                      }
                      navigate('/committee');
                    }}
                    className="px-5 py-2.5 rounded-lg font-medium text-sm transition-all duration-300 hover:shadow-lg"
                    style={{
                      background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
                      color: 'white',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'translateY(-2px)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'translateY(0)';
                    }}
                  >
                    Committee
                  </button>
                  {/* New committee member guidance bubble */}
                  {committeeAddedNotif && (
                    <div
                      className="absolute top-full left-1/2 mt-3 w-72 rounded-xl p-3 shadow-2xl"
                      style={{
                        transform: 'translateX(-50%)',
                        backgroundColor: homeTheme.background.secondary,
                        border: `1px solid ${homeTheme.accents.primary}55`,
                        zIndex: 200,
                      }}
                    >
                      {/* Arrow pointing up */}
                      <div
                        className="absolute -top-2 left-1/2 w-4 h-4 rotate-45"
                        style={{
                          transform: 'translateX(-50%) rotate(45deg)',
                          backgroundColor: homeTheme.background.secondary,
                          borderTop: `1px solid ${homeTheme.accents.primary}55`,
                          borderLeft: `1px solid ${homeTheme.accents.primary}55`,
                        }}
                      />
                      <div className="flex items-start gap-2">
                        <div
                          className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                          style={{ backgroundColor: `${homeTheme.accents.primary}22` }}
                        >
                          <svg className="w-4 h-4" fill="none" stroke={homeTheme.accents.primary} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold mb-0.5" style={{ color: homeTheme.text.primary }}>
                            {committeeAddedNotif.title}
                          </p>
                          <p className="text-xs leading-relaxed" style={{ color: homeTheme.text.muted }}>
                            {committeeAddedNotif.body}
                          </p>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            notificationsService.markNotificationsRead([committeeAddedNotif.notification_id]).catch(() => {});
                            setCommitteeAddedNotif(null);
                          }}
                          className="p-1 rounded shrink-0"
                          style={{ color: homeTheme.text.muted }}
                          aria-label="Dismiss"
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {!isCommitteeMember && (
                <button
                  onClick={() => navigate('/dashboard')}
                  className="px-5 py-2.5 rounded-lg font-medium text-sm transition-all duration-300"
                  style={{
                    backgroundColor: `${homeTheme.accents.primary}22`,
                    color: homeTheme.accents.primary,
                  }}
                >
                  Dashboard
                </button>
              )}

              {/* Notification Bell */}
              <div className="relative">
                <button
                  onClick={() => {
                    const next = !showNotifDropdown;
                    setShowNotifDropdown(next);
                    setShowDropdown(false);
                    if (next) fetchRecentNotifs();
                  }}
                  className="relative w-10 h-10 rounded-lg flex items-center justify-center transition-all duration-200"
                  style={{ backgroundColor: `${homeTheme.accents.primary}1a`, color: homeTheme.text.secondary }}
                  onMouseEnter={e => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}33`; e.currentTarget.style.color = homeTheme.text.primary; }}
                  onMouseLeave={e => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}1a`; e.currentTarget.style.color = homeTheme.text.secondary; }}
                  aria-label="Notifications"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                  {unreadCount > 0 && (
                    <span
                      className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-xs flex items-center justify-center text-white font-bold"
                      style={{ backgroundColor: '#ef4444', fontSize: '10px' }}
                    >
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {showNotifDropdown && (
                  <div
                    className="absolute right-0 mt-2 rounded-xl shadow-xl py-2 z-50"
                    style={{
                      width: '320px',
                      backgroundColor: homeTheme.background.secondary,
                      border: `1px solid ${homeTheme.accents.primary}22`,
                    }}
                  >
                    <div className="flex items-center justify-between px-4 py-2 border-b" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                      <span className="text-sm font-semibold" style={{ color: homeTheme.text.primary }}>Notifications</span>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllRead}
                          className="text-xs transition-colors"
                          style={{ color: homeTheme.accents.primary }}
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    {recentNotifs.length === 0 ? (
                      <p className="px-4 py-4 text-sm text-center" style={{ color: homeTheme.text.muted }}>No notifications</p>
                    ) : (
                      recentNotifs.map(n => (
                        <button
                          key={n.notification_id}
                          onClick={() => {
                            if (!n.is_read) markOneRead(n.notification_id);
                            setShowNotifDropdown(false);
                            if (n.link_url) navigate(toPath(n.link_url));
                          }}
                          className="w-full px-4 py-3 text-left transition-colors"
                          style={{ backgroundColor: n.is_read ? 'transparent' : `${homeTheme.accents.primary}11` }}
                          onMouseEnter={e => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; }}
                          onMouseLeave={e => { e.currentTarget.style.backgroundColor = n.is_read ? 'transparent' : `${homeTheme.accents.primary}11`; }}
                        >
                          <p className="text-sm font-medium truncate" style={{ color: homeTheme.text.primary }}>{n.title}</p>
                          {n.body && <p className="text-xs mt-0.5 truncate" style={{ color: homeTheme.text.secondary }}>{n.body}</p>}
                          <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>{relativeTime(n.created_at)}</p>
                        </button>
                      ))
                    )}
                    <div className="border-t px-4 py-2" style={{ borderColor: `${homeTheme.accents.primary}22` }}>
                      <button
                        onClick={() => { setShowNotifDropdown(false); navigate('/dashboard'); }}
                        className="text-xs w-full text-center transition-colors"
                        style={{ color: homeTheme.accents.primary }}
                      >
                        View all on Dashboard
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* User Profile Dropdown */}
              <div className="relative">
                <button
                  onClick={() => { setShowDropdown(!showDropdown); setShowNotifDropdown(false); }}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg transition-all duration-300"
                  style={{
                    backgroundColor: `${homeTheme.accents.primary}22`,
                  }}
                >
                  {user?.avatar_url ? (
                    <img
                      src={user.avatar_url}
                      alt={user.display_name}
                      className="w-8 h-8 rounded-full"
                    />
                  ) : (
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold"
                      style={{
                        background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
                      }}
                    >
                      {user?.display_name?.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span
                    className="text-sm font-medium hidden md:block"
                    style={{ color: homeTheme.text.primary }}
                  >
                    {user?.display_name}
                  </span>
                </button>

                {/* Dropdown Menu */}
                {showDropdown && (
                  <div
                    className="absolute right-0 mt-2 w-48 rounded-lg shadow-lg py-2"
                    style={{
                      backgroundColor: homeTheme.background.secondary,
                      border: `1px solid ${homeTheme.accents.primary}22`,
                    }}
                  >
                    <button
                      onClick={() => {
                        navigate(`/user/${user?.username}`);
                        setShowDropdown(false);
                      }}
                      className="w-full px-4 py-2 text-left text-sm transition-colors"
                      style={{ color: homeTheme.text.secondary }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
                        e.currentTarget.style.color = homeTheme.text.primary;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent';
                        e.currentTarget.style.color = homeTheme.text.secondary;
                      }}
                    >
                      My Profile
                    </button>
                    <button
                      onClick={() => {
                        navigate('/dashboard');
                        setShowDropdown(false);
                      }}
                      className="w-full px-4 py-2 text-left text-sm transition-colors"
                      style={{ color: homeTheme.text.secondary }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
                        e.currentTarget.style.color = homeTheme.text.primary;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent';
                        e.currentTarget.style.color = homeTheme.text.secondary;
                      }}
                    >
                      Dashboard
                    </button>
                    <button
                      onClick={() => {
                        navigate('/settings');
                        setShowDropdown(false);
                      }}
                      className="w-full px-4 py-2 text-left text-sm transition-colors"
                      style={{ color: homeTheme.text.secondary }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
                        e.currentTarget.style.color = homeTheme.text.primary;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent';
                        e.currentTarget.style.color = homeTheme.text.secondary;
                      }}
                    >
                      Settings
                    </button>
                    <button
                      onClick={() => {
                        logout();
                        setShowDropdown(false);
                      }}
                      className="w-full px-4 py-2 text-left text-sm transition-colors"
                      style={{ color: homeTheme.text.secondary }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
                        e.currentTarget.style.color = homeTheme.text.primary;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent';
                        e.currentTarget.style.color = homeTheme.text.secondary;
                      }}
                    >
                      Logout
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Menu */}
      {showMobileMenu && (
        <div
          className="md:hidden absolute top-full left-0 right-0 mt-2 mx-4 rounded-lg shadow-lg overflow-hidden"
          style={{
            backgroundColor: `${homeTheme.background.secondary}f2`,
            border: `1px solid ${homeTheme.accents.primary}33`,
          }}
        >
          <div
            className="absolute inset-0 backdrop-blur-md"
            style={{ backgroundColor: `${homeTheme.background.secondary}cc` }}
            aria-hidden="true"
          />
          <div className="relative max-h-[calc(100svh-7rem)] overflow-y-auto overscroll-contain">
            <div className="flex flex-col p-4 pb-6 space-y-3">
            {/* Theme toggle row */}
            <div className="flex items-center justify-between px-4 py-2">
              <span className="text-sm" style={{ color: homeTheme.text.secondary }}>
                {mode === 'dark' ? 'Dark mode' : 'Light mode'}
              </span>
              <button
                onClick={toggleTheme}
                className="w-9 h-9 rounded-lg flex items-center justify-center transition-all"
                style={{ backgroundColor: `${homeTheme.accents.primary}1a`, color: homeTheme.text.secondary }}
                aria-label="Toggle theme"
              >
                {mode === 'dark' ? (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707M17.657 17.657l-.707-.707M6.343 6.343l-.707-.707M12 8a4 4 0 100 8 4 4 0 000-8z" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                  </svg>
                )}
              </button>
            </div>
            {isAuthenticated && (
              <>
                {isPlatformAdmin && (
                  <button
                    onClick={() => { navigate('/admin'); setShowMobileMenu(false); }}
                    className="px-4 py-3 rounded-lg font-medium text-sm transition-all duration-300"
                    style={{
                      backgroundColor: `${homeTheme.accents.secondary}22`,
                      color: homeTheme.accents.secondary,
                    }}
                  >
                    Admin
                  </button>
                )}
                {isCommitteeMember && (
                  <button
                    onClick={() => { navigate('/committee'); setShowMobileMenu(false); }}
                    className="px-4 py-3 rounded-lg font-medium text-sm transition-all duration-300"
                    style={{
                      background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
                      color: 'white',
                    }}
                  >
                    Committee
                  </button>
                )}
                {!isCommitteeMember && (
                  <button
                    onClick={() => { navigate('/dashboard'); setShowMobileMenu(false); }}
                    className="px-4 py-3 rounded-lg font-medium text-sm transition-all duration-300"
                    style={{
                      backgroundColor: `${homeTheme.accents.primary}22`,
                      color: homeTheme.accents.primary,
                    }}
                  >
                    Dashboard
                  </button>
                )}
              </>
            )}
            <button
              onClick={() => { navigate('/'); setShowMobileMenu(false); }}
              className="text-left px-4 py-3 rounded-lg transition-colors"
              style={{ color: homeTheme.text.primary }}
              onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; }}
              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
            >
              Home
            </button>
            <button
              onClick={() => { navigate('/universities'); setShowMobileMenu(false); }}
              className="text-left px-4 py-3 rounded-lg transition-colors"
              style={{ color: homeTheme.text.primary }}
              onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; }}
              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
            >
              Universities
            </button>
            <button
              onClick={() => { navigate('/scrims'); setShowMobileMenu(false); }}
              className="text-left px-4 py-3 rounded-lg transition-colors"
              style={{ color: homeTheme.text.primary }}
              onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; }}
              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
            >
              Scrims Board
            </button>
            <button
              onClick={() => { navigate('/about'); setShowMobileMenu(false); }}
              className="text-left px-4 py-3 rounded-lg transition-colors"
              style={{ color: homeTheme.text.primary }}
              onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; }}
              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
            >
              About
            </button>
            {!isAuthenticated && (
              <button
                onClick={() => { login(); setShowMobileMenu(false); }}
                className="px-4 py-3 rounded-lg font-medium text-sm transition-all duration-300"
                style={{
                  backgroundColor: homeTheme.buttons.primary.background,
                  color: homeTheme.buttons.primary.text,
                }}
              >
                Sign In with Discord
              </button>
            )}
            {isAuthenticated && (
              <>
                {/* Mobile notification bell row */}
                <button
                  onClick={() => {
                    setShowMobileMenu(false);
                    fetchRecentNotifs();
                    navigate('/dashboard');
                  }}
                  className="flex items-center justify-between px-4 py-3 rounded-lg transition-colors"
                  style={{ color: homeTheme.text.primary }}
                  onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; }}
                  onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                >
                  <span className="flex items-center gap-2">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                    </svg>
                    Notifications
                  </span>
                  {unreadCount > 0 && (
                    <span
                      className="px-2 py-0.5 rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: '#ef4444' }}
                    >
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => { navigate(`/user/${user?.username}`); setShowMobileMenu(false); }}
                  className="px-4 py-3 rounded-lg text-left transition-colors"
                  style={{ color: homeTheme.text.secondary }}
                  onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; e.currentTarget.style.color = homeTheme.text.primary; }}
                  onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = homeTheme.text.secondary; }}
                >
                  My Profile
                </button>
                <button
                  onClick={() => { navigate('/dashboard'); setShowMobileMenu(false); }}
                  className="px-4 py-3 rounded-lg text-left transition-colors"
                  style={{ color: homeTheme.text.secondary }}
                  onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; e.currentTarget.style.color = homeTheme.text.primary; }}
                  onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = homeTheme.text.secondary; }}
                >
                  Dashboard
                </button>
                <button
                  onClick={() => { navigate('/settings'); setShowMobileMenu(false); }}
                  className="px-4 py-3 rounded-lg text-left transition-colors"
                  style={{ color: homeTheme.text.secondary }}
                  onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; e.currentTarget.style.color = homeTheme.text.primary; }}
                  onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = homeTheme.text.secondary; }}
                >
                  Settings
                </button>
                <button
                  onClick={() => { logout(); setShowMobileMenu(false); }}
                  className="px-4 py-3 rounded-lg text-left transition-colors"
                  style={{ color: homeTheme.text.secondary }}
                  onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`; e.currentTarget.style.color = homeTheme.text.primary; }}
                  onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = homeTheme.text.secondary; }}
                >
                  Logout
                </button>
              </>
            )}
          </div>
        </div>
        </div>
      )}
    </nav>
  );
};

interface NavLinkProps { children: React.ReactNode; onClick: () => void; }

const NavLink = ({ children, onClick }: NavLinkProps) => {
  return (
    <button
      onClick={onClick}
      className="text-sm font-medium transition-colors relative group"
      style={{ color: homeTheme.text.secondary }}
      onMouseEnter={(e) => (e.currentTarget.style.color = homeTheme.text.primary)}
      onMouseLeave={(e) => (e.currentTarget.style.color = homeTheme.text.secondary)}
    >
      {children}
      <span
        className="absolute bottom-0 left-0 w-0 h-0.5 transition-all duration-300 group-hover:w-full"
        style={{ backgroundColor: homeTheme.accents.primary }}
      ></span>
    </button>
  );
};

export default Navbar;
