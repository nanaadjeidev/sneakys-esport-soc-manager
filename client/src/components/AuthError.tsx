import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import homeTheme from '../config/homeTheme';

const AuthError: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [searchParams] = useSearchParams();
  const rawMessage = searchParams.get('message') || 'Something went wrong during authentication.';
  // Sanitise — only allow alphanumeric + basic punctuation
  const message = rawMessage.replace(/[<>"']/g, '').slice(0, 200);

  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{ backgroundColor: homeTheme.background.primary }}
    >
      <div
        className="w-full max-w-md rounded-2xl p-8 text-center"
        style={{
          backgroundColor: homeTheme.background.secondary,
          border: `1px solid ${homeTheme.accents.primary}33`,
        }}
      >
        {/* Icon */}
        <div className="mb-5 flex justify-center">
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center"
            style={{ backgroundColor: 'rgba(239,68,68,0.15)' }}
          >
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"
              style={{ color: '#f87171' }}>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
        </div>

        <h1 className="text-2xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
          Something went wrong
        </h1>
        <p className="text-sm mb-6" style={{ color: homeTheme.text.secondary }}>
          {message}
        </p>

        <div className="flex flex-col gap-3">
          <button
            onClick={() => login()}
            className="w-full py-3 rounded-xl font-semibold text-sm transition-all duration-300 hover:opacity-90"
            style={{
              backgroundColor: homeTheme.buttons.discord.background,
              color: homeTheme.buttons.discord.text,
            }}
          >
            Try Again with Discord
          </button>
          <button
            onClick={() => navigate('/')}
            className="w-full py-3 rounded-xl font-semibold text-sm transition-all duration-300 border"
            style={{
              backgroundColor: 'transparent',
              borderColor: `${homeTheme.accents.primary}44`,
              color: homeTheme.text.secondary,
            }}
            onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.borderColor = homeTheme.accents.primary; }}
            onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.borderColor = `${homeTheme.accents.primary}44`; }}
          >
            ← Back to Home
          </button>
        </div>
      </div>
    </div>
  );
};

export default AuthError;
