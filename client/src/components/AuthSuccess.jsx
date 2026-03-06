import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../contexts/AuthContext';

const AuthSuccess = () => {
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
        // Use /api/auth/user — returns uni_id and verified which /api/users/me does not
        const res = await fetch('/api/auth/user', { credentials: 'include' });
        if (res.ok && !cancelled) {
          const data = await res.json();
          const user = data.user || data;

          // New user with no university — send them to verify their email
          // They can skip from there if they don't want to verify now
          if (!user.uni_id && !user.verified) {
            if (!cancelled) {
              setRedirecting(true);
              setTimeout(() => navigate('/auth/verify-email'), 1500);
              return;
            }
          }

          // Check for sparse profile nudge (needs a separate call)
          try {
            const profileRes = await fetch('/api/users/me', { credentials: 'include' });
            if (profileRes.ok && !cancelled) {
              const profileData = await profileRes.json();
              const profile = profileData.user || profileData;
              if (!profile.bio && (profile.game_profiles || []).length === 0 && user.username) {
                setProfileUsername(user.username);
                setShowNudge(true);
              }
            }
          } catch { /* ignore */ }
        }
      } catch {
        // ignore — proceed with redirect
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
