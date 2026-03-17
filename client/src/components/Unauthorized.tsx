import React from 'react';
import { useNavigate } from 'react-router-dom';
import homeTheme from '../config/homeTheme';

const Unauthorized: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{ backgroundColor: homeTheme.background.primary }}
    >
      <div className="max-w-md w-full text-center">
        {/* Icon */}
        <div className="mb-6">
          <div
            className="w-24 h-24 mx-auto rounded-full flex items-center justify-center"
            style={{
              backgroundColor: `${homeTheme.accents.primary}22`,
              border: `2px solid ${homeTheme.accents.primary}66`,
            }}
          >
            <svg
              className="w-12 h-12"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              style={{ color: homeTheme.accents.primary }}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
              />
            </svg>
          </div>
        </div>

        {/* Title */}
        <h1
          className="text-3xl md:text-4xl font-bold mb-4"
          style={{ color: homeTheme.text.primary }}
        >
          Access Denied
        </h1>

        {/* Message */}
        <p
          className="text-lg mb-8"
          style={{ color: homeTheme.text.secondary }}
        >
          You don't have permission to access this page. Platform admin access is required.
        </p>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <button
            onClick={() => navigate('/')}
            className="px-6 py-3 rounded-lg font-medium transition-all duration-300 hover:scale-105"
            style={{
              backgroundColor: homeTheme.buttons.primary.background,
              color: homeTheme.buttons.primary.text,
            }}
            onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => {
              e.currentTarget.style.backgroundColor = homeTheme.buttons.primary.hover;
            }}
            onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => {
              e.currentTarget.style.backgroundColor = homeTheme.buttons.primary.background;
            }}
          >
            Go to Homepage
          </button>

          <button
            onClick={() => navigate(-1)}
            className="px-6 py-3 rounded-lg font-medium transition-all duration-300 border-2"
            style={{
              backgroundColor: 'transparent',
              borderColor: homeTheme.accents.primary,
              color: homeTheme.accents.primary,
            }}
            onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => {
              e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
            }}
            onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => {
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            Go Back
          </button>
        </div>

        {/* Help text */}
        <p
          className="mt-8 text-sm"
          style={{ color: homeTheme.text.muted }}
        >
          If you believe you should have access to this page, please contact a platform administrator.
        </p>
      </div>
    </div>
  );
};

export default Unauthorized;
