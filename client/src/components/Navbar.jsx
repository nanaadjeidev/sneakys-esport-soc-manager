import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import homeTheme from '../config/homeTheme';

const Navbar = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated, login, logout } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  // Add scroll effect
  useState(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 py-4 transition-all duration-300 ${
        scrolled ? 'backdrop-blur-md' : ''
      }`}
      style={{
        backgroundColor: scrolled
          ? `${homeTheme.background.primary}dd`
          : 'transparent',
        borderBottom: scrolled ? `1px solid ${homeTheme.accents.primary}22` : 'none',
      }}
    >
      <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
        {/* Logo */}
        <div
          className="flex items-center gap-3 cursor-pointer group"
          onClick={() => navigate('/')}
        >
          <div
            className="w-10 h-10 rounded-lg flex items-center justify-center transition-transform group-hover:scale-110"
            style={{
              background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
            }}
          >
            <span className="text-white font-bold text-xl">S</span>
          </div>
          <span
            className="text-xl font-bold tracking-tight"
            style={{ color: homeTheme.text.primary }}
          >
            Sneaky's Esports Uni Hub
          </span>
        </div>

        {/* Navigation Links */}
        <div className="hidden md:flex items-center gap-8">
          <NavLink onClick={() => navigate('/')}>Home</NavLink>
          <NavLink onClick={() => navigate('/universities')}>Universities</NavLink>
          <NavLink onClick={() => navigate('/about')}>About</NavLink>
        </div>

        {/* Auth Button */}
        <div className="flex items-center gap-3">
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
              <button
                onClick={() => navigate('/university')}
                className="px-5 py-2.5 rounded-lg font-medium text-sm transition-all duration-300"
                style={{
                  backgroundColor: `${homeTheme.accents.primary}22`,
                  color: homeTheme.accents.primary,
                }}
              >
                Dashboard
              </button>

              {/* User Profile Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setShowDropdown(!showDropdown)}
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
    </nav>
  );
};

const NavLink = ({ children, onClick }) => {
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
