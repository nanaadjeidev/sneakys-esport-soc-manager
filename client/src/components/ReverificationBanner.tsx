import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

/**
 * Global sticky banner shown to users whose student status needs re-verification.
 * The admin can trigger reverification campaigns which set needs_reverification = true.
 * Completing email verification again clears the flag.
 */
const ReverificationBanner: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(false);

  if (!user?.needs_reverification || dismissed) return null;

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-50 px-4 py-3 flex items-center justify-between gap-4 flex-wrap"
      style={{ background: 'linear-gradient(90deg, #92400e, #b45309)', boxShadow: '0 -2px 12px rgba(0,0,0,0.3)' }}
      role="alert"
    >
      <div className="flex items-center gap-3 min-w-0">
        <svg className="w-5 h-5 text-amber-200 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <p className="text-amber-100 text-sm font-medium">
          Your university society requires you to re-verify your student status.
          <span className="hidden sm:inline"> If you no longer have a student email, you will be moved to alumni status.</span>
        </p>
      </div>
      <div className="flex items-center gap-3 flex-shrink-0">
        <button
          onClick={() => navigate('/settings')}
          className="px-4 py-1.5 rounded-lg text-sm font-semibold text-amber-900 bg-amber-200 hover:bg-amber-100 transition-colors"
        >
          Verify Now
        </button>
        <button
          onClick={() => setDismissed(true)}
          aria-label="Dismiss"
          className="text-amber-300 hover:text-amber-100 transition-colors"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  );
};

export default ReverificationBanner;
