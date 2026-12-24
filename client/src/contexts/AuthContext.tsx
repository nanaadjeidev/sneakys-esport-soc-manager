import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { getAuthUser, logout as authLogout, initiateDiscordLogin } from '../services/authService';
import { AuthError } from '../services/api';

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
  needs_reverification: boolean;
  is_platform_admin: boolean;
  created_at: string;
  uni_slug: string | null;
}

interface AuthContextType {
  user: User | null;
  /** The university the user is currently operating as - active_uni_id if set, else uni_id */
  activeUniId: number | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isPlatformAdmin: boolean;
  authError: number | null; // HTTP status code when session check fails (e.g. 429, 500)
  login: () => void | Promise<void>;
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
      const data = await getAuthUser();
      setAuthError(null);
      setUser((data as unknown as { user: User } | null)?.user ?? null);
    } catch (err) {
      if (err instanceof AuthError) {
        // 401 - not logged in, clear error flag
        setAuthError(null);
        setUser(null);
      } else {
        // 429, 500, etc - surface a generic error code so the UI can react
        setAuthError(500);
        setUser(null);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const login = () => {
    initiateDiscordLogin();
  };

  const logout = async () => {
    try {
      await authLogout();
      setUser(null);
    } catch {
      // ignore - user treated as logged out regardless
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
