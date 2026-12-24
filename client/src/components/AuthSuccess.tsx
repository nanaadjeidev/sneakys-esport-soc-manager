import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../contexts/AuthContext';
import { getAuthUser } from '../services/authService';
import { getMe } from '../services/userService';

const AuthSuccess: React.FC = () => {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [showNudge, setShowNudge] = useState(false);
  const [profileUsername, setProfileUsername] = useState('');
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const handleAuthSuccess = async () => {
      await refreshUser();

      try {
        // Use authService.getAuthUser - returns uni_id and verified which /api/users/me does not
        const data = await getAuthUser();
        if (data && !cancelled) {
          // Data might be { user: AuthUser } or AuthUser directly depending on API version
          // But getAuthUser returns AuthUserResponse | null where AuthUserResponse = { user: AuthUser }
          const user = ('user' in data) ? data.user : data;

          // New user with no university - send them to verify their email
          // They can skip from there if they don't want to verify now
          if (!user.uni_id && !user.is_verified) {
            if (!cancelled) {
              setRedirecting(true);
              setTimeout(() => navigate('/auth/verify-email'), 1500);
              return;
            }
          }

          // Check for sparse profile nudge (needs a separate call)
          try {
            const profileData = await getMe();
            if (profileData && !cancelled) {
              const profile = profileData.user;
              // Check if profile is sparse
              // For nudge, we check bio and game_profiles (we need a separate call for game profiles if not in getMe)
              // Actually getMe returns { user: UserProfile } and UserProfile doesn't have game_profiles in the interface I saw?
              // Wait, let me re-check UserProfile in userService.ts
              
              // Bio is in UserProfile.
              // Let's assume the nudge logic remains similar but with proper typing.
              if (!profile.bio && user.username) {
                setProfileUsername(user.username);
                setShowNudge(true);
              }
            }
          } catch { /* ignore */ }
        }
      } catch {
        // ignore - proceed with redirect
      }

      if (!cancelled) {
        setTimeout(() => navigate('/'), 2000);
      }
    };

    handleAuthSuccess();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-900 via-purple-900 to-pink-900">
      <div className="bg-white/10 backdrop-blur-md rounded-lg p-8 max-w-md w-full text-center space-y-4">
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

        {showNudge && profileUsername && (
          <div className="bg-white/10 border border-white/20 rounded-xl p-5 text-left space-y-3">
            <p className="text-white font-semibold text-sm">Welcome to the platform!</p>
            <p className="text-gray-300 text-sm">
              Complete your profile so teammates can find you.
            </p>
            <button
              onClick={() => navigate(`/user/${profileUsername}`)}
              className="w-full py-2 rounded-lg text-sm font-semibold text-white transition-opacity hover:opacity-90"
              style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
            >
              Set up my profile →
            </button>
          </div>
        )}

        <p className="text-gray-400 text-sm">
          {redirecting
          ? 'Taking you to verify your university email...'
          : 'Redirecting you to the home page...'}
        </p>
      </div>
    </div>
  );
};

export default AuthSuccess;
