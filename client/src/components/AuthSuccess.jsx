import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../contexts/AuthContext';

const AuthSuccess = () => {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();

  useEffect(() => {
    // Refresh user data after successful authentication
    const handleAuthSuccess = async () => {
      await refreshUser();

      // Redirect to home page after a short delay
      setTimeout(() => {
        navigate('/');
      }, 1500);
    };

    handleAuthSuccess();
  }, [refreshUser, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-900 via-purple-900 to-pink-900">
      <div className="bg-white/10 backdrop-blur-md rounded-lg p-8 max-w-md w-full text-center">
        <div className="mb-4">
          <svg
            className="w-16 h-16 mx-auto text-green-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        </div>
        <h1 className="text-2xl font-bold text-white mb-2">Authentication Successful!</h1>
        <p className="text-gray-300 mb-4">You've successfully logged in with Discord.</p>
        <p className="text-gray-400 text-sm">Redirecting you to the home page...</p>
      </div>
    </div>
  );
};

export default AuthSuccess;
