import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface User {
  user_id: number;
  username: string;
  display_name: string;
  discord_id: string;
  avatar_url: string | null;
  university_email: string | null;
  personal_email: string | null;
  uni_id: number | null;
  secondary_uni_id: number | null;
  active_uni_id: number | null;
  verified: boolean;
  is_alumni: boolean;
  is_platform_admin: boolean;
  created_at: string;
}

interface AuthContextType {
  user: User | null;
  /** The university the user is currently operating as — active_uni_id if set, else uni_id */
  activeUniId: number | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isPlatformAdmin: boolean;
  authError: number | null; // HTTP status code when session check fails (e.g. 429, 500)
  login: () => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<number | null>(null);

  // Fetch current user on mount
  useEffect(() => {
    fetchUser();
  }, []);

  const fetchUser = async () => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/auth/user', {
        credentials: 'include',
      });

      if (response.ok) {
        setAuthError(null);
        const data = await response.json();
        setUser(data.user);
      } else if (response.status === 401) {
        setAuthError(null);
        setUser(null);
      } else {
        // 429, 500, etc — surface the status so the UI can react
        setAuthError(response.status);
        setUser(null);
      }
    } catch (error) {
      console.error('Failed to fetch user:', error);
      setAuthError(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async () => {
    try {
      const response = await fetch('/api/auth/discord');

      if (response.status === 429) {
        window.location.href = '/error/429';
        return;
      }

      if (!response.ok) {
        window.location.href = '/error/500';
        return;
      }

      const data = await response.json();
      if (!data.url) {
        window.location.href = '/error/500';
        return;
      }

      window.location.href = data.url;
    } catch (error) {
      console.error('Failed to initiate login:', error);
      window.location.href = '/error/500';
    }
  };

  const logout = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });

      setUser(null);
    } catch (error) {
      console.error('Failed to logout:', error);
    }
  };

  const refreshUser = async () => {
    await fetchUser();
  };

  const value: AuthContextType = {
    user,
    activeUniId: user?.active_uni_id ?? user?.uni_id ?? null,
    isLoading,
    isAuthenticated: !!user,
    isPlatformAdmin: user?.is_platform_admin || false,
    authError,
    login,
    logout,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
