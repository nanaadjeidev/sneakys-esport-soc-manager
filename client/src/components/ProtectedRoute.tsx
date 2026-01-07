import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import homeTheme from '../config/homeTheme';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireAdmin?: boolean;
}

/**
 * ProtectedRoute Component
 * Wraps routes that require authentication or admin access
 *
 * @param children - Components to render if authorized
 * @param requireAdmin - If true, requires platform admin access
 */
export const ProtectedRoute = ({ children, requireAdmin = false }: ProtectedRouteProps) => {
  const { isAuthenticated, isPlatformAdmin, isLoading } = useAuth();

  // Show loading state while checking auth
  if (isLoading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: homeTheme.background.primary }}
      >
        <div className="text-center">
          <div
            className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 mb-4"
            style={{ borderColor: homeTheme.accents.primary }}
          ></div>
          <p style={{ color: homeTheme.text.secondary }}>Loading...</p>
        </div>
      </div>
    );
  }

  // Redirect to home if not authenticated
  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  // Redirect to unauthorized page if admin access required but user is not admin
  if (requireAdmin && !isPlatformAdmin) {
    return <Navigate to="/unauthorized" replace />;
  }

  // User is authorized, render children
  return <>{children}</>;
};
