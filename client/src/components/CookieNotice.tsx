import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

const STORAGE_KEY = 'cookie_notice_dismissed';

export default function CookieNotice() {
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem(STORAGE_KEY) === 'true'
  );
  const location = useLocation();

  // Don't show on the privacy policy page itself
  if (dismissed || location.pathname === '/privacy') return null;

  function dismiss() {
    localStorage.setItem(STORAGE_KEY, 'true');
    setDismissed(true);
  }

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 px-4 py-3 flex items-center justify-between gap-4 flex-wrap"
      style={{
        background: 'rgba(15, 12, 30, 0.96)',
        borderTop: '1px solid rgba(99,102,241,0.25)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
      role="region"
      aria-label="Cookie information"
    >
      <p className="text-xs flex-1 min-w-0" style={{ color: 'rgba(255,255,255,0.5)' }}>
        This site uses a single session cookie to keep you logged in. No tracking or advertising cookies are used.{' '}
        <Link to="/privacy" className="underline hover:opacity-80 transition-opacity" style={{ color: 'rgba(165,180,252,0.8)' }}>
          Privacy Policy
        </Link>
      </p>
      <button
        onClick={dismiss}
        className="flex-shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
        style={{ backgroundColor: 'rgba(99,102,241,0.2)', color: '#a5b4fc', border: '1px solid rgba(99,102,241,0.3)' }}
        aria-label="Dismiss cookie notice"
      >
        Got it
      </button>
    </div>
  );
}
