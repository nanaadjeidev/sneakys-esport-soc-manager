import { useNavigate } from 'react-router-dom';
import homeTheme from '../config/homeTheme';

const DashboardPage = () => {
  const navigate = useNavigate();
  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{ backgroundColor: homeTheme.background.primary }}
    >
      <div
        className="w-full max-w-md rounded-2xl p-10 text-center"
        style={{
          backgroundColor: homeTheme.background.secondary,
          border: `1px solid ${homeTheme.accents.primary}33`,
        }}
      >
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-5"
          style={{ backgroundColor: `${homeTheme.accents.primary}22` }}
        >
          <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"
            style={{ color: homeTheme.accents.primary }}>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
          Page Under Construction
        </h1>
        <p className="text-sm mb-8" style={{ color: homeTheme.text.secondary }}>
          The dashboard is coming soon. Check back later.
        </p>
        <button
          onClick={() => navigate('/')}
          className="px-6 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 border"
          style={{
            backgroundColor: 'transparent',
            borderColor: `${homeTheme.accents.primary}44`,
            color: homeTheme.text.secondary,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = homeTheme.accents.primary; e.currentTarget.style.color = homeTheme.text.primary; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = `${homeTheme.accents.primary}44`; e.currentTarget.style.color = homeTheme.text.secondary; }}
        >
          ← Back to Home
        </button>
      </div>
    </div>
  );
};

export default DashboardPage;
